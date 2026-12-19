package com.sylvie.shop.cart.application

import com.sylvie.shop.cart.api.CartLine
import com.sylvie.shop.cart.infrastructure.CartItemRecord
import com.sylvie.shop.cart.infrastructure.CartRepository
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.SkuSnapshot
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.exceptions.ExposedSQLException
import java.math.BigDecimal

// 购物车业务实现：实时校验商品快照、维护条目、计算汇总与游客合并。
class CartService(
    private val productQuery: ProductQuery,
    private val settingProvider: SettingProvider,
    private val repository: CartRepository = CartRepository(),
) {

    // ==================== Portal 读接口 ====================

    suspend fun getCartView(memberId: Long): CartView = buildView(memberId)

    suspend fun count(memberId: Long): CartCountDto = dbQuery {
        val rows = repository.listByUser(memberId)
        CartCountDto(
            count = rows.sumOf { it.quantity },
            itemCount = rows.size,
        )
    }

    // ==================== Portal 写接口 ====================

    suspend fun addItem(memberId: Long, skuId: Long, quantity: Int): CartView {
        addItemInternal(memberId, skuId, quantity)
        return buildView(memberId)
    }

    suspend fun updateItem(
        memberId: Long,
        itemId: Long,
        quantity: Int?,
        selected: Boolean?,
    ): CartView {
        val row = dbQuery { repository.findOwned(memberId, itemId) }
            ?: bizError(ErrorCodes.CART_ITEM_NOT_FOUND, "购物车商品不存在")
        if (quantity != null) {
            validateUpdateQuantity(row, quantity)
        }
        dbTx {
            val affected = repository.updateOwned(
                memberId = memberId,
                itemId = itemId,
                newQuantity = quantity,
                isSelected = selected,
            )
            if (affected == 0) {
                bizError(ErrorCodes.CART_ITEM_NOT_FOUND, "购物车商品不存在")
            }
        }
        return buildView(memberId)
    }

    suspend fun selectAll(memberId: Long, selected: Boolean): CartView {
        dbTx { repository.updateAllSelected(memberId, selected) }
        return buildView(memberId)
    }

    suspend fun deleteItem(memberId: Long, itemId: Long): CartView {
        dbTx { repository.deleteOwned(memberId, itemId) }
        return buildView(memberId)
    }

    suspend fun removeItems(memberId: Long, ids: List<Long>): CartView {
        val distinctIds = ids.filter { it > 0 }.distinct()
        if (distinctIds.isNotEmpty()) {
            dbTx { repository.deleteOwnedByIds(memberId, distinctIds) }
        }
        return buildView(memberId)
    }

    suspend fun clearCart(memberId: Long, onlyInvalid: Boolean): CartView {
        if (onlyInvalid) {
            val rows = dbQuery { repository.listByUser(memberId) }
            val snapshots = loadSnapshots(rows.map { it.skuId })
            val invalidIds = rows.mapNotNull { row ->
                val (valid, _) = evaluateValidity(row.quantity, snapshots[row.skuId])
                if (valid) null else row.id
            }
            if (invalidIds.isNotEmpty()) {
                dbTx { repository.deleteOwnedByIds(memberId, invalidIds) }
            }
        } else {
            dbTx { repository.deleteAllOwned(memberId) }
        }
        return buildView(memberId)
    }

    suspend fun mergeCart(memberId: Long, items: List<MergeCartItem>): MergeCartResult {
        if (items.isEmpty()) {
            return MergeCartResult(
                mergedCount = 0,
                skipped = emptyList(),
                cart = buildView(memberId),
            )
        }
        val snapshots = loadSnapshots(items.map { it.skuId })
        val settings = readSettings()
        val outcome = runMergeTxWithRetry(memberId, items, snapshots, settings.maxCartItems)
        return MergeCartResult(
            mergedCount = outcome.mergedCount,
            skipped = outcome.skipped,
            cart = buildView(memberId),
        )
    }

    // ==================== CartApi 同步能力（非协程上下文） ====================

    fun getLinesBlocking(memberId: Long, cartItemIds: List<Long>?): List<CartLine> = dbTxBlocking {
        if (cartItemIds == null) {
            repository.listSelected(memberId).map { record ->
                CartLine(
                    itemId = record.id,
                    skuId = record.skuId,
                    quantity = record.quantity,
                    selected = record.selected,
                )
            }
        } else {
            val orderedIds = cartItemIds.distinct()
            if (orderedIds.isEmpty()) {
                emptyList<CartLine>()
            } else {
                val byId = repository.listByIds(memberId, orderedIds).associateBy { it.id }
                orderedIds.mapNotNull { itemId ->
                    byId[itemId]?.let { record ->
                        CartLine(
                            itemId = record.id,
                            skuId = record.skuId,
                            quantity = record.quantity,
                            selected = record.selected,
                        )
                    }
                }
            }
        }
    }

    fun removeLinesBlocking(memberId: Long, cartItemIds: List<Long>): Int {
        val distinctIds = cartItemIds.filter { it > 0 }.distinct()
        if (distinctIds.isEmpty()) return 0
        return dbTxBlocking { repository.deleteOwnedByIds(memberId, distinctIds) }
    }

    fun countRowsBlocking(memberId: Long): Int = dbTxBlocking {
        repository.countByUser(memberId)
    }

    fun addItemIdBlocking(memberId: Long, skuId: Long, quantity: Int): Long {
        validateAddRequest(skuId, quantity)
        val snapshot = loadSnapshotBlocking(skuId)
            ?: bizError(ErrorCodes.SKU_NOT_FOUND, "商品规格不存在")
        validatePurchasable(snapshot)
        val settings = readSettingsBlocking()
        return runAddItemBlockingWithRetry(memberId, skuId, quantity, snapshot, settings.maxCartItems)
    }

    // ==================== 加购核心逻辑 ====================

    private suspend fun addItemInternal(memberId: Long, skuId: Long, quantity: Int): Long {
        validateAddRequest(skuId, quantity)
        val snapshot = loadSnapshots(listOf(skuId))[skuId]
            ?: bizError(ErrorCodes.SKU_NOT_FOUND, "商品规格不存在")
        validatePurchasable(snapshot)
        val settings = readSettings()
        return runAddItemTxWithRetry(memberId, skuId, quantity, snapshot, settings.maxCartItems)
    }

    private fun validateAddRequest(skuId: Long, quantity: Int) {
        if (skuId <= 0) paramError("skuId 不合法", "skuId")
        Validators.requireRange(quantity, 1, 99, "quantity")
    }

    private fun validatePurchasable(snapshot: SkuSnapshot) {
        if (!snapshot.onSale) bizError(ErrorCodes.PRODUCT_OFF_SHELF, "商品已下架")
        if (snapshot.stockAvailable <= 0) bizError(ErrorCodes.STOCK_NOT_ENOUGH, "商品已售罄")
    }

    private suspend fun runAddItemTxWithRetry(
        memberId: Long,
        skuId: Long,
        quantity: Int,
        snapshot: SkuSnapshot,
        maxCartItems: Int,
    ): Long {
        var attempt = 0
        var lastError: ExposedSQLException? = null
        while (attempt <= 2) {
            try {
                return dbTx { addItemInTx(memberId, skuId, quantity, snapshot, maxCartItems) }
            } catch (e: ExposedSQLException) {
                if (!isDuplicateKeyError(e)) throw e
                lastError = e
                attempt += 1
            }
        }
        throw (lastError ?: BizException(ErrorCodes.SYSTEM_ERROR, "购物车添加失败"))
    }

    private fun runAddItemBlockingWithRetry(
        memberId: Long,
        skuId: Long,
        quantity: Int,
        snapshot: SkuSnapshot,
        maxCartItems: Int,
    ): Long {
        var attempt = 0
        var lastError: ExposedSQLException? = null
        while (attempt <= 2) {
            try {
                return dbTxBlocking { addItemInTx(memberId, skuId, quantity, snapshot, maxCartItems) }
            } catch (e: ExposedSQLException) {
                if (!isDuplicateKeyError(e)) throw e
                lastError = e
                attempt += 1
            }
        }
        throw (lastError ?: BizException(ErrorCodes.SYSTEM_ERROR, "购物车添加失败"))
    }

    private fun addItemInTx(
        memberId: Long,
        skuId: Long,
        quantity: Int,
        snapshot: SkuSnapshot,
        maxCartItems: Int,
    ): Long {
        val existing = repository.findBySkuForUpdate(memberId, skuId)
        val existingQty = existing?.quantity ?: 0
        val maxQty = computeMaxQuantity(snapshot)
        val targetQty = existingQty.toLong() + quantity.toLong()
        if (targetQty > maxQty.toLong()) {
            val addable = (maxQty.toLong() - existingQty.toLong()).coerceAtLeast(0L)
            if (isStockLimiting(snapshot)) {
                bizError(ErrorCodes.STOCK_NOT_ENOUGH, "库存不足，最多可加 $addable 件")
            } else {
                bizError(ErrorCodes.PURCHASE_LIMIT_EXCEEDED, "超过限购数量，最多可加 $addable 件")
            }
        }
        if (existing != null) {
            repository.updateOwned(
                memberId = memberId,
                itemId = existing.id,
                newQuantity = targetQty.toInt(),
                isSelected = true,
            )
            return existing.id
        }
        if (repository.countByUser(memberId) >= maxCartItems) {
            bizError(ErrorCodes.CONFLICT, "购物车已满")
        }
        return repository.insertItem(
            memberId = memberId,
            itemSkuId = skuId,
            itemProductId = snapshot.productId,
            qty = quantity,
            isSelected = true,
        )
    }

    private suspend fun validateUpdateQuantity(row: CartItemRecord, quantity: Int) {
        if (quantity < 1 || quantity > 99) {
            bizError(ErrorCodes.CART_ITEM_INVALID, "商品数量需在 1-99 之间")
        }
        val snapshot = loadSnapshots(listOf(row.skuId))[row.skuId]
            ?: bizError(ErrorCodes.CART_ITEM_INVALID, "商品已失效")
        if (!snapshot.onSale) bizError(ErrorCodes.CART_ITEM_INVALID, "商品已下架")
        val stock = snapshot.stockAvailable.coerceAtLeast(0)
        if (stock <= 0) bizError(ErrorCodes.STOCK_NOT_ENOUGH, "商品已售罄")
        val maxQty = computeMaxQuantity(snapshot)
        if (quantity > maxQty) {
            if (isStockLimiting(snapshot)) {
                bizError(ErrorCodes.STOCK_NOT_ENOUGH, "库存不足，仅剩 $stock 件")
            } else {
                bizError(ErrorCodes.CART_ITEM_INVALID, "超过限购数量，最多可购买 $maxQty 件")
            }
        }
    }

    // ==================== 游客购物车合并 ====================

    private data class MergeOutcome(
        val mergedCount: Int,
        val skipped: List<MergeSkippedDto>,
    )

    private suspend fun runMergeTxWithRetry(
        memberId: Long,
        items: List<MergeCartItem>,
        snapshots: Map<Long, SkuSnapshot>,
        maxCartItems: Int,
    ): MergeOutcome {
        var attempt = 0
        var lastError: ExposedSQLException? = null
        while (attempt <= 2) {
            try {
                return dbTx { mergeInTx(memberId, items, snapshots, maxCartItems) }
            } catch (e: ExposedSQLException) {
                if (!isDuplicateKeyError(e)) throw e
                lastError = e
                attempt += 1
            }
        }
        throw (lastError ?: BizException(ErrorCodes.SYSTEM_ERROR, "购物车合并失败"))
    }

    private fun mergeInTx(
        memberId: Long,
        items: List<MergeCartItem>,
        snapshots: Map<Long, SkuSnapshot>,
        maxCartItems: Int,
    ): MergeOutcome {
        val existingBySku = repository.listByUser(memberId)
            .associateByTo(LinkedHashMap<Long, CartItemRecord>()) { it.skuId }
        var rowCount = existingBySku.size
        var mergedCount = 0
        val skipped = ArrayList<MergeSkippedDto>()

        fun skip(skuId: Long, reason: String) {
            skipped.add(MergeSkippedDto(skuId = skuId, reason = reason))
        }

        for (item in items) {
            val skuId = item.skuId
            val qty = item.quantity
            if (skuId <= 0) {
                skip(skuId, "商品已失效")
                continue
            }
            if (qty < 1) {
                skip(skuId, "数量不合法")
                continue
            }
            val snapshot = snapshots[skuId]
            if (snapshot == null) {
                skip(skuId, "商品已失效")
                continue
            }
            if (!snapshot.onSale) {
                skip(skuId, "商品已下架")
                continue
            }
            val stock = snapshot.stockAvailable.coerceAtLeast(0)
            if (stock <= 0) {
                skip(skuId, "已售罄")
                continue
            }
            val maxQty = computeMaxQuantity(snapshot)
            val existing = existingBySku[skuId]
            if (existing != null) {
                if (existing.quantity >= maxQty) {
                    skip(skuId, "已达上限，最多可购买 $maxQty 件")
                    continue
                }
                val target = (existing.quantity.toLong() + qty.toLong())
                    .coerceAtMost(maxQty.toLong())
                    .toInt()
                val affected = repository.updateQuantityOwned(memberId, existing.id, target)
                if (affected == 0) {
                    skip(skuId, "商品已失效")
                    continue
                }
                existingBySku[skuId] = existing.copy(quantity = target)
                mergedCount += 1
                continue
            }
            if (rowCount >= maxCartItems) {
                skip(skuId, "购物车已满")
                continue
            }
            if (qty > maxQty) {
                if (isStockLimiting(snapshot)) {
                    skip(skuId, "库存不足，仅剩 $stock 件")
                } else {
                    skip(skuId, "超过限购数量，最多可购买 $maxQty 件")
                }
                continue
            }
            val newId = repository.insertItem(
                memberId = memberId,
                itemSkuId = skuId,
                itemProductId = snapshot.productId,
                qty = qty,
                isSelected = true,
            )
            existingBySku[skuId] = CartItemRecord(
                id = newId,
                userId = memberId,
                skuId = skuId,
                productId = snapshot.productId,
                quantity = qty,
                selected = true,
            )
            rowCount += 1
            mergedCount += 1
        }
        return MergeOutcome(mergedCount = mergedCount, skipped = skipped)
    }

    // ==================== CartView 组装 ====================

    private data class AssembledItem(
        val dto: CartItemDto,
        val subtotal: BigDecimal,
    )

    private suspend fun buildView(memberId: Long): CartView {
        val rows = dbQuery { repository.listByUser(memberId) }
        val snapshots = loadSnapshots(rows.map { it.skuId })
        val settings = readSettings()
        return assembleView(rows, snapshots, settings)
    }

    private fun assembleView(
        rows: List<CartItemRecord>,
        snapshots: Map<Long, SkuSnapshot>,
        settings: CartSettings,
    ): CartView {
        val assembled = rows.map { row -> assembleItem(row, snapshots[row.skuId]) }
        val items = assembled.map { it.dto }
        val validItems = items.filter { it.valid }
        val selectedValid = assembled.filter { it.dto.valid && it.dto.selected }
        val selectedAmount = Money.sum(selectedValid.map { it.subtotal })
        val threshold = settings.freeShippingThreshold
        val gapRaw = threshold.subtract(selectedAmount)
        val gap = if (gapRaw.signum() > 0) Money.of(gapRaw) else Money.ZERO
        val summary = CartSummaryDto(
            totalQuantity = items.sumOf { it.quantity },
            selectedCount = selectedValid.size,
            selectedGoodsAmount = Money.format(selectedAmount),
            freeShippingThreshold = Money.format(threshold),
            gapToFreeShipping = Money.format(gap),
            allSelected = validItems.isNotEmpty() && validItems.all { it.selected },
            validCount = validItems.size,
            invalidCount = items.size - validItems.size,
        )
        return CartView(items = items, summary = summary)
    }

    private fun assembleItem(row: CartItemRecord, snapshot: SkuSnapshot?): AssembledItem {
        if (snapshot == null) {
            return AssembledItem(
                dto = CartItemDto(
                    id = row.id,
                    skuId = row.skuId,
                    productId = row.productId,
                    quantity = row.quantity,
                    selected = row.selected,
                    valid = false,
                    invalidReason = "商品已失效",
                ),
                subtotal = Money.ZERO,
            )
        }
        val stock = snapshot.stockAvailable.coerceAtLeast(0)
        val maxQty = computeMaxQuantity(snapshot)
        val (valid, invalidReason) = evaluateValidity(row.quantity, snapshot)
        val effective = snapshot.effectiveUnitPrice
        val subtotal = Money.multiply(effective, row.quantity)
        val dto = CartItemDto(
            id = row.id,
            skuId = row.skuId,
            productId = snapshot.productId,
            productName = snapshot.productName,
            subtitle = snapshot.subtitle,
            skuName = snapshot.skuName,
            specValues = snapshot.specValues,
            imageUrl = snapshot.imageUrl,
            price = Money.format(effective),
            originalPrice = Money.format(snapshot.price),
            marketPrice = Money.format(snapshot.marketPrice),
            memberPrice = Money.format(snapshot.memberPrice),
            activityPrice = snapshot.activityOffer?.let { Money.format(it.activityPrice) },
            effectivePrice = Money.format(effective),
            quantity = row.quantity,
            selected = row.selected,
            subtotal = Money.format(subtotal),
            stockAvailable = stock,
            maxQuantity = maxQty,
            valid = valid,
            invalidReason = invalidReason,
        )
        return AssembledItem(dto = dto, subtotal = subtotal)
    }

    private fun evaluateValidity(quantity: Int, snapshot: SkuSnapshot?): Pair<Boolean, String> {
        if (snapshot == null) return false to "商品已失效"
        if (!snapshot.onSale) return false to "商品已下架"
        val stock = snapshot.stockAvailable.coerceAtLeast(0)
        if (stock <= 0) return false to "已售罄"
        if (quantity > stock) return false to "库存不足，仅剩 $stock 件"
        return true to ""
    }

    private fun computeMaxQuantity(snapshot: SkuSnapshot): Int {
        val stock = snapshot.stockAvailable.coerceAtLeast(0)
        val limitCap = purchaseLimitCap(snapshot)
        return minOf(stock, limitCap, 99).coerceAtLeast(0)
    }

    private fun purchaseLimitCap(snapshot: SkuSnapshot): Int {
        val rawLimit = if (snapshot.perUserLimit > 0) snapshot.perUserLimit else 99
        return minOf(rawLimit, 99).coerceAtLeast(0)
    }

    private fun isStockLimiting(snapshot: SkuSnapshot): Boolean {
        val stock = snapshot.stockAvailable.coerceAtLeast(0)
        return stock <= purchaseLimitCap(snapshot)
    }

    // ==================== 外部依赖读取与工具 ====================

    private suspend fun loadSnapshots(skuIds: Collection<Long>): Map<Long, SkuSnapshot> {
        val ids = skuIds.filter { it > 0 }.distinct()
        if (ids.isEmpty()) return emptyMap()
        return withContext(Dispatchers.IO) { productQuery.getSkuSnapshots(ids) }
    }

    private fun loadSnapshotBlocking(skuId: Long): SkuSnapshot? =
        productQuery.getSkuSnapshots(listOf(skuId))[skuId]

    private suspend fun readSettings(): CartSettings =
        withContext(Dispatchers.IO) { readSettingsBlocking() }

    private fun readSettingsBlocking(): CartSettings {
        val maxItems = runCatching {
            settingProvider.getInt(KEY_MAX_CART_ITEMS, DEFAULT_MAX_CART_ITEMS)
        }.getOrDefault(DEFAULT_MAX_CART_ITEMS).coerceAtLeast(0)
        val thresholdRaw = runCatching {
            settingProvider.getBigDecimal(KEY_FREE_SHIPPING_THRESHOLD, DEFAULT_FREE_SHIPPING_THRESHOLD)
        }.getOrDefault(DEFAULT_FREE_SHIPPING_THRESHOLD)
        val threshold = if (thresholdRaw.signum() < 0) Money.ZERO else Money.of(thresholdRaw)
        return CartSettings(
            maxCartItems = maxItems,
            freeShippingThreshold = threshold,
        )
    }

    private fun isDuplicateKeyError(e: Throwable): Boolean {
        var current: Throwable? = e
        var depth = 0
        val parts = ArrayList<String>()
        while (current != null && depth < 8) {
            current.message?.let { parts.add(it) }
            current = current.cause
            depth += 1
        }
        val text = parts.joinToString(" ")
        return text.contains("uk_cart_user_sku", ignoreCase = true) ||
            text.contains("duplicate", ignoreCase = true) ||
            text.contains("unique", ignoreCase = true) ||
            text.contains("deadlock", ignoreCase = true)
    }

    companion object {
        private const val KEY_MAX_CART_ITEMS = "max_cart_items"
        private const val KEY_FREE_SHIPPING_THRESHOLD = "freight_free_threshold"
        private const val DEFAULT_MAX_CART_ITEMS = 50
        private val DEFAULT_FREE_SHIPPING_THRESHOLD: BigDecimal = BigDecimal("99")
    }
}
