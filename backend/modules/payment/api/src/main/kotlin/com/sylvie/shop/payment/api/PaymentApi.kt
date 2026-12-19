package com.sylvie.shop.payment.api

import kotlinx.serialization.Serializable
import java.math.BigDecimal
import java.time.LocalDateTime

data class PaymentSnapshot(
    val id: Long,
    val paymentNo: String,
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val channel: Int,               // 1微信 2支付宝
    val tradeType: Int,             // 0 H5/Web 1 JSAPI 2 NATIVE 3 APP
    val amount: BigDecimal,
    val status: Int,                // 0待支付 1支付成功 2已关闭 3已退款 4部分退款
    val refundedAmount: BigDecimal,
    val transactionNo: String,
    val payUrl: String,
    val provider: String,           // mock / wechat / alipay
    val paidAt: LocalDateTime?,
    val expireAt: LocalDateTime?,
    val createdAt: LocalDateTime,
)

data class CreatePaymentCommand(
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val amount: BigDecimal,
    val subject: String,
    val channel: Int,
    val tradeType: Int,
    val clientIp: String,
    val expireAt: LocalDateTime,
    val notifyUrl: String = "",
    val returnUrl: String = "",
)

data class RefundCommand(
    val orderId: Long,
    val orderNo: String,
    val paymentNo: String,
    val afterSaleNo: String = "",
    val amount: BigDecimal,
    val reason: String,
    val operatorType: Int,          // 0用户 1管理员 2系统
    val operatorId: Long = 0,
)

data class RefundSnapshot(
    val id: Long,
    val refundNo: String,
    val paymentNo: String,
    val orderId: Long,
    val orderNo: String,
    val afterSaleNo: String,
    val userId: Long,
    val channel: Int,
    val amount: BigDecimal,
    val reason: String,
    val status: Int,                // 0待处理 1处理中 2成功 3失败 4已关闭
    val channelRefundNo: String,
    val errorMsg: String,
    val retryCount: Int,
    val finishedAt: LocalDateTime?,
    val createdAt: LocalDateTime,
)

data class RefundResult(
    val success: Boolean,
    val refund: RefundSnapshot,
    val message: String = "",
)

// ===== 事件载荷（跨模块经 Outbox 传递） =====

@Serializable
data class PaymentSucceededEvent(
    val paymentNo: String,
    val orderNo: String,
    val userId: Long,
    val amount: String,
    val channel: Int,
    val transactionNo: String,
    val paidAt: String,
)

@Serializable
data class RefundSucceededEvent(
    val refundNo: String,
    val paymentNo: String,
    val orderNo: String,
    val afterSaleNo: String,
    val userId: Long,
    val amount: String,
    val finishedAt: String,
)

@Serializable
data class RefundFailedEvent(
    val refundNo: String,
    val paymentNo: String,
    val orderNo: String,
    val afterSaleNo: String,
    val userId: Long,
    val amount: String,
    val reason: String,
)

data class InvoiceApplyCommand(
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val type: Int,                  // 1个人 2企业
    val title: String,
    val taxNo: String = "",
    val email: String = "",
    val amount: BigDecimal,
    val content: String = "商品明细",
)

data class InvoiceSnapshot(
    val id: Long,
    val invoiceNo: String,
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val type: Int,
    val title: String,
    val taxNo: String,
    val email: String,
    val amount: BigDecimal,
    val content: String,
    val status: Int,                // 0待开 1已开 2已红冲
    val invoicedAt: LocalDateTime?,
    val redFlushedAt: LocalDateTime?,
    val remark: String,
    val createdAt: LocalDateTime,
)

/**
 * 支付模块对外端口（payment 不反向依赖 order：订单信息以快照命令传入，结果经事件回写）。
 */
interface PaymentApi {
    fun createPayment(cmd: CreatePaymentCommand): PaymentSnapshot
    fun getPayment(paymentNo: String): PaymentSnapshot?
    fun getPaymentByOrder(orderNo: String): PaymentSnapshot?
    fun queryPayment(paymentNo: String): PaymentSnapshot
    fun mockPay(paymentNo: String): PaymentSnapshot
    fun createRefund(cmd: RefundCommand): RefundResult
    fun retryRefund(refundNo: String): RefundResult
    fun applyInvoice(cmd: InvoiceApplyCommand): InvoiceSnapshot
    fun getInvoiceByOrder(orderNo: String): InvoiceSnapshot?

    /** 关闭该订单所有待支付支付单（订单改价后调用，让用户用新金额重新发起支付）。 */
    fun cancelPendingPayments(orderNo: String)
}

interface PaymentReportApi {
    fun findPayments(start: LocalDateTime?, end: LocalDateTime?): List<PaymentSnapshot>
    fun findRefunds(start: LocalDateTime?, end: LocalDateTime?): List<RefundSnapshot>
}
