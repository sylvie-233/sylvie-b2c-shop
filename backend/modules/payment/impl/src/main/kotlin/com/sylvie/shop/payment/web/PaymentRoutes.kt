package com.sylvie.shop.payment.web

import com.sylvie.shop.payment.application.BillImportRequest
import com.sylvie.shop.payment.application.CallbackResponse
import com.sylvie.shop.payment.application.DiffHandleRequest
import com.sylvie.shop.payment.application.FinanceAdminService
import com.sylvie.shop.payment.application.InvoiceCreateRequest
import com.sylvie.shop.payment.application.InvoiceRemarkRequest
import com.sylvie.shop.payment.application.PaymentService
import com.sylvie.shop.platform.web.ApiCall
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.bodyOrNull
import com.sylvie.shop.platform.web.publicPost
import io.ktor.server.request.receiveText
import io.ktor.server.routing.Route
import kotlinx.coroutines.CancellationException

/** 支付渠道异步回调：/api/portal/payments/callback/wechat|alipay（公开路由，验签在服务层）。 */
class PaymentCallbackApiModule(
    private val paymentService: PaymentService,
) : ApiModule {
    override val basePath: String = "/api/portal/payments"

    override fun Route.register() {
        publicPost("/callback/wechat") { handlePaymentCallback(paymentService, 1) }
        publicPost("/callback/alipay") { handlePaymentCallback(paymentService, 2) }
    }
}

private suspend fun ApiCall.handlePaymentCallback(paymentService: PaymentService, channel: Int): CallbackResponse {
    val rawBody = call.receiveText()
    val headers: Map<String, String> = call.request.headers.entries().associate { entry ->
        entry.key to entry.value.joinToString(",")
    }
    paymentService.handleCallback(channel, headers, rawBody)
    return CallbackResponse(received = true)
}

/** 管理后台财务对账：/api/admin/finance */
class AdminFinanceApiModule(
    private val financeService: FinanceAdminService,
) : ApiModule {
    override val basePath: String = "/api/admin/finance"

    override fun Route.register() {
        registerPaymentsAndRefunds()
        registerBillsAndDiffs()
        registerInvoices()
    }

    private fun Route.registerPaymentsAndRefunds() {
        adminGet("/payments", "finance:payment") {
            financeService.listPayments(
                channel = queryInt("channel"),
                status = queryInt("status"),
                orderNo = query("orderNo"),
                paymentNo = query("paymentNo"),
                startDate = query("startDate"),
                endDate = query("endDate"),
                query = queryPage(),
            )
        }
        adminGet("/refunds", "finance:refund") {
            financeService.listRefunds(
                channel = queryInt("channel"),
                status = queryInt("status"),
                orderNo = query("orderNo"),
                refundNo = query("refundNo"),
                startDate = query("startDate"),
                endDate = query("endDate"),
                query = queryPage(),
            )
        }
    }

    private fun Route.registerBillsAndDiffs() {
        adminGet("/bills", "finance:bill") {
            financeService.listBills(
                channel = queryInt("channel"),
                status = queryInt("status"),
                query = queryPage(),
            )
        }
        adminPost("/bills/import", "finance:bill_import", "财务对账", "导入对账单") {
            val req = body<BillImportRequest>()
            val result = financeService.importBill(req, adminPrincipal().adminId)
            opObjectId = result.bill.billNo
            opSummary = "导入对账单 ${result.bill.billNo}（${channelText(result.bill.channel)} ${result.bill.billDate}）" +
                "共 ${result.bill.totalCount} 笔，匹配 ${result.bill.matchedCount} 笔，差异 ${result.bill.diffCount} 笔"
            result
        }
        adminGet("/reconciliation/diffs", "finance:bill") {
            financeService.listDiffs(
                billId = queryLong("billId"),
                status = queryInt("status"),
                query = queryPage(),
            )
        }
        adminPost("/reconciliation/diffs/{id}/handle", "finance:bill_import", "财务对账", "处理对账差异") {
            val id = longParam("id")
            val req = body<DiffHandleRequest>()
            val result = financeService.handleDiff(id, req, adminPrincipal().adminId)
            opObjectId = id.toString()
            val statusText = if (req.status == 1) "已处理" else "已忽略"
            opSummary = "对账差异 #$id 标记为$statusText" +
                if (req.remark.isNotBlank()) "：${req.remark.trim().take(200)}" else ""
            result
        }
    }

    private fun Route.registerInvoices() {
        adminGet("/invoices", "finance:invoice") {
            financeService.listInvoices(
                status = queryInt("status"),
                orderNo = query("orderNo"),
                query = queryPage(),
            )
        }
        adminPost("/invoices", "finance:invoice_manage", "财务对账", "新增发票") {
            val created = financeService.createInvoice(body<InvoiceCreateRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增发票 ${created.invoiceNo}（${created.title}，金额 ${created.amount}）"
            created
        }
        adminPut("/invoices/{id}/issue", "finance:invoice_manage", "财务对账", "开具发票") {
            val id = longParam("id")
            val updated = financeService.issueInvoice(id, optionalInvoiceRemarkBody())
            opObjectId = id.toString()
            opSummary = "开具发票 ${updated.invoiceNo}"
            updated
        }
        adminPut("/invoices/{id}/red-flush", "finance:invoice_manage", "财务对账", "发票红冲") {
            val id = longParam("id")
            val updated = financeService.redFlushInvoice(id, optionalInvoiceRemarkBody())
            opObjectId = id.toString()
            opSummary = "发票红冲 ${updated.invoiceNo}"
            updated
        }
    }

    private fun channelText(channel: Int): String = when (channel) {
        1 -> "微信"
        2 -> "支付宝"
        else -> "渠道$channel"
    }
}

private suspend fun ApiCall.optionalInvoiceRemarkBody(): InvoiceRemarkRequest =
    try {
        bodyOrNull<InvoiceRemarkRequest>() ?: InvoiceRemarkRequest()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        InvoiceRemarkRequest()
    }
