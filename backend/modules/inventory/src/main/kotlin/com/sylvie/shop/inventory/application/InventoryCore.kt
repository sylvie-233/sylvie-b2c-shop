package com.sylvie.shop.inventory.application

import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.inventory.api.ReserveItem
import com.sylvie.shop.inventory.api.ReserveResult
import com.sylvie.shop.inventory.api.StockInfo
import com.sylvie.shop.inventory.infrastructure.InvReservationTable
import com.sylvie.shop.inventory.infrastructure.InvStockLogTable
import com.sylvie.shop.inventory.infrastructure.InvStockTable
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.AuditContext
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ArrivalNotifyPort
import com.sylvie.shop.product.api.SkuStockPort
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.minus
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory
import java.util.Locale

/** 单次库存调整的变更结果（before/after 均为变更后的真实快照）。 */
internal data class StockAdjustOutcome(
    val before: StockInfo,
    val after: StockInfo,
) {
    val oldAvailable: Int get() = (before.stock - before.lockedStock).coerceAtLeast(0)
    val newAvailable: Int get() = (after.stock - after.lockedStock).coerceAtLeast(0)
    val deltaAvailable: Int get() = newAvailable - oldAvailable
}

/** Redis 与 DB 对账结果。 */
data class ReconcileReport(
    val checked: Int = 0,
    val diffCount: Int = 0,
    val missingCount: Int = 0,
    val fixedCount: Int = 0,
    val errorCount: Int = 0,
)

private data class ReservationData(
    val id: Long,
    val orderNo: String,
    val items: List<ReserveItem>,
    val status: Int,
    val validItems: Boolean,
)

private data class ReleaseOutcome(
    val ok: Boolean,
    val items: List<ReserveItem>,
    val availableAfter: Map<Long, Int>,
)

private class ReservationRaceException(val existingStatus: Int) : RuntimeException("reservation exists")
private class StockConditionException(val skuId: Long, val available: Int) : RuntimeException("stock condition failed")
private class ConfirmFailure(val skuId: Long) : RuntimeException("confirm failed")
private class ReleaseFailure(val skuId: Long) : RuntimeException("release failed")

/**
 * 库存核心：实现 InventoryCommand 与 SkuStockPort。
 * 语义：Redis 的 stockKey 存「可用库存」（stock - locked_stock，最小 0，无 TTL）；
 * 下单先 Lua 原子预占 Redis，再在 DB 事务中条件累加 locked_stock 并记流水；支付确认扣减实物库存；取消/超时释放。
 * 所有业务方法幂等，写操作以条件更新与唯一键保证并发安全。
 */
