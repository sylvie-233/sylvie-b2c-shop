package com.sylvie.shop.client.cart.domain

import com.sylvie.shop.client.contract.model.CartItemDto
import com.sylvie.shop.client.contract.model.CartView
import com.sylvie.shop.client.core.model.AppInfo
import com.sylvie.shop.client.core.money.Money
import kotlinx.serialization.Serializable

@Serializable
data class GuestCartItem(
    val skuId: Long,
    val productId: Long,
    val productName: String,
    val skuName: String = "",
    val specValues: Map<String, String> = emptyMap(),
    val imageUrl: String = "",
    val price: String,
    val originalPrice: String = "",
    val quantity: Int,
    val selected: Boolean = true,
    val addedAt: Long = 0L,
)

private const val GUEST_MAX_SKU_QUANTITY = 99

data class CartLineUi(
    val key: String,
    val serverId: Long?,
    val skuId: Long,
    val productId: Long,
    val productName: String,
    val subtitle: String,
    val skuName: String,
    val specText: String,
    val specValues: Map<String, String>,
    val imageUrl: String,
    val price: String,
    val originalPrice: String,
    val effectivePrice: String,
    val quantity: Int,
    val selected: Boolean,
    val subtotal: String,
    val stockAvailable: Int,
    val maxQuantity: Int,
    val valid: Boolean,
    val invalidReason: String,
) {
    val isGuest: Boolean get() = serverId == null
    val canDecrease: Boolean get() = valid && quantity > 1
    val canIncrease: Boolean get() = valid && quantity < maxQuantity.coerceAtLeast(1)
    val showOriginalPrice: Boolean
        get() = Money.parseCents(originalPrice) > Money.parseCents(effectivePrice)
}

data class CartScreenData(
    val lines: List<CartLineUi>,
    val validLines: List<CartLineUi>,
    val invalidLines: List<CartLineUi>,
    val allSelected: Boolean,
    val selectedLines: List<CartLineUi>,
    val totalQuantity: Int,
    val selectedCount: Int,
    val selectedQuantity: Int,
    val selectedGoodsAmount: String,
    val freeShippingThreshold: String,
    val gapToFreeShipping: String,
    val validCount: Int,
    val invalidCount: Int,
    val isGuest: Boolean,
) {
    val isEmpty: Boolean get() = lines.isEmpty()

    /** 包邮进度 0..100。 */
    val freeShippingProgress: Int
        get() {
            val threshold = Money.parseCents(freeShippingThreshold)
            if (threshold <= 0L) return 100
            val gap = Money.parseCents(gapToFreeShipping)
            val reached = (threshold - gap).coerceIn(0L, threshold)
            return ((reached * 100) / threshold).toInt().coerceIn(0, 100)
        }
}

object CartMapper {
    fun specText(values: Map<String, String>): String = values.values.filter { it.isNotBlank() }.joinToString(" / ")

    fun fromServer(view: CartView): CartScreenData {
        val lines = view.items.map { it.toUi() }
        val valid = lines.filter { it.valid }
        val invalid = lines.filterNot { it.valid }
        val selected = valid.filter { it.selected }
        return CartScreenData(
            lines = lines,
            validLines = valid,
            invalidLines = invalid,
            allSelected = view.summary.allSelected,
            selectedLines = selected,
            totalQuantity = view.summary.totalQuantity,
            selectedCount = view.summary.selectedCount,
            selectedQuantity = selected.sumOf { it.quantity },
            selectedGoodsAmount = view.summary.selectedGoodsAmount,
            freeShippingThreshold = view.summary.freeShippingThreshold.ifBlank { AppInfo.DEFAULT_FREE_SHIPPING_THRESHOLD },
            gapToFreeShipping = view.summary.gapToFreeShipping,
            validCount = view.summary.validCount,
            invalidCount = view.summary.invalidCount,
            isGuest = false,
        )
    }

    fun fromGuest(items: List<GuestCartItem>): CartScreenData {
        val lines = items.map { it.toUi() }
        val valid = lines.filter { it.valid }
        val invalid = lines.filterNot { it.valid }
        val selected = valid.filter { it.selected }
        val goodsCents = selected.sumOf { Money.parseCents(it.price) * it.quantity }
        val thresholdCents = Money.parseCents(AppInfo.DEFAULT_FREE_SHIPPING_THRESHOLD)
        val gapCents = (thresholdCents - goodsCents).coerceAtLeast(0L)
        return CartScreenData(
            lines = lines,
            validLines = valid,
            invalidLines = invalid,
            allSelected = valid.isNotEmpty() && valid.all { it.selected },
            selectedLines = selected,
            totalQuantity = items.sumOf { it.quantity },
            selectedCount = selected.size,
            selectedQuantity = selected.sumOf { it.quantity },
            selectedGoodsAmount = Money.plain(goodsCents),
            freeShippingThreshold = Money.plain(thresholdCents),
            gapToFreeShipping = Money.plain(gapCents),
            validCount = valid.size,
            invalidCount = invalid.size,
            isGuest = true,
        )
    }

    private fun CartItemDto.toUi(): CartLineUi {
        val original = originalPrice.ifBlank { price }
        return CartLineUi(
            key = "s:$id",
            serverId = id,
            skuId = skuId,
            productId = productId,
            productName = productName,
            subtitle = subtitle,
            skuName = skuName,
            specText = specText(specValues),
            specValues = specValues,
            imageUrl = imageUrl,
            price = price,
            originalPrice = original,
            effectivePrice = effectivePrice,
            quantity = quantity,
            selected = selected,
            subtotal = subtotal,
            stockAvailable = stockAvailable,
            maxQuantity = maxQuantity.coerceAtLeast(1),
            valid = valid,
            invalidReason = invalidReason.ifBlank { "商品已失效" },
        )
    }

    private fun GuestCartItem.toUi(): CartLineUi {
        val original = originalPrice.ifBlank { price }
        val subtotalCents = Money.parseCents(price) * quantity
        return CartLineUi(
            key = "g:$skuId",
            serverId = null,
            skuId = skuId,
            productId = productId,
            productName = productName,
            subtitle = "",
            skuName = skuName,
            specText = specText(specValues),
            specValues = specValues,
            imageUrl = imageUrl,
            price = price,
            originalPrice = original,
            effectivePrice = price,
            quantity = quantity,
            selected = selected,
            subtotal = Money.plain(subtotalCents),
            stockAvailable = GUEST_MAX_SKU_QUANTITY,
            maxQuantity = GUEST_MAX_SKU_QUANTITY,
            valid = true,
            invalidReason = "",
        )
    }
}
