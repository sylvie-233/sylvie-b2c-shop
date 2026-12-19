package com.sylvie.shop.cart.application

import kotlinx.serialization.Serializable
import java.math.BigDecimal

@Serializable
data class CartItemDto(
    val id: Long = 0,
    val skuId: Long = 0,
    val productId: Long = 0,
    val productName: String = "",
    val subtitle: String = "",
    val skuName: String = "",
    val specValues: Map<String, String> = emptyMap(),
    val imageUrl: String = "",
    val price: String = "0.00",
    val originalPrice: String = "0.00",
    val marketPrice: String = "0.00",
    val memberPrice: String = "0.00",
    val activityPrice: String? = null,
    val effectivePrice: String = "0.00",
    val quantity: Int = 0,
    val selected: Boolean = false,
    val subtotal: String = "0.00",
    val stockAvailable: Int = 0,
    val maxQuantity: Int = 0,
    val valid: Boolean = false,
    val invalidReason: String = "",
)

@Serializable
data class CartSummaryDto(
    val totalQuantity: Int = 0,
    val selectedCount: Int = 0,
    val selectedGoodsAmount: String = "0.00",
    val freeShippingThreshold: String = "0.00",
    val gapToFreeShipping: String = "0.00",
    val allSelected: Boolean = false,
    val validCount: Int = 0,
    val invalidCount: Int = 0,
)

@Serializable
data class CartView(
    val items: List<CartItemDto> = emptyList(),
    val summary: CartSummaryDto = CartSummaryDto(),
)

@Serializable
data class CartCountDto(
    val count: Int = 0,
    val itemCount: Int = 0,
)

@Serializable
data class AddCartItemRequest(
    val skuId: Long = 0,
    val quantity: Int = 0,
)

@Serializable
data class UpdateCartItemRequest(
    val quantity: Int? = null,
    val selected: Boolean? = null,
)

@Serializable
data class SelectAllRequest(
    val selected: Boolean = true,
)

@Serializable
data class RemoveCartItemsRequest(
    val ids: List<Long> = emptyList(),
)

@Serializable
data class ClearCartRequest(
    val onlyInvalid: Boolean = false,
)

@Serializable
data class MergeCartItem(
    val skuId: Long = 0,
    val quantity: Int = 0,
)

@Serializable
data class MergeCartRequest(
    val items: List<MergeCartItem> = emptyList(),
)

@Serializable
data class MergeSkippedDto(
    val skuId: Long = 0,
    val reason: String = "",
)

@Serializable
data class MergeCartResult(
    val mergedCount: Int = 0,
    val skipped: List<MergeSkippedDto> = emptyList(),
    val cart: CartView = CartView(),
)

internal data class CartSettings(
    val maxCartItems: Int = 50,
    val freeShippingThreshold: BigDecimal = BigDecimal("99.00"),
)