class InventoryCore(
    private val cache: CacheClient,
    private val arrivalNotifyPort: ArrivalNotifyPort? = null,
) : InventoryCommand, SkuStockPort {
    private val log = LoggerFactory.getLogger(InventoryCore::class.java)

    private val reserveLua: String = """
        local n = #KEYS
        for i = 1, n do
          local cur = tonumber(redis.call('GET', KEYS[i]) or '-1')
          local need = tonumber(ARGV[i])
          if cur < 0 then return {2, i, 0} end
          if cur < need then return {1, i, cur} end
        end
        for i = 1, n do redis.call('DECRBY', KEYS[i], tonumber(ARGV[i])) end
        return {0}
    """.trimIndent()

    private val incrIfExistsLua: String = """
        if redis.call('EXISTS', KEYS[1]) == 1 then
          redis.call('INCRBY', KEYS[1], tonumber(ARGV[1]))
          return {1}
        end
        return {0}
    """.trimIndent()

    // ==================== 预占 / 确认 / 释放 ====================

    override fun reserve(orderNo: String, items: List<ReserveItem>, ttlSeconds: Long): ReserveResult {
        val no = orderNo.trim()
        if (no.isEmpty() || no.length > 32) return ReserveResult(false, message = "订单号不合法")
        if (items.isEmpty()) return ReserveResult(false, message = "预占条目不能为空")

        val aggregated = LinkedHashMap<Long, Long>()
        for (item in items) {
            if (item.skuId <= 0) return ReserveResult(false, item.skuId, 0, "SKU ID 不合法")
            if (item.quantity <= 0) return ReserveResult(false, item.skuId, 0, "预占数量必须大于 0")
            val sum = (aggregated[item.skuId] ?: 0L) + item.quantity.toLong()
            if (sum > Int.MAX_VALUE.toLong()) return ReserveResult(false, item.skuId, 0, "预占数量过大")
            aggregated[item.skuId] = sum
        }
        val sorted = aggregated.entries.sortedBy { it.key }.map { ReserveItem(it.key, it.value.toInt()) }
        val skuIds = sorted.map { it.skuId }
        val itemsJsonValue = encodeReservationItems(sorted)
        if (itemsJsonValue.length > 1024) return ReserveResult(false, message = "预占条目过多")

        // 幂等：同订单号已有预占记录直接按状态返回
        readReservation(no)?.let { return reserveResultForStatus(it.status) }

        // 首次前确保 Redis key 存在（无 TTL 常驻可用库存）
        val initialRows = loadStockRows(skuIds)
        for (skuId in skuIds) {
            val row = initialRows[skuId] ?: return ReserveResult(false, skuId, 0, "库存不足")
            ensureStockKey(skuId, row)
        }

        val keys = skuIds.map { CacheKeys.stockKey(it) }
        val args = sorted.map { it.quantity.toString() }
        val firstLua: List<Any?> = try {
            cache.evalList(reserveLua, keys, args)
        } catch (e: Exception) {
            log.error("库存预占 Lua 执行失败 orderNo={}: {}", no, e.message)
            return ReserveResult(false, null, 0, "库存服务暂不可用，请稍后重试")
        }
        var code = firstLua.firstOrNull().asLongOrNull() ?: -1L
        var lua = firstLua

        // code=2 表示存在未初始化 key：从 DB 初始化后重试一次
        if (code == 2L) {
            val retryIdx = ((lua.getOrNull(1).asLongOrNull() ?: 1L).toInt() - 1).coerceIn(0, skuIds.lastIndex)
            val freshRows = loadStockRows(skuIds)
            val missingSku = skuIds[retryIdx]
            if (freshRows[missingSku] == null) return ReserveResult(false, missingSku, 0, "库存不足")
            for (skuId in skuIds) {
                freshRows[skuId]?.let { ensureStockKey(skuId, it) }
            }
            lua = try {
                cache.evalList(reserveLua, keys, args)
            } catch (e: Exception) {
                log.error("库存预占 Lua 重试失败 orderNo={}: {}", no, e.message)
                return ReserveResult(false, null, 0, "库存服务暂不可用，请稍后重试")
            }
            code = lua.firstOrNull().asLongOrNull() ?: -1L
        }

        if (code == 1L) {
            val idx = ((lua.getOrNull(1).asLongOrNull() ?: 1L).toInt() - 1).coerceIn(0, skuIds.lastIndex)
            val failSku = skuIds[idx]
            val available = (lua.getOrNull(2).asLongOrNull() ?: 0L).coerceIn(0L, Int.MAX_VALUE.toLong()).toInt()
            return ReserveResult(false, failSku, available, "库存不足")
        }
        if (code != 0L) {
            val idx = ((lua.getOrNull(1).asLongOrNull() ?: 1L).toInt() - 1).coerceIn(0, skuIds.lastIndex)
            return ReserveResult(false, skuIds[idx], 0, "库存预占失败，请稍后重试")
        }

        try {
            dbTxBlocking {
                val lastAt = TimeUtils.now()
                val existingInTx = InvReservationTable.selectAll()
                    .where { (InvReservationTable.orderNo eq no) and InvReservationTable.notDeleted() }
                    .limit(1)
                    .firstOrNull()
                if (existingInTx != null) {
                    throw ReservationRaceException(existingInTx[InvReservationTable.status].toInt())
                }
                for (item in sorted) {
                    val updated = InvStockTable.updateAudited({
                        (InvStockTable.skuId eq item.skuId) and
                            InvStockTable.notDeleted() and
                            ((InvStockTable.lockedStock + item.quantity) lessEq InvStockTable.stock)
                    }) {
                        it[InvStockTable.lockedStock] = InvStockTable.lockedStock + item.quantity
                    }
                    if (updated == 0) {
                        val latest = InvStockTable.selectAll()
                            .where { (InvStockTable.skuId eq item.skuId) and InvStockTable.notDeleted() }
                            .limit(1)
                            .firstOrNull()
                        val avail = latest?.let { (it[InvStockTable.stock] - it[InvStockTable.lockedStock]).coerceAtLeast(0) } ?: 0
                        throw StockConditionException(item.skuId, avail)
                    }
                    val afterRow = InvStockTable.selectAll()
                        .where { (InvStockTable.skuId eq item.skuId) and InvStockTable.notDeleted() }
                        .limit(1)
                        .firstOrNull() ?: throw StockConditionException(item.skuId, 0)
                    val lockedAfter = afterRow[InvStockTable.lockedStock]
                    val stockAfter = afterRow[InvStockTable.stock]
                    InvStockLogTable.insertAudited {
                        it[InvStockLogTable.skuId] = item.skuId
                        it[InvStockLogTable.productId] = afterRow[InvStockTable.productId]
                        it[InvStockLogTable.changeType] = InventoryChangeTypes.RESERVE.toShort()
                        it[InvStockLogTable.changeQty] = -item.quantity
                        it[InvStockLogTable.beforeStock] = stockAfter
                        it[InvStockLogTable.afterStock] = stockAfter
                        it[InvStockLogTable.beforeLocked] = lockedAfter - item.quantity
                        it[InvStockLogTable.afterLocked] = lockedAfter
                        it[InvStockLogTable.bizNo] = no
                        it[InvStockLogTable.remark] = "下单预占"
                        it[InvStockLogTable.operatorId] = 0
                    }
                }
                InvReservationTable.insertAudited {
                    it[InvReservationTable.orderNo] = no
                    it[InvReservationTable.userId] = 0
                    it[InvReservationTable.itemsJson] = itemsJsonValue
                    it[InvReservationTable.status] = 0.toShort()
                    it[InvReservationTable.expireAt] = lastAt.plusSeconds(ttlSeconds.coerceAtLeast(1))
                    it[InvReservationTable.confirmedAt] = null
                    it[InvReservationTable.releasedAt] = null
                }
            }
        } catch (e: ReservationRaceException) {
            compensateRedisReserve(sorted)
            return reserveResultForStatus(e.existingStatus)
        } catch (e: StockConditionException) {
            compensateRedisReserve(sorted)
            return ReserveResult(false, e.skuId, e.available, "库存不足")
        } catch (e: Exception) {
            compensateRedisReserve(sorted)
            val concurrent = runCatching { readReservation(no) }.getOrNull()
            if (concurrent != null) return reserveResultForStatus(concurrent.status)
            log.error("库存预占事务失败 orderNo={}", no, e)
            return ReserveResult(false, null, 0, "库存预占失败")
        }
        return ReserveResult(true)
    }

    override fun confirm(orderNo: String): Boolean {
        val no = orderNo.trim()
        if (no.isEmpty()) return false
        val reservation = readReservation(no) ?: return false
        when (reservation.status) {
            1 -> return true
            2, 3 -> return false
            0 -> Unit
            else -> return false
        }
        if (!reservation.validItems) {
            log.error("库存预占明细 JSON 非法，无法确认 orderNo={}", no)
            return false
        }
        val items = reservation.items.sortedBy { it.skuId }
        return try {
            dbTxBlocking {
                val now = TimeUtils.now()
                val claimed = InvReservationTable.updateAudited({
                    (InvReservationTable.id eq reservation.id) and
                        (InvReservationTable.status eq 0.toShort()) and
                        InvReservationTable.notDeleted()
                }) {
                    it[InvReservationTable.status] = 1.toShort()
                    it[InvReservationTable.confirmedAt] = now
                }
                if (claimed == 0) {
                    val latest = InvReservationTable.selectAll()
                        .where { InvReservationTable.id eq reservation.id }
                        .limit(1)
                        .firstOrNull()?.get(InvReservationTable.status)?.toInt()
                    return@dbTxBlocking latest == 1
                }
                for (item in items) {
                    val updated = InvStockTable.updateAudited({
                        (InvStockTable.skuId eq item.skuId) and
                            InvStockTable.notDeleted() and
                            (InvStockTable.lockedStock greaterEq item.quantity) and
                            (InvStockTable.stock greaterEq item.quantity)
                    }) {
                        it[InvStockTable.stock] = InvStockTable.stock - item.quantity
                        it[InvStockTable.lockedStock] = InvStockTable.lockedStock - item.quantity
                    }
                    if (updated == 0) throw ConfirmFailure(item.skuId)
                    val afterRow = InvStockTable.selectAll()
                        .where { (InvStockTable.skuId eq item.skuId) and InvStockTable.notDeleted() }
                        .limit(1)
                        .firstOrNull() ?: throw ConfirmFailure(item.skuId)
                    val stockAfter = afterRow[InvStockTable.stock]
                    val lockedAfter = afterRow[InvStockTable.lockedStock]
                    InvStockLogTable.insertAudited {
                        it[InvStockLogTable.skuId] = item.skuId
                        it[InvStockLogTable.productId] = afterRow[InvStockTable.productId]
                        it[InvStockLogTable.changeType] = InventoryChangeTypes.CONFIRM.toShort()
                        it[InvStockLogTable.changeQty] = -item.quantity
                        it[InvStockLogTable.beforeStock] = stockAfter + item.quantity
                        it[InvStockLogTable.afterStock] = stockAfter
                        it[InvStockLogTable.beforeLocked] = lockedAfter + item.quantity
                        it[InvStockLogTable.afterLocked] = lockedAfter
                        it[InvStockLogTable.bizNo] = no
                        it[InvStockLogTable.remark] = "支付扣减"
                        it[InvStockLogTable.operatorId] = 0
                    }
                }
                true
            }
        } catch (e: ConfirmFailure) {
            log.warn("库存支付确认扣减失败 orderNo={} skuId={}（锁定或库存不足）", no, e.skuId)
            false
        } catch (e: Exception) {
            log.error("库存支付确认异常 orderNo={}", no, e)
            false
        }
    }

    override fun release(orderNo: String): Boolean {
        val no = orderNo.trim()
        if (no.isEmpty()) return false
        val reservation = readReservation(no) ?: return false
        when (reservation.status) {
            2, 3 -> return true
            1 -> return false
            0 -> Unit
            else -> return false
        }
        if (!reservation.validItems) {
            log.error("库存预占明细 JSON 非法，无法释放 orderNo={}", no)
            return false
        }
        val items = reservation.items.sortedBy { it.skuId }
        val outcome: ReleaseOutcome = try {
            dbTxBlocking {
                val now = TimeUtils.now()
                val claimed = InvReservationTable.updateAudited({
                    (InvReservationTable.id eq reservation.id) and
                        (InvReservationTable.status eq 0.toShort()) and
                        InvReservationTable.notDeleted()
                }) {
                    it[InvReservationTable.status] = 2.toShort()
                    it[InvReservationTable.releasedAt] = now
                }
                if (claimed == 0) {
                    val latest = InvReservationTable.selectAll()
                        .where { InvReservationTable.id eq reservation.id }
                        .limit(1)
                        .firstOrNull()?.get(InvReservationTable.status)?.toInt()
                    return@dbTxBlocking ReleaseOutcome(
                        ok = latest == 2 || latest == 3,
                        items = emptyList(),
                        availableAfter = emptyMap(),
                    )
                }
                val availableAfter = mutableMapOf<Long, Int>()
                for (item in items) {
                    val updated = InvStockTable.updateAudited({
                        (InvStockTable.skuId eq item.skuId) and
                            InvStockTable.notDeleted() and
                            (InvStockTable.lockedStock greaterEq item.quantity)
                    }) {
                        it[InvStockTable.lockedStock] = InvStockTable.lockedStock - item.quantity
                    }
                    if (updated == 0) throw ReleaseFailure(item.skuId)
                    val afterRow = InvStockTable.selectAll()
                        .where { (InvStockTable.skuId eq item.skuId) and InvStockTable.notDeleted() }
                        .limit(1)
                        .firstOrNull() ?: throw ReleaseFailure(item.skuId)
                    val stockAfter = afterRow[InvStockTable.stock]
                    val lockedAfter = afterRow[InvStockTable.lockedStock]
                    availableAfter[item.skuId] = (stockAfter - lockedAfter).coerceAtLeast(0)
                    InvStockLogTable.insertAudited {
                        it[InvStockLogTable.skuId] = item.skuId
                        it[InvStockLogTable.productId] = afterRow[InvStockTable.productId]
                        it[InvStockLogTable.changeType] = InventoryChangeTypes.RELEASE.toShort()
                        it[InvStockLogTable.changeQty] = item.quantity
                        it[InvStockLogTable.beforeStock] = stockAfter
                        it[InvStockLogTable.afterStock] = stockAfter
                        it[InvStockLogTable.beforeLocked] = lockedAfter + item.quantity
                        it[InvStockLogTable.afterLocked] = lockedAfter
                        it[InvStockLogTable.bizNo] = no
                        it[InvStockLogTable.remark] = "释放预占"
                        it[InvStockLogTable.operatorId] = 0
                    }
                }
                ReleaseOutcome(true, items, availableAfter)
            }
        } catch (e: ReleaseFailure) {
            log.warn("库存释放预占失败 orderNo={} skuId={}（锁定数量不足）", no, e.skuId)
            return false
        } catch (e: Exception) {
            log.error("库存释放预占异常 orderNo={}", no, e)
            return false
        }
        if (!outcome.ok) return false
        for (item in outcome.items) {
            val afterAvail = outcome.availableAfter[item.skuId] ?: 0
            syncRedisIncrement(item.skuId, item.quantity) { afterAvail }
        }
        return true
    }

    // ==================== 回补 / 调整 / 初始化 ====================

    override fun restore(skuId: Long, quantity: Int, bizNo: String, reason: String, operatorId: Long): Boolean {
        if (quantity <= 0) paramError("回补数量必须大于 0", "quantity")
        val remark = reason.trim().ifBlank { "库存回补" }.take(255)
        val targetSkuId = skuId
        val qtyValue = quantity
        val bizNoValue = bizNo.take(64)
        val remarkValue = remark
        val operatorValue = operatorId
        val outcome: StockAdjustOutcome? = dbTxBlocking {
            val beforeRow = InvStockTable.selectAll()
                .where { (InvStockTable.skuId eq skuId) and InvStockTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: return@dbTxBlocking null
            val updated = InvStockTable.updateAudited({
                (InvStockTable.id eq beforeRow[InvStockTable.id]) and InvStockTable.notDeleted()
            }) {
                it[InvStockTable.stock] = InvStockTable.stock + qtyValue
            }
            if (updated == 0) return@dbTxBlocking null
            val afterRow = InvStockTable.selectAll()
                .where { InvStockTable.id eq beforeRow[InvStockTable.id] }
                .limit(1)
                .firstOrNull() ?: return@dbTxBlocking null
            val stockAfter = afterRow[InvStockTable.stock]
            val lockedAfter = afterRow[InvStockTable.lockedStock]
            val stockBefore = stockAfter - qtyValue
            InvStockLogTable.insertAudited {
                it[InvStockLogTable.skuId] = targetSkuId
                it[InvStockLogTable.productId] = afterRow[InvStockTable.productId]
                it[InvStockLogTable.changeType] = InventoryChangeTypes.RESTORE.toShort()
                it[InvStockLogTable.changeQty] = qtyValue
                it[InvStockLogTable.beforeStock] = stockBefore
                it[InvStockLogTable.afterStock] = stockAfter
                it[InvStockLogTable.beforeLocked] = lockedAfter
                it[InvStockLogTable.afterLocked] = lockedAfter
                it[InvStockLogTable.bizNo] = bizNoValue
                it[InvStockLogTable.remark] = remarkValue
                it[InvStockLogTable.operatorId] = operatorValue
            }
            val beforeInfo = StockInfo(
                skuId = targetSkuId,
                productId = afterRow[InvStockTable.productId],
                stock = stockBefore,
                lockedStock = lockedAfter,
                lowStockThreshold = afterRow[InvStockTable.lowStockThreshold],
                version = beforeRow[InvStockTable.version],
            )
            StockAdjustOutcome(beforeInfo, afterRow.toStockInfo())
        }
        if (outcome == null) {
            log.warn("库存回补失败：SKU 库存记录不存在 skuId={} bizNo={}", skuId, bizNo)
            return false
        }
        syncRedisAfterAdjust(outcome)
        if (outcome.deltaAvailable > 0) {
            runCatching { arrivalNotifyPort?.notifyRestock(listOf(skuId)) }
        }
        return true
    }

    override fun adjust(skuId: Long, changeType: Int, quantity: Int, reason: String, operatorId: Long): StockInfo {
        val outcome = dbTxBlocking { adjustInTx(skuId, changeType, quantity, reason, operatorId, "") }
        syncRedisAfterAdjust(outcome)
        if (outcome.deltaAvailable > 0) {
            runCatching { arrivalNotifyPort?.notifyRestock(listOf(skuId)) }
        }
        return outcome.after
    }

    /**
     * 在调用方已开启的 DB 事务内执行库存调整（不访问 Redis、不单独提交事务）。
     * 盘点完成等需要多 SKU 原子调整的场景复用该方法，事务提交后再统一同步 Redis。
     */
    internal fun adjustInTx(
        skuId: Long,
        changeType: Int,
        quantity: Int,
        reason: String,
        operatorId: Long,
        bizNo: String,
    ): StockAdjustOutcome {
        if (skuId <= 0) paramError("SKU ID 不合法", "skuId")
        if (changeType !in InventoryChangeTypes.ADJUSTABLE) paramError("不支持的库存调整类型", "changeType")
        val remark = reason.trim()
        if (remark.isEmpty()) paramError("调整原因不能为空", "reason")
        if (remark.length > 255) paramError("调整原因不能超过 255 字", "reason")
        if (changeType != InventoryChangeTypes.STOCKTAKE && quantity <= 0) {
            paramError("数量必须大于 0", "quantity")
        }

        val row = InvStockTable.selectAll()
            .where { (InvStockTable.skuId eq skuId) and InvStockTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.SKU_NOT_FOUND, "SKU库存不存在")

        val delta: Int = when (changeType) {
            InventoryChangeTypes.INBOUND -> quantity
            InventoryChangeTypes.OUTBOUND -> -quantity
            else -> quantity
        }
        val targetSkuId = skuId
        val typeShort = changeType.toShort()
        val qtyChange = delta
        val remarkValue = remark
        val bizNoValue = bizNo.take(64)
        val operatorValue = operatorId
        val rowId = row[InvStockTable.id]

        var skippedNoop = false
        if (changeType == InventoryChangeTypes.STOCKTAKE && quantity == 0) {
            skippedNoop = true
        } else {
            val updated: Int = when {
                changeType == InventoryChangeTypes.INBOUND -> InvStockTable.updateAudited({
                    (InvStockTable.id eq rowId) and InvStockTable.notDeleted()
                }) {
                    it[InvStockTable.stock] = InvStockTable.stock + quantity
                }
                changeType == InventoryChangeTypes.OUTBOUND -> InvStockTable.updateAudited({
                    (InvStockTable.id eq rowId) and
                        InvStockTable.notDeleted() and
                        (InvStockTable.stock greaterEq (InvStockTable.lockedStock + quantity))
                }) {
                    it[InvStockTable.stock] = InvStockTable.stock - quantity
                }
                quantity > 0 -> InvStockTable.updateAudited({
                    (InvStockTable.id eq rowId) and
                        InvStockTable.notDeleted() and
                        ((InvStockTable.stock + quantity) greaterEq InvStockTable.lockedStock)
                }) {
                    it[InvStockTable.stock] = InvStockTable.stock + quantity
                }
                else -> {
                    val absDeltaLong = -(quantity.toLong())
                    if (absDeltaLong > Int.MAX_VALUE.toLong()) paramError("数量超出范围", "quantity")
                    val absDelta = absDeltaLong.toInt()
                    InvStockTable.updateAudited({
                        (InvStockTable.id eq rowId) and
                            InvStockTable.notDeleted() and
                            (InvStockTable.stock greaterEq (InvStockTable.lockedStock + absDelta))
                    }) {
                        it[InvStockTable.stock] = InvStockTable.stock - absDelta
                    }
                }
            }
            if (updated == 0) {
                val latest = InvStockTable.selectAll()
                    .where { (InvStockTable.id eq rowId) and InvStockTable.notDeleted() }
                    .limit(1)
                    .firstOrNull()
                if (latest == null) bizError(ErrorCodes.SKU_NOT_FOUND, "SKU库存不存在")
                if (changeType == InventoryChangeTypes.OUTBOUND) {
                    val avail = (latest[InvStockTable.stock] - latest[InvStockTable.lockedStock]).coerceAtLeast(0)
                    bizError(ErrorCodes.STOCK_NOT_ENOUGH, "库存不足，当前可用 $avail")
                }
                if (changeType == InventoryChangeTypes.STOCKTAKE) {
                    bizError(ErrorCodes.STOCK_NOT_ENOUGH, "库存不足，调整后可用库存不能为负")
                }
                bizError(ErrorCodes.CONFLICT, "库存更新冲突，请稍后重试")
            }
        }

        val afterRow = InvStockTable.selectAll()
            .where { (InvStockTable.id eq rowId) and InvStockTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.SYSTEM_ERROR, "库存更新后读取失败")
        val stockAfter = afterRow[InvStockTable.stock]
        val lockedAfter = afterRow[InvStockTable.lockedStock]
        val stockBefore = stockAfter - qtyChange
        val lockedBefore = lockedAfter
        val beforeStockValue = if (skippedNoop) stockAfter else stockBefore
        InvStockLogTable.insertAudited {
            it[InvStockLogTable.skuId] = targetSkuId
            it[InvStockLogTable.productId] = afterRow[InvStockTable.productId]
            it[InvStockLogTable.changeType] = typeShort
            it[InvStockLogTable.changeQty] = qtyChange
            it[InvStockLogTable.beforeStock] = beforeStockValue
            it[InvStockLogTable.afterStock] = stockAfter
            it[InvStockLogTable.beforeLocked] = lockedBefore
            it[InvStockLogTable.afterLocked] = lockedAfter
            it[InvStockLogTable.bizNo] = bizNoValue
            it[InvStockLogTable.remark] = remarkValue
            it[InvStockLogTable.operatorId] = operatorValue
        }
        val beforeInfo = StockInfo(
            skuId = targetSkuId,
            productId = afterRow[InvStockTable.productId],
            stock = beforeStockValue,
            lockedStock = lockedBefore,
            lowStockThreshold = afterRow[InvStockTable.lowStockThreshold],
            version = row[InvStockTable.version],
        )
        return StockAdjustOutcome(beforeInfo, afterRow.toStockInfo())
    }

    override fun initStock(skuId: Long, productId: Long, stock: Int, lowStockThreshold: Int) {
        if (skuId <= 0) return
        val safeStock = stock.coerceAtLeast(0)
        val threshold = lowStockThreshold.coerceAtLeast(0)
        val targetSkuId = skuId
        val targetProductId = productId
        val operatorValue = AuditContext.currentOperatorId()
        val inserted = try {
            dbTxBlocking {
                val exists = InvStockTable.selectAll()
                    .where { InvStockTable.skuId eq skuId }
                    .count() > 0
                if (exists) return@dbTxBlocking false
                InvStockTable.insertAudited {
                    it[InvStockTable.skuId] = targetSkuId
                    it[InvStockTable.productId] = targetProductId
                    it[InvStockTable.stock] = safeStock
                    it[InvStockTable.lockedStock] = 0
                    it[InvStockTable.lowStockThreshold] = threshold
                }
                InvStockLogTable.insertAudited {
                    it[InvStockLogTable.skuId] = targetSkuId
                    it[InvStockLogTable.productId] = targetProductId
                    it[InvStockLogTable.changeType] = InventoryChangeTypes.INIT.toShort()
                    it[InvStockLogTable.changeQty] = safeStock
                    it[InvStockLogTable.beforeStock] = 0
                    it[InvStockLogTable.afterStock] = safeStock
                    it[InvStockLogTable.beforeLocked] = 0
                    it[InvStockLogTable.afterLocked] = 0
                    it[InvStockLogTable.bizNo] = ""
                    it[InvStockLogTable.remark] = "初始入库"
                    it[InvStockLogTable.operatorId] = operatorValue
                }
                true
            }
        } catch (e: Exception) {
            val existsNow = runCatching {
                dbTxBlocking { InvStockTable.selectAll().where { InvStockTable.skuId eq skuId }.count() > 0 }
            }.getOrDefault(false)
            if (existsNow) return
            throw e
        }
        if (!inserted) return
        try {
            cache.setIfAbsent(CacheKeys.stockKey(skuId), safeStock.toString(), 0)
        } catch (e: Exception) {
            log.warn("初始化库存 Redis key 失败 skuId={}: {}", skuId, e.message)
        }
    }

    // ==================== 查询 / 对账 ====================

    override fun getStocks(skuIds: Collection<Long>): Map<Long, StockInfo> {
        val ids = skuIds.filter { it > 0 }.distinct()
        if (ids.isEmpty()) return emptyMap()
        return dbTxBlocking {
            InvStockTable.selectAll()
                .where { (InvStockTable.skuId inList ids) and InvStockTable.notDeleted() }
                .map { it.toStockInfo() }
                .associateBy { it.skuId }
        }
    }

    override fun allStocks(): List<StockInfo> = dbTxBlocking {
        InvStockTable.selectAll()
            .where { InvStockTable.notDeleted() }
            .orderBy(InvStockTable.skuId to SortOrder.ASC)
            .map { it.toStockInfo() }
    }

    override fun availableStock(skuIds: Collection<Long>): Map<Long, Int> {
        val ids = skuIds.distinct()
        if (ids.isEmpty()) return emptyMap()
        val stocks = getStocks(ids)
        return ids.associateWith { (stocks[it]?.available ?: 0) }
    }

    /** 每日对账：以 DB 可用库存为准覆盖 Redis 差异，仅记录日志不改库存数据。 */
    fun reconcileRedis(): ReconcileReport {
        val stocks = allStocks()
        var diffs = 0
        var missing = 0
        var fixed = 0
        var errors = 0
        for (info in stocks) {
            val key = CacheKeys.stockKey(info.skuId)
            val raw = try {
                cache.get(key)
            } catch (e: Exception) {
                errors++
                log.warn("库存对账读取 Redis 失败 skuId={}: {}", info.skuId, e.message)
                continue
            }
            val redisValue = raw?.toIntOrNull()
            if (raw != null && redisValue == info.available) continue
            diffs++
            if (raw == null) missing++
            log.warn(
                "库存对账发现差异 skuId={} dbAvailable={} redisValue={}，以 DB 为准覆盖",
                info.skuId, info.available, raw ?: "缺失",
            )
            try {
                cache.setPersistent(key, info.available.toString())
                fixed++
            } catch (e: Exception) {
                errors++
                log.error("库存对账覆盖 Redis 失败 skuId={}: {}", info.skuId, e.message)
            }
        }
        return ReconcileReport(
            checked = stocks.size,
            diffCount = diffs,
            missingCount = missing,
            fixedCount = fixed,
            errorCount = errors,
        )
    }

    /** 供盘点完成等已提交事务的调用方在事务外同步 Redis（存在则 INCRBY 差额，不存在则按 DB 可用初始化）。 */
    internal fun notifyArrival(skuIds: Collection<Long>) {
        if (skuIds.isEmpty()) return
        runCatching { arrivalNotifyPort?.notifyRestock(skuIds.distinct()) }
    }

    internal fun syncRedisAfterAdjust(outcome: StockAdjustOutcome) {
        syncRedisIncrement(outcome.after.skuId, outcome.deltaAvailable) { outcome.newAvailable }
    }

    // ==================== 内部辅助 ====================

    private fun reserveResultForStatus(status: Int): ReserveResult = when (status) {
        0, 1 -> ReserveResult(true)
        3 -> ReserveResult(false, null, 0, "库存预占已过期")
        else -> ReserveResult(false, null, 0, "库存预占已释放")
    }

    private fun readReservation(orderNo: String): ReservationData? = dbTxBlocking {
        InvReservationTable.selectAll()
            .where { (InvReservationTable.orderNo eq orderNo) and InvReservationTable.notDeleted() }
            .limit(1)
            .firstOrNull()?.toReservationData()
    }

    private fun ResultRow.toReservationData(): ReservationData {
        val raw = this[InvReservationTable.itemsJson]
        val (items, valid) = decodeReservationItems(raw)
        return ReservationData(
            id = this[InvReservationTable.id],
            orderNo = this[InvReservationTable.orderNo],
            items = items,
            status = this[InvReservationTable.status].toInt(),
            validItems = valid,
        )
    }

    private fun encodeReservationItems(items: List<ReserveItem>): String =
        ShopJson.encodeToString(items.map { ReservationItemJson(skuId = it.skuId, quantity = it.quantity) })

    private fun decodeReservationItems(raw: String): Pair<List<ReserveItem>, Boolean> {
        if (raw.isBlank()) return emptyList<ReserveItem>() to true
        val decoded = runCatching { ShopJson.decodeFromString<List<ReservationItemJson>>(raw) }.getOrNull()
            ?: return emptyList<ReserveItem>() to false
        val items = decoded.map { ReserveItem(skuId = it.skuId, quantity = it.quantity) }
        val valid = items.all { it.skuId > 0 && it.quantity > 0 } &&
            items.sumOf { it.quantity.toLong() } <= Int.MAX_VALUE.toLong()
        return items to valid
    }

    private fun loadStockRows(skuIds: Collection<Long>): Map<Long, ResultRow> {
        val ids = skuIds.distinct()
        if (ids.isEmpty()) return emptyMap()
        return dbTxBlocking {
            InvStockTable.selectAll()
                .where { (InvStockTable.skuId inList ids) and InvStockTable.notDeleted() }
                .toList()
        }.associateBy { it[InvStockTable.skuId] }
    }

    private fun loadAvailableMap(skuIds: Collection<Long>): Map<Long, Int> {
        val ids = skuIds.distinct()
        if (ids.isEmpty()) return emptyMap()
        return dbTxBlocking {
            InvStockTable.selectAll()
                .where { (InvStockTable.skuId inList ids) and InvStockTable.notDeleted() }
                .associate { row ->
                    val avail = (row[InvStockTable.stock] - row[InvStockTable.lockedStock]).coerceAtLeast(0)
                    row[InvStockTable.skuId] to avail
                }
        }
    }

    private fun ensureStockKey(skuId: Long, row: ResultRow) {
        val available = (row[InvStockTable.stock] - row[InvStockTable.lockedStock]).coerceAtLeast(0)
        try {
            cache.setIfAbsent(CacheKeys.stockKey(skuId), available.toString(), 0)
        } catch (e: Exception) {
            log.warn("初始化库存 Redis key 失败 skuId={}: {}", skuId, e.message)
        }
    }

    /** 预占失败补偿：把已 DECR 的 Redis 可用库存加回（key 不存在时以 DB 当前可用初始化）。 */
    private fun compensateRedisReserve(items: List<ReserveItem>) {
        val fallbackMap: Map<Long, Int> by lazy { loadAvailableMap(items.map { it.skuId }) }
        for (item in items) {
            syncRedisIncrement(item.skuId, item.quantity) { fallbackMap[item.skuId] ?: 0 }
        }
    }

    /**
     * Redis 可用库存增量同步：key 存在时原子 INCRBY delta；不存在时以 fallbackAvailable 初始化。
     * 用于释放预占、退款回补、库存调整以及预占失败补偿。
     */
    private fun syncRedisIncrement(skuId: Long, delta: Int, fallbackAvailable: () -> Int) {
        val key = CacheKeys.stockKey(skuId)
        try {
            val result = cache.evalList(incrIfExistsLua, listOf(key), listOf(delta.toString()))
            val existed = result.firstOrNull().asLongOrNull() == 1L
            if (!existed) {
                val available = fallbackAvailable().coerceAtLeast(0)
                cache.setIfAbsent(key, available.toString(), 0)
            }
        } catch (e: Exception) {
            log.warn("同步 Redis 库存失败 skuId={} delta={}: {}", skuId, delta, e.message)
        }
    }

    private fun ResultRow.toStockInfo(): StockInfo = StockInfo(
        skuId = this[InvStockTable.skuId],
        productId = this[InvStockTable.productId],
        stock = this[InvStockTable.stock],
        lockedStock = this[InvStockTable.lockedStock],
        lowStockThreshold = this[InvStockTable.lowStockThreshold],
        version = this[InvStockTable.version],
    )

    private fun Any?.asLongOrNull(): Long? = when (this) {
        is Long -> this
        is Int -> this.toLong()
        is Short -> this.toLong()
        is Byte -> this.toLong()
        is Number -> this.toLong()
        is String -> this.trim().lowercase(Locale.ROOT).toLongOrNull()
        else -> null
    }
}
