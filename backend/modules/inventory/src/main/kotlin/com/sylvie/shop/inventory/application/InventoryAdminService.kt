package com.sylvie.shop.inventory.application

import com.sylvie.shop.inventory.api.StockInfo
import com.sylvie.shop.inventory.infrastructure.InvStockLogTable
import com.sylvie.shop.inventory.infrastructure.InvStockOrderItemTable
import com.sylvie.shop.inventory.infrastructure.InvStockOrderTable
import com.sylvie.shop.inventory.infrastructure.InvStockTable
import com.sylvie.shop.inventory.infrastructure.InvStocktakeItemTable
import com.sylvie.shop.inventory.infrastructure.InvStocktakeTable
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.ProductSnapshot
import com.sylvie.shop.product.api.SkuSnapshot
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

/** 库存调整结果：before 用于操作日志摘要，after 为对外返回的完整库存项。 */
data class StockAdjustResult(
    val before: StockInfo,
    val after: StockItemDto,
)

private data class StockLogRowData(
    val id: Long,
    val skuId: Long,
    val productId: Long,
    val changeType: Int,
    val changeQty: Int,
    val beforeStock: Int,
    val afterStock: Int,
    val beforeLocked: Int,
    val afterLocked: Int,
    val bizNo: String,
    val remark: String,
    val operatorId: Long,
    val createdAt: String,
)

