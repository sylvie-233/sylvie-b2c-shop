package com.sylvie.shop.client.cart.data

import com.sylvie.shop.client.cart.api.CartAddInput
import com.sylvie.shop.client.cart.domain.GuestCartItem
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.AppException
import com.sylvie.shop.client.storage.KeyValueStore
import kotlinx.datetime.Clock
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * 游客购物车本地持久化：
 * - 最多 50 条、单 SKU 数量 1..99；
 * - 同 SKU 累加并置为选中，新加入置顶；
 * - 存储原始价格用于展示，登录合并时由服务端重新计价。
 */
class GuestCartStore(
    private val store: KeyValueStore,
    private val json: Json = Json { ignoreUnknownKeys = true; encodeDefaults = false },
) {
    fun load(): List<GuestCartItem> {
        val raw = store.getString(KEY) ?: return emptyList()
        return runCatching { json.decodeFromString<List<GuestCartItem>>(raw) }
            .onFailure {
                AppLog.w(TAG, "游客购物车数据损坏，已重置", it)
                store.remove(KEY)
            }
            .getOrDefault(emptyList())
            .map { it.copy(quantity = it.quantity.coerceIn(1, MAX_SKU_QUANTITY)) }
    }

    fun totalQuantity(items: List<GuestCartItem> = load()): Int = items.sumOf { it.quantity }

    fun count(items: List<GuestCartItem> = load()): Int = items.size

    fun upsert(input: CartAddInput): List<GuestCartItem> {
        val current = load().toMutableList()
        val index = current.indexOfFirst { it.skuId == input.skuId }
        val now = Clock.System.now().toEpochMilliseconds()
        if (index >= 0) {
            val existing = current[index]
            val mergedQuantity = (existing.quantity + input.quantity).coerceIn(1, MAX_SKU_QUANTITY)
            current[index] = existing.copy(
                productId = input.productId,
                productName = input.productName,
                skuName = input.skuName,
                specValues = input.specValues,
                imageUrl = input.imageUrl,
                price = input.price,
                originalPrice = input.originalPrice,
                quantity = mergedQuantity,
                selected = true,
                addedAt = now,
            )
        } else {
            if (current.size >= MAX_ITEMS) {
                throw AppException(AppError.Validation("游客购物车最多保存 $MAX_ITEMS 件商品，请登录后继续购买"))
            }
            current.add(
                0,
                GuestCartItem(
                    skuId = input.skuId,
                    productId = input.productId,
                    productName = input.productName,
                    skuName = input.skuName,
                    specValues = input.specValues,
                    imageUrl = input.imageUrl,
                    price = input.price,
                    originalPrice = input.originalPrice,
                    quantity = input.quantity.coerceIn(1, MAX_SKU_QUANTITY),
                    selected = true,
                    addedAt = now,
                ),
            )
        }
        save(current)
        return current
    }

    fun updateQuantity(skuId: Long, quantity: Int): List<GuestCartItem> {
        val current = load().map {
            if (it.skuId == skuId) it.copy(quantity = quantity.coerceIn(1, MAX_SKU_QUANTITY)) else it
        }
        save(current)
        return current
    }

    fun setSelected(skuId: Long, selected: Boolean): List<GuestCartItem> {
        val current = load().map { if (it.skuId == skuId) it.copy(selected = selected) else it }
        save(current)
        return current
    }

    fun selectAll(selected: Boolean): List<GuestCartItem> {
        val current = load().map { it.copy(selected = selected) }
        save(current)
        return current
    }

    fun remove(skuIds: Collection<Long>): List<GuestCartItem> {
        val current = load().filterNot { it.skuId in skuIds }
        save(current)
        return current
    }

    fun restore(items: List<GuestCartItem>): List<GuestCartItem> {
        var current = load()
        items.forEach { item ->
            val input = CartAddInput(
                skuId = item.skuId,
                productId = item.productId,
                productName = item.productName,
                skuName = item.skuName,
                specValues = item.specValues,
                imageUrl = item.imageUrl,
                price = item.price,
                originalPrice = item.originalPrice,
                quantity = item.quantity,
            )
            current = upsert(input)
        }
        return current
    }

    fun clear(): List<GuestCartItem> {
        store.remove(KEY)
        return emptyList()
    }

    private fun save(items: List<GuestCartItem>) {
        if (items.isEmpty()) store.remove(KEY) else store.putString(KEY, json.encodeToString(items))
    }

    companion object {
        private const val TAG = "GuestCartStore"
        private const val KEY = "guest_cart_v1"
        const val MAX_ITEMS = 50
        const val MAX_SKU_QUANTITY = 99
    }
}
