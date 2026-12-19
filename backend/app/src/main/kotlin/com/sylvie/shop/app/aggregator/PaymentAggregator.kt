package com.sylvie.shop.app.aggregator

import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.payment.api.CreatePaymentCommand
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.PaymentSnapshot
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.mq.OutboxDispatcher
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import io.ktor.server.routing.Route
import kotlinx.serialization.Serializable

@Serializable
data class CreatePaymentRequest(
    val orderNo: String = "",
    val channel: Int = 1,       // 1微信 2支付宝
    val tradeType: Int = 0,     // 0 H5/Web 1 JSAPI 2 NATIVE 3 APP
)

@Serializable
data class PaymentDto(
    val paymentNo: String,
    val orderNo: String,
    val amount: String,
    val channel: Int,
    val tradeType: Int,
    val status: Int,
    val statusText: String,
    val payUrl: String = "",
    val provider: String = "mock",
    val mock: Boolean = true,
    val paidAt: String? = null,
    val expireAt: String? = null,
    val createdAt: String? = null,
)

/**
 * 前台支付聚合路由（app 层编排，遵守 order ↔ payment 单向依赖）：
 * 校验订单归属/状态/金额后调用 PaymentApi 创建支付单；支付成功由 Outbox 事件回写订单模块。
 */
class PortalPaymentApiModule(
    private val orderApi: OrderAftersaleApi,
    private val paymentApi: PaymentApi,
    private val dispatcher: OutboxDispatcher,
) : ApiModule {
    override val basePath: String = "/api/portal/payments"

    override fun Route.register() {
        portalPost("", auth = true) {
            val req = body<CreatePaymentRequest>()
            val principal = portalPrincipal()
            val orderNo = req.orderNo.trim()
            if (orderNo.isEmpty()) paramError("订单号不能为空", "orderNo")
            if (req.channel !in listOf(1, 2)) paramError("支付方式不支持", "channel")
            if (req.tradeType !in 0..3) paramError("交易类型不支持", "tradeType")

            val order = orderApi.getOrder(orderNo)
                ?: bizError(ErrorCodes.ORDER_NOT_FOUND, "订单不存在")
            if (order.userId != principal.userId) {
                bizError(ErrorCodes.ORDER_NOT_BELONG_TO_USER, "无权操作该订单")
            }
            if (order.orderStatus != 0) {
                bizError(ErrorCodes.ORDER_STATUS_INVALID, "订单当前状态不可支付")
            }
            val now = TimeUtils.now()
            val deadline = order.payDeadline
            if (deadline != null && deadline.isBefore(now)) {
                bizError(ErrorCodes.ORDER_EXPIRED, "订单已超时关闭，请重新下单")
            }
            val expireAt = deadline ?: now.plusMinutes(15)

            val payment = paymentApi.createPayment(
                CreatePaymentCommand(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    userId = order.userId,
                    amount = order.payAmount,
                    subject = "Sylvie 商城订单 $orderNo",
                    channel = req.channel,
                    tradeType = req.tradeType,
                    clientIp = clientIp(),
                    expireAt = expireAt,
                )
            )
            payment.toDto()
        }

        portalGet("/{no}", auth = true) {
            val principal = portalPrincipal()
            val payment = paymentApi.getPayment(param("no"))
                ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
            if (payment.userId != principal.userId) {
                bizError(ErrorCodes.ORDER_NOT_BELONG_TO_USER, "无权查看该支付单")
            }
            payment.toDto()
        }

        portalPost("/{no}/query", auth = true) {
            val principal = portalPrincipal()
            val payment = paymentApi.queryPayment(param("no"))
            if (payment.userId != principal.userId) {
                bizError(ErrorCodes.ORDER_NOT_BELONG_TO_USER, "无权查看该支付单")
            }
            payment.toDto()
        }

        portalPost("/{no}/mock-pay", auth = true) {
            val principal = portalPrincipal()
            val no = param("no")
            val payment = paymentApi.getPayment(no)
                ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
            if (payment.userId != principal.userId) {
                bizError(ErrorCodes.ORDER_NOT_BELONG_TO_USER, "无权操作该支付单")
            }
            if (payment.provider != "mock") {
                bizError(ErrorCodes.PAYMENT_CHANNEL_UNSUPPORTED, "当前支付渠道不支持模拟支付")
            }
            val paid = paymentApi.mockPay(no)
            // 立即触发一轮 Outbox 投递，让订单尽快流转到待发货（失败不影响返回，后台轮询会重试）
            runCatching { dispatcher.dispatchOnce() }
            paid.toDto()
        }
    }

    private fun PaymentSnapshot.toDto() = PaymentDto(
        paymentNo = paymentNo,
        orderNo = orderNo,
        amount = Money.format(amount),
        channel = channel,
        tradeType = tradeType,
        status = status,
        statusText = when (status) {
            0 -> "待支付"
            1 -> "支付成功"
            2 -> "已关闭"
            3 -> "已退款"
            4 -> "部分退款"
            else -> "未知"
        },
        payUrl = payUrl,
        provider = provider,
        mock = provider == "mock",
        paidAt = TimeUtils.formatIso(paidAt),
        expireAt = TimeUtils.formatIso(expireAt),
        createdAt = TimeUtils.formatIso(createdAt),
    )
}
