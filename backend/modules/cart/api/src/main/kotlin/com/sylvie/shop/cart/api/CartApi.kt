package com.sylvie.shop.cart.api

data class CartLine(
    val itemId: Long,
    val skuId: Long,
    val quantity: Int,
    val selected: Boolean,
)

/** 购物车对外端口（order 结算时读取并清理已下单条目）。 */
data class AddCartResult(
    val success: Boolean,
    val itemId: Long = 0,
    val reason: String = "",
)

interface CartApi {
    /** 传入 itemIds 时只返回属于该用户且匹配的行；传 null 返回所有已勾选行。 */
    fun getLines(userId: Long, cartItemIds: List<Long>? = null): List<CartLine>
    fun removeLines(userId: Long, cartItemIds: List<Long>): Int
    fun count(userId: Long): Int

    /** 加入购物车（同 SKU 累加，按库存/限购/99 截断上限）；成功返回 itemId。 */
    fun addItem(userId: Long, skuId: Long, quantity: Int): AddCartResult
}
