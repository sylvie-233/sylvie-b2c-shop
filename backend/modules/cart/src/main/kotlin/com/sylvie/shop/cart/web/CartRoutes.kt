package com.sylvie.shop.cart.web

import com.sylvie.shop.cart.application.AddCartItemRequest
import com.sylvie.shop.cart.application.CartService
import com.sylvie.shop.cart.application.ClearCartRequest
import com.sylvie.shop.cart.application.MergeCartRequest
import com.sylvie.shop.cart.application.RemoveCartItemsRequest
import com.sylvie.shop.cart.application.SelectAllRequest
import com.sylvie.shop.cart.application.UpdateCartItemRequest
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.bodyOrNull
import com.sylvie.shop.platform.web.portalDelete
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.platform.web.portalPut
import io.ktor.server.routing.Route

// 前台购物车接口：/api/portal/cart，全部需要会员登录态。
class PortalCartApiModule(private val cartService: CartService) : ApiModule {

    override val basePath: String = "/api/portal/cart"

    override fun Route.register() {
        portalGet("", auth = true) {
            cartService.getCartView(portalPrincipal().userId)
        }
        portalGet("/count", auth = true) {
            cartService.count(portalPrincipal().userId)
        }
        portalPost("/items", auth = true) {
            val req = body<AddCartItemRequest>()
            cartService.addItem(portalPrincipal().userId, req.skuId, req.quantity)
        }
        portalPut("/items/{id}", auth = true) {
            val itemId = longParam("id")
            val req = body<UpdateCartItemRequest>()
            cartService.updateItem(portalPrincipal().userId, itemId, req.quantity, req.selected)
        }
        portalPost("/select-all", auth = true) {
            val req = body<SelectAllRequest>()
            cartService.selectAll(portalPrincipal().userId, req.selected)
        }
        portalDelete("/items/{id}", auth = true) {
            cartService.deleteItem(portalPrincipal().userId, longParam("id"))
        }
        portalPost("/remove", auth = true) {
            val req = body<RemoveCartItemsRequest>()
            cartService.removeItems(portalPrincipal().userId, req.ids)
        }
        portalPost("/clear", auth = true) {
            val req = bodyOrNull<ClearCartRequest>() ?: ClearCartRequest()
            cartService.clearCart(portalPrincipal().userId, req.onlyInvalid)
        }
        portalPost("/merge", auth = true) {
            val req = body<MergeCartRequest>()
            cartService.mergeCart(portalPrincipal().userId, req.items)
        }
    }
}
