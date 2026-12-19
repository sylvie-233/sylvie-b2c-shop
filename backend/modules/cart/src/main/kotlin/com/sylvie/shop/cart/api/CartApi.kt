package com.sylvie.shop.cart.api

data class CartLine(
    val itemId: Long,
    val skuId: Long,
    val quantity: Int,
    val selected: Boolean,
)

/** 购物车对外端口（order 结算时读取并清理已下单条目）。 */
interface CartApi {
    /** 传入 itemIds 时只返回属于该用户且匹配的行；传 null 返回所有已勾选行。 */
    fun getLines(userId: Long, cartItemIds: List<Long>? = null): List<CartLine>
    fun removeLines(userId: Long, cartItemIds: List<Long>): Int
    fun count(userId: Long): Int
}
