package com.sylvie.shop.aftersale.web

import com.sylvie.shop.aftersale.application.AdminActor
import com.sylvie.shop.aftersale.application.AdminAfterSaleFilter
import com.sylvie.shop.aftersale.application.AfterSaleService
import com.sylvie.shop.aftersale.application.AppealAfterSaleRequest
import com.sylvie.shop.aftersale.application.ApplyAfterSaleRequest
import com.sylvie.shop.aftersale.application.AuditAfterSaleRequest
import com.sylvie.shop.aftersale.application.CancelAfterSaleRequest
import com.sylvie.shop.aftersale.application.ConfirmReceiptRequest
import com.sylvie.shop.aftersale.application.ExchangeDeliverRequest
import com.sylvie.shop.aftersale.application.RefundAfterSaleRequest
import com.sylvie.shop.aftersale.application.ShipBackAfterSaleRequest
import com.sylvie.shop.platform.web.ApiCall
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.bodyOrNull
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import io.ktor.server.routing.Route

private fun ApiCall.adminActor(): AdminActor {
    val p = adminPrincipal()
    return AdminActor(id = p.adminId, name = p.nickname.ifBlank { p.username }.take(32))
}

// 前台售后路由：/api/portal/after-sales
class PortalAfterSaleApiModule(
    private val service: AfterSaleService,
) : ApiModule {
    override val basePath: String = "/api/portal/after-sales"

    override fun Route.register() {
        portalPost("", auth = true) {
            val principal = portalPrincipal()
            service.apply(principal.userId, body<ApplyAfterSaleRequest>())
        }
        portalGet("", auth = true) {
            val principal = portalPrincipal()
            service.listPortal(principal.userId, queryInt("status"), queryPage())
        }
        portalGet("/{no}", auth = true) {
            val principal = portalPrincipal()
            service.detailPortal(principal.userId, param("no"))
        }
        portalPost("/{no}/cancel", auth = true) {
            val principal = portalPrincipal()
            val req = bodyOrNull<CancelAfterSaleRequest>() ?: CancelAfterSaleRequest()
            service.cancelPortal(principal.userId, param("no"), req)
        }
        portalPost("/{no}/ship-back", auth = true) {
            val principal = portalPrincipal()
            service.shipBackPortal(principal.userId, param("no"), body<ShipBackAfterSaleRequest>())
        }
        portalPost("/{no}/appeal", auth = true) {
            val principal = portalPrincipal()
            service.appealPortal(principal.userId, param("no"), body<AppealAfterSaleRequest>())
        }
    }
}

// 后台售后路由：/api/admin/after-sales
class AdminAfterSaleApiModule(
    private val service: AfterSaleService,
) : ApiModule {
    override val basePath: String = "/api/admin/after-sales"

    override fun Route.register() {
        adminGet("", "aftersale:view") {
            val filter = AdminAfterSaleFilter(
                status = queryInt("status"),
                type = queryInt("type"),
                orderNo = query("orderNo"),
                afterSaleNo = query("afterSaleNo"),
                userId = queryLong("userId"),
                startDate = query("startDate"),
                endDate = query("endDate"),
            )
            service.listAdmin(filter, queryPage())
        }
        adminGet("/stats", "aftersale:view") {
            service.stats(query("startDate"), query("endDate"))
        }
        adminGet("/{no}", "aftersale:view") {
            service.detailAdmin(param("no"))
        }
        adminPost("/{no}/audit", "aftersale:audit", "售后管理", "售后审核") {
            val no = param("no")
            val req = body<AuditAfterSaleRequest>()
            val result = service.auditAdmin(no, req, adminActor())
            opObjectId = no
            opSummary = if (req.approved) {
                "同意售后单 $no" + (req.approvedAmount?.let { "，审核金额 ¥$it" } ?: "")
            } else {
                "拒绝售后单 $no，原因：${req.rejectReason.orEmpty().take(100)}"
            }
            result
        }
        adminPost("/{no}/confirm-receipt", "aftersale:receive", "售后管理", "售后收货确认") {
            val no = param("no")
            val req = body<ConfirmReceiptRequest>()
            val result = service.confirmReceiptAdmin(no, req, adminActor())
            opObjectId = no
            opSummary = if (req.received) {
                "确认售后单 $no 收到退回商品"
            } else {
                "退回售后单 $no 商品（${req.remark.orEmpty().take(100)}）"
            }
            result
        }
        adminPost("/{no}/refund", "aftersale:refund", "售后管理", "执行退款") {
            val no = param("no")
            val req = bodyOrNull<RefundAfterSaleRequest>() ?: RefundAfterSaleRequest()
            val result = service.refundAdmin(no, req, adminActor())
            opObjectId = no
            opSummary = "执行售后单 $no 退款" + (req.amount?.let { "，金额 ¥$it" } ?: "")
            result
        }
        adminPost("/{no}/exchange-deliver", "aftersale:exchange", "售后管理", "换货发货") {
            val no = param("no")
            val req = body<ExchangeDeliverRequest>()
            val result = service.exchangeDeliverAdmin(no, req, adminActor())
            opObjectId = no
            opSummary = "换货发货 $no：${req.companyName} ${req.trackingNo}"
            result
        }
    }
}
