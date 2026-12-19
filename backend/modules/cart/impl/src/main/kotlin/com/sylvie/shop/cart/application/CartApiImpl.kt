package com.sylvie.shop.cart.application

import com.sylvie.shop.cart.api.AddCartResult
import com.sylvie.shop.cart.api.CartApi
import com.sylvie.shop.cart.api.CartLine
import com.sylvie.shop.platform.common.BizException

// CartApi 端口实现：复用购物车业务规则，供订单结算读取与清理条目。
class CartApiImpl(private val cartService: CartService) : CartApi {

    override fun getLines(userId: Long, cartItemIds: List<Long>?): List<CartLine> =
        cartService.getLinesBlocking(userId, cartItemIds)

    override fun removeLines(userId: Long, cartItemIds: List<Long>): Int =
        cartService.removeLinesBlocking(userId, cartItemIds)

    override fun count(userId: Long): Int =
        cartService.countRowsBlocking(userId)

    override fun addItem(userId: Long, skuId: Long, quantity: Int): AddCartResult =
        try {
            val itemId = cartService.addItemIdBlocking(userId, skuId, quantity)
            AddCartResult(success = true, itemId = itemId, reason = "")
        } catch (e: BizException) {
            AddCartResult(success = false, itemId = 0, reason = e.message)
        }
}
