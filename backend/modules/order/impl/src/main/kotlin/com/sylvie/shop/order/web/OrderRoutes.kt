package com.sylvie.shop.order.web

import com.sylvie.shop.order.application.AdminOrderService
import com.sylvie.shop.order.application.AdminPriceRequest
import com.sylvie.shop.order.application.AdminRemarkRequest
import com.sylvie.shop.order.application.BatchDeliverRequest
import com.sylvie.shop.order.application.CancelOrderRequest
import com.sylvie.shop.order.application.CheckoutService
import com.sylvie.shop.order.application.CloseOrderRequest
import com.sylvie.shop.order.application.CreateOrderRequest
import com.sylvie.shop.order.application.DeliverRequest
import com.sylvie.shop.order.application.InvoiceApplyRequest
import com.sylvie.shop.order.application.OrderPortalService
import com.sylvie.shop.order.application.PreviewRequest
import com.sylvie.shop.order.application.UpdateAddressRequest
import com.sylvie.shop.order.application.UpdateTrackingRequest
import com.sylvie.shop.order.infrastructure.AdminOrderFilter
import com.sylvie.shop.platform.security.AdminPrincipal
import com.sylvie.shop.platform.web.ApiCall
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.bodyOrNull
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import io.ktor.server.routing.Route

/** 前台结算预览：/api/portal/checkout */
class PortalCheckoutApiModule(private val checkoutService: CheckoutService) : ApiModule {
    override val basePath: String = "/api/portal/checkout"

    override fun Route.register() {
        portalPost("/preview", auth = true) {
            val userId = portalPrincipal().userId
            checkoutService.preview(userId, body<PreviewRequest>())
        }
    }
}

/** 前台订单：/api/portal/orders */
class PortalOrderApiModule(private val orderPortalService: OrderPortalService) : ApiModule {
    override val basePath: String = "/api/portal/orders"

    override fun Route.register() {
        portalPost("", auth = true) {
            val userId = portalPrincipal().userId
            val idemKey = header("Idempotency-Key")
            orderPortalService.createOrder(userId, idemKey, body<CreateOrderRequest>(), clientIp())
        }
        portalGet("", auth = true) {
            val userId = portalPrincipal().userId
            orderPortalService.listOrders(userId, queryInt("status"), queryPage())
        }
        portalGet("/counts", auth = true) {
            orderPortalService.counts(portalPrincipal().userId)
        }
        portalGet("/{no}", auth = true) {
            orderPortalService.detail(portalPrincipal().userId, param("no"))
        }
        portalPost("/{no}/cancel", auth = true) {
            val req = runCatching { bodyOrNull<CancelOrderRequest>() }.getOrNull() ?: CancelOrderRequest()
            orderPortalService.cancel(portalPrincipal().userId, param("no"), req)
        }
        portalPost("/{no}/confirm", auth = true) {
            orderPortalService.confirm(portalPrincipal().userId, param("no"))
        }
        portalPost("/{no}/extend-receipt", auth = true) {
            orderPortalService.extendReceipt(portalPrincipal().userId, param("no"))
        }
        portalGet("/{no}/logistics", auth = true) {
            orderPortalService.logistics(portalPrincipal().userId, param("no"))
        }
        portalPost("/{no}/rebuy", auth = true) {
            orderPortalService.rebuy(portalPrincipal().userId, param("no"))
        }
        portalPost("/{no}/invoice", auth = true) {
            orderPortalService.applyInvoice(portalPrincipal().userId, param("no"), body<InvoiceApplyRequest>())
        }
    }
}

/** 后台订单管理：/api/admin/orders */
class AdminOrderApiModule(private val adminOrderService: AdminOrderService) : ApiModule {
    override val basePath: String = "/api/admin/orders"

    override fun Route.register() {
        val moduleName = "订单管理"
        adminGet("", "order:view", moduleName) {
            adminOrderService.list(orderFilter(), queryPage())
        }
        adminGet("/export", "order:export", moduleName) {
            adminOrderService.export(orderFilter())
        }
        adminGet("/abnormal", "order:view", moduleName) {
            adminOrderService.abnormal()
        }
        adminGet("/{no}", "order:view", moduleName) {
            adminOrderService.detail(param("no"))
        }
        adminPost("/batch-deliver", "order:deliver", moduleName, "批量发货") {
            val req = body<BatchDeliverRequest>()
            val result = adminOrderService.batchDeliver(req, adminPrincipal().adminId, adminName())
            opSummary = "批量发货成功 ${result.successCount} 单，失败 ${result.failCount} 单"
            result
        }
        adminPost("/{no}/price", "order:price", moduleName, "订单改价") {
            val orderNo = param("no")
            val req = body<AdminPriceRequest>()
            val result = adminOrderService.updatePrice(orderNo, req, adminPrincipal().adminId, adminName())
            opObjectId = orderNo
            opSummary = "改价 ${result.oldPay} -> ${result.newPay}，原因: ${result.reason}".take(512)
            result.detail
        }
        adminPost("/{no}/remark", "order:remark", moduleName, "修改商家备注") {
            val orderNo = param("no")
            val req = body<AdminRemarkRequest>()
            val detail = adminOrderService.updateRemark(orderNo, req)
            opObjectId = orderNo
            opSummary = "修改商家备注"
            detail
        }
        adminPost("/{no}/deliver", "order:deliver", moduleName, "订单发货") {
            val orderNo = param("no")
            val req = body<DeliverRequest>()
            val detail = adminOrderService.deliver(orderNo, req, adminPrincipal().adminId, adminName())
            opObjectId = orderNo
            opSummary = "订单发货 ${req.expressCompanyName.trim()} ${req.trackingNo.trim()}".take(512)
            detail
        }
        adminPost("/{no}/deliver/update", "order:deliver", moduleName, "修改物流单号") {
            val orderNo = param("no")
            val req = body<UpdateTrackingRequest>()
            val detail = adminOrderService.updateTracking(orderNo, req, adminPrincipal().adminId, adminName())
            opObjectId = orderNo
            opSummary = "修改物流单号 -> ${req.trackingNo.trim()}，原因: ${req.reason.trim()}".take(512)
            detail
        }
        adminPost("/{no}/close", "order:close", moduleName, "关闭订单") {
            val orderNo = param("no")
            val req = body<CloseOrderRequest>()
            val detail = adminOrderService.close(orderNo, req, adminPrincipal().adminId, adminName())
            opObjectId = orderNo
            opSummary = "关闭订单，原因: ${req.reason.trim()}".take(512)
            detail
        }
        adminPost("/{no}/address", "order:address", moduleName, "修改收货地址") {
            val orderNo = param("no")
            val req = body<UpdateAddressRequest>()
            val detail = adminOrderService.updateAddress(orderNo, req, adminPrincipal().adminId, adminName())
            opObjectId = orderNo
            opSummary = "修改收货地址 ${req.province.trim()}${req.city.trim()}${req.district.trim()}，原因: ${req.reason.trim()}".take(512)
            detail
        }
    }
}

private fun ApiCall.orderFilter(): AdminOrderFilter = AdminOrderFilter(
    orderNo = query("orderNo"),
    userId = queryLong("userId"),
    mobile = query("mobile"),
    receiverName = query("receiverName"),
    productName = query("productName"),
    status = queryInt("status"),
    payStatus = queryInt("payStatus"),
    payMethod = queryInt("payMethod"),
    startDate = query("startDate"),
    endDate = query("endDate"),
)

private fun ApiCall.adminName(): String {
    val admin: AdminPrincipal = adminPrincipal()
    return (admin.nickname.trim().ifBlank { admin.username }).take(32)
}