/** 库存后台管理：库存查询、预警、调整、流水与盘点单全流程。 */
class InventoryAdminService(
    private val inventory: InventoryCore,
    private val productQuery: ProductQuery,
    private val bizNoGenerator: BizNoGenerator,
) {
    // ==================== 库存查询 / 预警 ====================

    suspend fun listStocks(
        keyword: String?,
        productId: Long?,
        skuCode: String?,
        categoryId: Long?,
        lowStockOnly: Boolean,
        query: PageQuery,
    ): PageResult<StockItemDto> {
        val items = loadStockItems(productId)
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        val code = skuCode?.trim()?.takeIf { it.isNotEmpty() }
        val filtered = items.filter { item ->
            (categoryId == null || item.categoryId == categoryId) &&
                (code == null || item.skuCode.equals(code, ignoreCase = true)) &&
                (
                    kw == null ||
                        item.productName.contains(kw, ignoreCase = true) ||
                        item.skuName.contains(kw, ignoreCase = true) ||
                        item.skuCode.contains(kw, ignoreCase = true)
                    ) &&
                (!lowStockOnly || item.lowStock)
        }
        return paginate(filtered, query)
    }

    suspend fun listAlerts(): List<StockItemDto> {
        return loadStockItems(null)
            .filter { it.lowStock }
            .sortedWith(compareBy<StockItemDto> { it.available }.thenBy { it.skuId })
    }

    suspend fun adjustStock(req: StockAdjustRequest, operatorId: Long): StockAdjustResult {
        Validators.require(req.skuId > 0, "SKU ID 不合法", "skuId")
        Validators.requireIn(req.changeType, InventoryChangeTypes.ADJUSTABLE.toList(), "changeType")
        if (req.changeType != InventoryChangeTypes.STOCKTAKE) {
            Validators.requirePositive(req.quantity, "quantity")
        }
        val reason = req.reason.trim()
        if (reason.isEmpty()) paramError("调整原因不能为空", "reason")
        if (reason.length > 255) paramError("调整原因不能超过 255 字", "reason")

        val before = inventory.getStocks(listOf(req.skuId))[req.skuId]
            ?: bizError(ErrorCodes.SKU_NOT_FOUND, "SKU库存不存在")
        val afterInfo = inventory.adjust(req.skuId, req.changeType, req.quantity, reason, operatorId)
        return StockAdjustResult(before = before, after = enrichSingle(afterInfo))
    }

    // ==================== 库存流水 ====================

    suspend fun listLogs(
        skuId: Long?,
        productId: Long?,
        changeType: Int?,
        bizNo: String?,
        startDate: String?,
        endDate: String?,
        query: PageQuery,
    ): PageResult<StockLogDto> {
        val startAt: LocalDateTime? = startDate?.trim()?.takeIf { it.isNotEmpty() }?.let { TimeUtils.parseDateStart(it) }
        val endAt: LocalDateTime? = endDate?.trim()?.takeIf { it.isNotEmpty() }?.let { TimeUtils.parseDateEnd(it) }
        val bizNoFilter = bizNo?.trim()?.takeIf { it.isNotEmpty() }

        val (total, rows) = dbQuery {
            fun condition(): Op<Boolean> {
                var cond: Op<Boolean> = InvStockLogTable.notDeleted()
                if (skuId != null) cond = cond and (InvStockLogTable.skuId eq skuId)
                if (productId != null) cond = cond and (InvStockLogTable.productId eq productId)
                if (changeType != null) cond = cond and (InvStockLogTable.changeType eq changeType.toShort())
                if (bizNoFilter != null) cond = cond and (InvStockLogTable.bizNo eq bizNoFilter)
                if (startAt != null) cond = cond and (InvStockLogTable.createdAt greaterEq startAt)
                if (endAt != null) cond = cond and (InvStockLogTable.createdAt lessEq endAt)
                return cond
            }
            val count = InvStockLogTable.selectAll().where { condition() }.count()
            val data = InvStockLogTable.selectAll().where { condition() }
                .orderBy(InvStockLogTable.createdAt to SortOrder.DESC, InvStockLogTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { row ->
                    StockLogRowData(
                        id = row[InvStockLogTable.id],
                        skuId = row[InvStockLogTable.skuId],
                        productId = row[InvStockLogTable.productId],
                        changeType = row[InvStockLogTable.changeType].toInt(),
                        changeQty = row[InvStockLogTable.changeQty],
                        beforeStock = row[InvStockLogTable.beforeStock],
                        afterStock = row[InvStockLogTable.afterStock],
                        beforeLocked = row[InvStockLogTable.beforeLocked],
                        afterLocked = row[InvStockLogTable.afterLocked],
                        bizNo = row[InvStockLogTable.bizNo],
                        remark = row[InvStockLogTable.remark],
                        operatorId = row[InvStockLogTable.operatorId],
                        createdAt = TimeUtils.formatIso(row[InvStockLogTable.createdAt]) ?: "",
                    )
                }
            count to data
        }

        val skuIds = rows.map { it.skuId }.distinct()
        val snapshots = fetchSnapshots(skuIds)
        val productIds = (rows.map { it.productId } + snapshots.values.map { it.productId }).distinct()
        val products = fetchProducts(productIds)

        val list = rows.map { r ->
            val snap = snapshots[r.skuId]
            val product = products[r.productId]
            StockLogDto(
                id = r.id,
                skuId = r.skuId,
                productId = r.productId,
                productName = snap?.productName ?: product?.name ?: "",
                skuName = snap?.skuName ?: "",
                skuCode = snap?.skuCode ?: "",
                changeType = r.changeType,
                changeTypeText = InventoryChangeTypes.text(r.changeType),
                changeQty = r.changeQty,
                beforeStock = r.beforeStock,
                afterStock = r.afterStock,
                beforeLocked = r.beforeLocked,
                afterLocked = r.afterLocked,
                bizNo = r.bizNo,
                remark = r.remark,
                operatorId = r.operatorId,
                createdAt = r.createdAt,
            )
        }
        return PageResult.of(list, total, query)
    }

    // ==================== 盘点单 ====================

    suspend fun listStocktakes(status: Int?, query: PageQuery): PageResult<StocktakeItemDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = InvStocktakeTable.notDeleted()
            if (status != null) cond = cond and (InvStocktakeTable.status eq status.toShort())
            return cond
        }
        val total = InvStocktakeTable.selectAll().where { condition() }.count()
        val rows = InvStocktakeTable.selectAll().where { condition() }
            .orderBy(InvStocktakeTable.createdAt to SortOrder.DESC, InvStocktakeTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .toList()
        val ids = rows.map { it[InvStocktakeTable.id] }
        val stats: Map<Long, Pair<Int, Int>> = if (ids.isEmpty()) {
            emptyMap()
        } else {
            InvStocktakeItemTable.selectAll()
                .where { (InvStocktakeItemTable.stocktakeId inList ids) and InvStocktakeItemTable.notDeleted() }
                .toList()
                .groupBy { it[InvStocktakeItemTable.stocktakeId] }
                .mapValues { entry ->
                    entry.value.size to entry.value.count { it[InvStocktakeItemTable.diffQty] != 0 }
                }
        }
        val list = rows.map { row ->
            val stId = row[InvStocktakeTable.id]
            val stat = stats[stId]
            StocktakeItemDto(
                id = stId,
                stocktakeNo = row[InvStocktakeTable.stocktakeNo],
                status = row[InvStocktakeTable.status].toInt(),
                remark = row[InvStocktakeTable.remark],
                operatorId = row[InvStocktakeTable.operatorId],
                itemCount = stat?.first ?: 0,
                diffCount = stat?.second ?: 0,
                createdAt = TimeUtils.formatIso(row[InvStocktakeTable.createdAt]) ?: "",
                finishedAt = TimeUtils.formatIso(row[InvStocktakeTable.finishedAt]),
            )
        }
        PageResult.of(list, total, query)
    }

    suspend fun getStocktakeDetail(id: Long): StocktakeDetailDto = dbQuery {
        loadStocktakeDetail(id)
    }

    suspend fun createStocktake(req: StocktakeCreateRequest, operatorId: Long): StocktakeDetailDto {
        val rawIds = req.skuIds
        if (rawIds != null && rawIds.any { it <= 0 }) paramError("SKU ID 不合法", "skuIds")
        val requested = rawIds?.distinct()?.takeIf { it.isNotEmpty() }

        val stocks: List<StockInfo> = dbQuery {
            if (requested == null) {
                InvStockTable.selectAll()
                    .where { InvStockTable.notDeleted() }
                    .orderBy(InvStockTable.skuId to SortOrder.ASC)
                    .map { it.toStockInfo() }
            } else {
                val rows = InvStockTable.selectAll()
                    .where { (InvStockTable.skuId inList requested) and InvStockTable.notDeleted() }
                    .orderBy(InvStockTable.skuId to SortOrder.ASC)
                    .toList()
                val found = rows.map { it[InvStockTable.skuId] }.toSet()
                val missing = requested.filter { it !in found }
                if (missing.isNotEmpty()) {
                    bizError(ErrorCodes.SKU_NOT_FOUND, "SKU 库存不存在: ${missing.joinToString(",")}")
                }
                rows.map { it.toStockInfo() }
            }
        }

        val snapshots = fetchSnapshots(stocks.map { it.skuId })
        val productIds = (stocks.map { it.productId } + snapshots.values.map { it.productId }).distinct()
        val products = fetchProducts(productIds)
        val stocktakeNo = ("ST" + bizNoGenerator.next("")).take(32)
        val stocktakeNoValue = stocktakeNo
        val operatorValue = operatorId

        val newId = dbTx {
            val insertedId = InvStocktakeTable.insertAudited {
                it[InvStocktakeTable.stocktakeNo] = stocktakeNoValue
                it[InvStocktakeTable.status] = 0.toShort()
                it[InvStocktakeTable.remark] = ""
                it[InvStocktakeTable.operatorId] = operatorValue
                it[InvStocktakeTable.finishedAt] = null
            } get InvStocktakeTable.id
            stocks.forEach { stock ->
                val snap = snapshots[stock.skuId]
                val product = products[stock.productId] ?: snap?.let { products[it.productId] }
                InvStocktakeItemTable.insertAudited {
                    it[InvStocktakeItemTable.stocktakeId] = insertedId
                    it[InvStocktakeItemTable.skuId] = stock.skuId
                    it[InvStocktakeItemTable.productId] = snap?.productId ?: stock.productId
                    it[InvStocktakeItemTable.skuCode] = (snap?.skuCode ?: "").take(64)
                    it[InvStocktakeItemTable.productName] = (snap?.productName ?: product?.name ?: "").take(128)
                    it[InvStocktakeItemTable.skuName] = (snap?.skuName ?: "").take(128)
                    it[InvStocktakeItemTable.systemStock] = stock.stock
                    it[InvStocktakeItemTable.actualStock] = stock.stock
                    it[InvStocktakeItemTable.diffQty] = 0
                }
            }
            insertedId
        }
        return getStocktakeDetail(newId)
    }

    suspend fun updateStocktakeItems(id: Long, req: StocktakeUpdateItemsRequest): StocktakeDetailDto {
        val inputMap = parseItemInputs(req.items)
        dbTx {
            val stocktake = InvStocktakeTable.selectAll()
                .where { (InvStocktakeTable.id eq id) and InvStocktakeTable.notDeleted() }
                .forUpdate(ForUpdateOption.ForUpdate)
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "盘点单不存在")
            if (stocktake[InvStocktakeTable.status].toInt() != 0) {
                bizError(ErrorCodes.CONFLICT, "仅盘点中的盘点单可录入结果")
            }
            if (inputMap.isNotEmpty()) {
                val itemRows = InvStocktakeItemTable.selectAll()
                    .where {
                        (InvStocktakeItemTable.stocktakeId eq id) and
                            (InvStocktakeItemTable.id inList inputMap.keys) and
                            InvStocktakeItemTable.notDeleted()
                    }
                    .toList()
                if (itemRows.size != inputMap.size) {
                    bizError(ErrorCodes.NOT_FOUND, "盘点明细不存在或不属于该盘点单")
                }
                for (row in itemRows) {
                    val itemId = row[InvStocktakeItemTable.id]
                    val actual = inputMap[itemId] ?: continue
                    val system = row[InvStocktakeItemTable.systemStock]
                    InvStocktakeItemTable.updateAudited({ InvStocktakeItemTable.id eq itemId }) {
                        it[InvStocktakeItemTable.actualStock] = actual
                        it[InvStocktakeItemTable.diffQty] = actual - system
                    }
                }
            }
        }
        return getStocktakeDetail(id)
    }

    suspend fun finishStocktake(id: Long, req: StocktakeFinishRequest, operatorId: Long): StocktakeDetailDto {
        val inputMap = req.items?.let { parseItemInputs(it) } ?: emptyMap()
        val outcomes: List<StockAdjustOutcome> = dbTx {
            val stocktake = InvStocktakeTable.selectAll()
                .where { (InvStocktakeTable.id eq id) and InvStocktakeTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "盘点单不存在")
            if (stocktake[InvStocktakeTable.status].toInt() != 0) {
                bizError(ErrorCodes.CONFLICT, "仅盘点中的盘点单可完成")
            }
            val stocktakeNo = stocktake[InvStocktakeTable.stocktakeNo]
            val claimed = InvStocktakeTable.updateAudited({
                (InvStocktakeTable.id eq id) and
                    (InvStocktakeTable.status eq 0.toShort()) and
                    InvStocktakeTable.notDeleted()
            }) {
                it[InvStocktakeTable.status] = 1.toShort()
                it[InvStocktakeTable.finishedAt] = TimeUtils.now()
            }
            if (claimed == 0) bizError(ErrorCodes.CONFLICT, "盘点单状态已变更，请刷新后重试")

            val itemRows = InvStocktakeItemTable.selectAll()
                .where { (InvStocktakeItemTable.stocktakeId eq id) and InvStocktakeItemTable.notDeleted() }
                .orderBy(InvStocktakeItemTable.skuId to SortOrder.ASC, InvStocktakeItemTable.id to SortOrder.ASC)
                .toList()
            if (inputMap.isNotEmpty()) {
                val validIds = itemRows.map { it[InvStocktakeItemTable.id] }.toSet()
                val missing = inputMap.keys.filter { it !in validIds }
                if (missing.isNotEmpty()) {
                    bizError(ErrorCodes.NOT_FOUND, "盘点明细不存在或不属于该盘点单")
                }
            }

            val results = mutableListOf<StockAdjustOutcome>()
            for (row in itemRows) {
                val itemId = row[InvStocktakeItemTable.id]
                val system = row[InvStocktakeItemTable.systemStock]
                val actual = if (inputMap.containsKey(itemId)) inputMap[itemId]!! else row[InvStocktakeItemTable.actualStock]
                val diff = actual - system
                if (inputMap.containsKey(itemId) || row[InvStocktakeItemTable.diffQty] != diff) {
                    InvStocktakeItemTable.updateAudited({ InvStocktakeItemTable.id eq itemId }) {
                        it[InvStocktakeItemTable.actualStock] = actual
                        it[InvStocktakeItemTable.diffQty] = diff
                    }
                }
                if (diff != 0) {
                    val outcome = inventory.adjustInTx(
                        skuId = row[InvStocktakeItemTable.skuId],
                        changeType = InventoryChangeTypes.STOCKTAKE,
                        quantity = diff,
                        reason = "盘点单 $stocktakeNo",
                        operatorId = operatorId,
                        bizNo = stocktakeNo,
                    )
                    results.add(outcome)
                }
            }
            results
        }
        for (outcome in outcomes) {
            inventory.syncRedisAfterAdjust(outcome)
        }
        return getStocktakeDetail(id)
    }

    suspend fun cancelStocktake(id: Long): StocktakeDetailDto {
        dbTx {
            val stocktake = InvStocktakeTable.selectAll()
                .where { (InvStocktakeTable.id eq id) and InvStocktakeTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "盘点单不存在")
            if (stocktake[InvStocktakeTable.status].toInt() != 0) {
                bizError(ErrorCodes.CONFLICT, "仅盘点中的盘点单可取消")
            }
            val updated = InvStocktakeTable.updateAudited({
                (InvStocktakeTable.id eq id) and
                    (InvStocktakeTable.status eq 0.toShort()) and
                    InvStocktakeTable.notDeleted()
            }) {
                it[InvStocktakeTable.status] = 2.toShort()
            }
            if (updated == 0) bizError(ErrorCodes.CONFLICT, "盘点单状态已变更，请刷新后重试")
        }
        return getStocktakeDetail(id)
    }

    // ==================== 内部辅助 ====================

    private fun parseItemInputs(items: List<StocktakeItemInput>): Map<Long, Int> {
        val map = linkedMapOf<Long, Int>()
        for (item in items) {
            if (item.itemId <= 0) paramError("盘点明细ID不合法", "items")
            if (item.actualStock < 0) paramError("实盘数量不能小于 0", "actualStock")
            map[item.itemId] = item.actualStock
        }
        return map
    }

    private fun loadStocktakeDetail(id: Long): StocktakeDetailDto {
        val row = InvStocktakeTable.selectAll()
            .where { (InvStocktakeTable.id eq id) and InvStocktakeTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "盘点单不存在")
        val itemRows = InvStocktakeItemTable.selectAll()
            .where { (InvStocktakeItemTable.stocktakeId eq id) and InvStocktakeItemTable.notDeleted() }
            .orderBy(InvStocktakeItemTable.skuId to SortOrder.ASC, InvStocktakeItemTable.id to SortOrder.ASC)
            .map { item ->
                StocktakeItemRowDto(
                    id = item[InvStocktakeItemTable.id],
                    skuId = item[InvStocktakeItemTable.skuId],
                    skuCode = item[InvStocktakeItemTable.skuCode],
                    productName = item[InvStocktakeItemTable.productName],
                    skuName = item[InvStocktakeItemTable.skuName],
                    systemStock = item[InvStocktakeItemTable.systemStock],
                    actualStock = item[InvStocktakeItemTable.actualStock],
                    diffQty = item[InvStocktakeItemTable.diffQty],
                )
            }
        return StocktakeDetailDto(
            id = row[InvStocktakeTable.id],
            stocktakeNo = row[InvStocktakeTable.stocktakeNo],
            status = row[InvStocktakeTable.status].toInt(),
            remark = row[InvStocktakeTable.remark],
            operatorId = row[InvStocktakeTable.operatorId],
            itemCount = itemRows.size,
            diffCount = itemRows.count { it.diffQty != 0 },
            createdAt = TimeUtils.formatIso(row[InvStocktakeTable.createdAt]) ?: "",
            finishedAt = TimeUtils.formatIso(row[InvStocktakeTable.finishedAt]),
            items = itemRows,
        )
    }


    // ==================== 入库 / 出库单 ====================

    suspend fun listStockOrders(
        type: Int?,
        status: Int?,
        keyword: String?,
        query: PageQuery,
    ): PageResult<StockOrderDto> {
        if (type != null && type !in 0..1) paramError("单据类型不合法", "type")
        if (status != null && status !in 0..2) paramError("单据状态不合法", "status")
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        return dbQuery {
            var cond: Op<Boolean> = InvStockOrderTable.notDeleted()
            if (type != null) cond = cond and (InvStockOrderTable.type eq type.toShort())
            if (status != null) cond = cond and (InvStockOrderTable.status eq status.toShort())
            if (kw != null) cond = cond and ((InvStockOrderTable.orderNo like "%$kw%") or (InvStockOrderTable.remark like "%$kw%"))
            val total = InvStockOrderTable.selectAll().where { cond }.count()
            val rows = InvStockOrderTable.selectAll().where { cond }
                .orderBy(InvStockOrderTable.createdAt to SortOrder.DESC, InvStockOrderTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .toList()
            val ids = rows.map { it[InvStockOrderTable.id] }
            val stats: Map<Long, Pair<Int, Int>> = if (ids.isEmpty()) emptyMap() else {
                InvStockOrderItemTable.selectAll()
                    .where { (InvStockOrderItemTable.orderId inList ids) and InvStockOrderItemTable.notDeleted() }
                    .toList()
                    .groupBy { it[InvStockOrderItemTable.orderId] }
                    .mapValues { (_, items) -> items.size to items.sumOf { it[InvStockOrderItemTable.quantity] } }
            }
            val list = rows.map { row ->
                val id = row[InvStockOrderTable.id]
                val stat = stats[id]
                StockOrderDto(
                    id = id,
                    orderNo = row[InvStockOrderTable.orderNo],
                    type = row[InvStockOrderTable.type].toInt(),
                    typeText = stockOrderTypeText(row[InvStockOrderTable.type].toInt()),
                    status = row[InvStockOrderTable.status].toInt(),
                    statusText = stockOrderStatusText(row[InvStockOrderTable.status].toInt()),
                    remark = row[InvStockOrderTable.remark],
                    operatorId = row[InvStockOrderTable.operatorId],
                    itemCount = stat?.first ?: 0,
                    totalQuantity = stat?.second ?: 0,
                    createdAt = TimeUtils.formatIso(row[InvStockOrderTable.createdAt]) ?: "",
                    confirmedAt = TimeUtils.formatIso(row[InvStockOrderTable.confirmedAt]),
                )
            }
            PageResult.of(list, total, query)
        }
    }

    suspend fun createStockOrder(req: StockOrderCreateRequest, operatorId: Long): StockOrderDetailDto {
        if (req.type !in 0..1) paramError("单据类型不合法", "type")
        val remark = req.remark.trim()
        if (remark.length > 255) paramError("备注不能超过 255 字", "remark")
        if (req.items.isEmpty()) paramError("请至少添加一个商品", "items")
        if (req.items.size > 100) paramError("单张单据最多 100 条明细", "items")
        if (req.items.any { it.skuId <= 0 }) paramError("SKU ID 不合法", "items")
        if (req.items.any { it.quantity <= 0 }) paramError("数量必须大于 0", "items")
        val skuIds = req.items.map { it.skuId }
        if (skuIds.distinct().size != skuIds.size) paramError("明细中存在重复 SKU", "items")
        val selected = req.items.map { StockOrderItemInput(it.skuId, it.quantity) }
        val snapshots = fetchSnapshots(skuIds)
        val products = fetchProducts(snapshots.values.map { it.productId }.distinct())
        val orderNo = ("IO" + bizNoGenerator.next("")).take(32)
        val createdId = dbTx {
            val existingStocks = InvStockTable.selectAll()
                .where { (InvStockTable.skuId inList skuIds) and InvStockTable.notDeleted() }
                .map { it[InvStockTable.skuId] }
                .toSet()
            val missing = skuIds.filter { it !in existingStocks }
            if (missing.isNotEmpty()) bizError(ErrorCodes.SKU_NOT_FOUND, "SKU 库存不存在: ${missing.joinToString(",")}")
            val newId = InvStockOrderTable.insertAudited {
                it[InvStockOrderTable.orderNo] = orderNo
                it[InvStockOrderTable.type] = req.type.toShort()
                it[InvStockOrderTable.status] = 0.toShort()
                it[InvStockOrderTable.remark] = remark
                it[InvStockOrderTable.operatorId] = operatorId
                it[InvStockOrderTable.confirmedAt] = null
            } get InvStockOrderTable.id
            selected.forEach { item ->
                val snap = snapshots[item.skuId]
                val product = snap?.let { products[it.productId] }
                InvStockOrderItemTable.insertAudited {
                    it[InvStockOrderItemTable.orderId] = newId
                    it[InvStockOrderItemTable.skuId] = item.skuId
                    it[InvStockOrderItemTable.productId] = snap?.productId ?: 0L
                    it[InvStockOrderItemTable.skuCode] = (snap?.skuCode ?: "").take(64)
                    it[InvStockOrderItemTable.productName] = (snap?.productName ?: product?.name ?: "").take(128)
                    it[InvStockOrderItemTable.skuName] = (snap?.skuName ?: "").take(128)
                    it[InvStockOrderItemTable.quantity] = item.quantity
                }
            }
            newId
        }
        return getStockOrderDetail(createdId)
    }

    suspend fun getStockOrderDetail(id: Long): StockOrderDetailDto = dbQuery {
        val row = InvStockOrderTable.selectAll()
            .where { (InvStockOrderTable.id eq id) and InvStockOrderTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "单据不存在")
        val items = InvStockOrderItemTable.selectAll()
            .where { (InvStockOrderItemTable.orderId eq id) and InvStockOrderItemTable.notDeleted() }
            .orderBy(InvStockOrderItemTable.id to SortOrder.ASC)
            .map { item ->
                StockOrderItemDto(
                    id = item[InvStockOrderItemTable.id],
                    skuId = item[InvStockOrderItemTable.skuId],
                    productId = item[InvStockOrderItemTable.productId],
                    skuCode = item[InvStockOrderItemTable.skuCode],
                    productName = item[InvStockOrderItemTable.productName],
                    skuName = item[InvStockOrderItemTable.skuName],
                    quantity = item[InvStockOrderItemTable.quantity],
                )
            }
        StockOrderDetailDto(
            id = row[InvStockOrderTable.id],
            orderNo = row[InvStockOrderTable.orderNo],
            type = row[InvStockOrderTable.type].toInt(),
            typeText = stockOrderTypeText(row[InvStockOrderTable.type].toInt()),
            status = row[InvStockOrderTable.status].toInt(),
            statusText = stockOrderStatusText(row[InvStockOrderTable.status].toInt()),
            remark = row[InvStockOrderTable.remark],
            operatorId = row[InvStockOrderTable.operatorId],
            itemCount = items.size,
            totalQuantity = items.sumOf { it.quantity },
            createdAt = TimeUtils.formatIso(row[InvStockOrderTable.createdAt]) ?: "",
            confirmedAt = TimeUtils.formatIso(row[InvStockOrderTable.confirmedAt]),
            items = items,
        )
    }

    suspend fun confirmStockOrder(id: Long, operatorId: Long): StockOrderDetailDto {
        val notifySkuIds = mutableListOf<Long>()
        val outcomes: List<StockAdjustOutcome> = dbTx {
            val row = InvStockOrderTable.selectAll()
                .where { (InvStockOrderTable.id eq id) and InvStockOrderTable.notDeleted() }
                .forUpdate(ForUpdateOption.ForUpdate)
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "单据不存在")
            if (row[InvStockOrderTable.status].toInt() != 0) bizError(ErrorCodes.CONFLICT, "仅待确认的单据可确认")
            val type = row[InvStockOrderTable.type].toInt()
            val orderNo = row[InvStockOrderTable.orderNo]
            val remark = row[InvStockOrderTable.remark].ifBlank { (if (type == 0) "入库单 " else "出库单 ") + orderNo }
            val claimed = InvStockOrderTable.updateAudited({
                (InvStockOrderTable.id eq id) and
                    (InvStockOrderTable.status eq 0.toShort()) and
                    InvStockOrderTable.notDeleted()
            }) {
                it[InvStockOrderTable.status] = 1.toShort()
                it[InvStockOrderTable.confirmedAt] = TimeUtils.now()
            }
            if (claimed == 0) bizError(ErrorCodes.CONFLICT, "单据状态已变更，请刷新后重试")
            val items = InvStockOrderItemTable.selectAll()
                .where { (InvStockOrderItemTable.orderId eq id) and InvStockOrderItemTable.notDeleted() }
                .orderBy(InvStockOrderItemTable.id to SortOrder.ASC)
                .toList()
            val changeType = if (type == 0) InventoryChangeTypes.INBOUND else InventoryChangeTypes.OUTBOUND
            val results = mutableListOf<StockAdjustOutcome>()
            items.forEach { item ->
                val skuId = item[InvStockOrderItemTable.skuId]
                results.add(inventory.adjustInTx(skuId, changeType, item[InvStockOrderItemTable.quantity], remark, operatorId, orderNo))
            }
            if (type == 0) notifySkuIds.addAll(items.map { it[InvStockOrderItemTable.skuId] })
            results
        }
        outcomes.forEach { inventory.syncRedisAfterAdjust(it) }
        if (notifySkuIds.isNotEmpty()) inventory.notifyArrival(notifySkuIds)
        return getStockOrderDetail(id)
    }

    suspend fun cancelStockOrder(id: Long): StockOrderDetailDto {
        dbTx {
            val row = InvStockOrderTable.selectAll()
                .where { (InvStockOrderTable.id eq id) and InvStockOrderTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "单据不存在")
            if (row[InvStockOrderTable.status].toInt() != 0) bizError(ErrorCodes.CONFLICT, "仅待确认的单据可取消")
            InvStockOrderTable.updateAudited({
                (InvStockOrderTable.id eq id) and (InvStockOrderTable.status eq 0.toShort())
            }) {
                it[InvStockOrderTable.status] = 2.toShort()
            }
        }
        return getStockOrderDetail(id)
    }

    private fun stockOrderTypeText(type: Int): String = if (type == 0) "入库单" else "出库单"

    private fun stockOrderStatusText(status: Int): String = when (status) {
        0 -> "待确认"
        1 -> "已确认"
        2 -> "已取消"
        else -> "未知"
    }

    /** 读取库存并按商品/SKU 快照组装；productId 非空时先在 SQL 层过滤。 */
    private suspend fun loadStockItems(productId: Long?): List<StockItemDto> {
        val stocks: List<StockInfo> = dbQuery {
            val query = if (productId != null) {
                InvStockTable.selectAll().where { (InvStockTable.productId eq productId) and InvStockTable.notDeleted() }
            } else {
                InvStockTable.selectAll().where { InvStockTable.notDeleted() }
            }
            query.orderBy(InvStockTable.skuId to SortOrder.ASC).map { it.toStockInfo() }
        }
        if (stocks.isEmpty()) return emptyList()
        val snapshots = fetchSnapshots(stocks.map { it.skuId })
        val productIds = (stocks.map { it.productId } + snapshots.values.map { it.productId }).distinct()
        val products = fetchProducts(productIds)
        return stocks.map { info ->
            val snap = snapshots[info.skuId]
            val product = products[info.productId] ?: snap?.let { products[it.productId] }
            buildStockItem(info, snap, product)
        }
    }

    private fun enrichSingle(info: StockInfo): StockItemDto {
        val snapshots = runCatching { fetchSnapshots(listOf(info.skuId)) }.getOrDefault(emptyMap<Long, SkuSnapshot>())
        val snap = snapshots[info.skuId]
        val productIds = listOfNotNull(info.productId, snap?.productId).distinct()
        val products = runCatching { fetchProducts(productIds) }.getOrDefault(emptyMap<Long, ProductSnapshot>())
        val product = products[info.productId] ?: snap?.let { products[it.productId] }
        return buildStockItem(info, snap, product)
    }

    private fun buildStockItem(info: StockInfo, snap: SkuSnapshot?, product: ProductSnapshot?): StockItemDto {
        val available = info.available
        return StockItemDto(
            skuId = info.skuId,
            productId = snap?.productId ?: info.productId,
            skuCode = snap?.skuCode ?: "",
            productName = snap?.productName ?: product?.name ?: "",
            skuName = snap?.skuName ?: "",
            categoryId = snap?.categoryId ?: product?.categoryId ?: 0,
            imageUrl = snap?.imageUrl ?: product?.mainImage ?: "",
            stock = info.stock,
            lockedStock = info.lockedStock,
            available = available,
            lowStockThreshold = info.lowStockThreshold,
            lowStock = available <= info.lowStockThreshold,
            salesCount = product?.salesCount ?: 0,
        )
    }

    private fun fetchSnapshots(skuIds: Collection<Long>): Map<Long, SkuSnapshot> {
        val ids = skuIds.filter { it > 0 }.distinct()
        if (ids.isEmpty()) return emptyMap()
        return productQuery.getSkuSnapshots(ids)
    }

    private fun fetchProducts(productIds: Collection<Long>): Map<Long, ProductSnapshot> {
        val ids = productIds.filter { it > 0 }.distinct()
        if (ids.isEmpty()) return emptyMap()
        return productQuery.getProduct(ids)
    }

    private fun <T> paginate(items: List<T>, query: PageQuery): PageResult<T> {
        val offset = query.offset.coerceIn(0L, Int.MAX_VALUE.toLong()).toInt()
        val pageItems = if (offset >= items.size) emptyList() else items.drop(offset).take(query.safeSize)
        return PageResult.of(pageItems, items.size.toLong(), query)
    }

    private fun ResultRow.toStockInfo(): StockInfo = StockInfo(
        skuId = this[InvStockTable.skuId],
        productId = this[InvStockTable.productId],
        stock = this[InvStockTable.stock],
        lockedStock = this[InvStockTable.lockedStock],
        lowStockThreshold = this[InvStockTable.lowStockThreshold],
        version = this[InvStockTable.version],
    )
}
