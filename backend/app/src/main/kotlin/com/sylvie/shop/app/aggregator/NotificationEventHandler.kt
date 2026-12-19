package com.sylvie.shop.app.aggregator

import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventMessage
import com.sylvie.shop.platform.mq.Topics
import com.sylvie.shop.platform.support.SmsSender
import com.sylvie.shop.system.api.NotificationCommand
import com.sylvie.shop.system.api.NotificationService
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.slf4j.LoggerFactory

/**
 * 订单/售后/退款事件的站内信与短信通知处理器（Outbox 异步消费，失败自动重试）。
 */
class NotificationEventHandler(
    private val notificationService: NotificationService,
    private val memberQuery: MemberQuery,
    private val smsSender: SmsSender,
) : EventHandler {
    private val log = LoggerFactory.getLogger(NotificationEventHandler::class.java)

    override val consumerName: String = "app-notification"

    override val topics: Set<String> = setOf(
        Topics.ORDER_SUBMITTED,
        Topics.ORDER_PAID,
        Topics.ORDER_DELIVERED,
        Topics.ORDER_CANCELLED,
        Topics.ORDER_COMPLETED,
        Topics.ORDER_PRICE_CHANGED,
        Topics.AFTER_SALE_CREATED,
        Topics.AFTER_SALE_UPDATED,
        Topics.PAYMENT_REFUND_SUCCEEDED,
        Topics.PAYMENT_REFUND_FAILED,
    )

    override suspend fun handle(event: EventMessage) {
        val payload = runCatching { ShopJson.parseToJsonElement(event.payload).jsonObject }.getOrNull()
        if (payload == null) {
            log.warn("通知事件载荷不是合法 JSON: topic={} eventId={}", event.topic, event.eventId)
            return
        }
        when (event.topic) {
            Topics.ORDER_SUBMITTED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val payAmount = payload.str("payAmount")
                notify(userId, 1, "订单提交成功", "您的订单 $orderNo 已提交，应付金额 ¥$payAmount，请在 15 分钟内完成支付。", "order", orderNo)
            }
            Topics.ORDER_PAID -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val payAmount = payload.str("payAmount")
                notify(userId, 1, "支付成功", "订单 $orderNo 已支付成功，金额 ¥$payAmount，我们将尽快为您安排发货。", "order", orderNo)
            }
            Topics.ORDER_DELIVERED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val company = payload.str("companyName").ifBlank { "快递" }
                val tracking = payload.str("trackingNo")
                notify(userId, 1, "订单已发货", "订单 $orderNo 已由 $company 发出，运单号 $tracking，请注意查收。", "order", orderNo)
                sms(userId, "order_delivered", mapOf("orderNo" to orderNo, "company" to company, "trackingNo" to tracking))
            }
            Topics.ORDER_CANCELLED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val reason = payload.str("reason").ifBlank { "订单已取消" }
                notify(userId, 1, "订单已取消", "订单 $orderNo 已取消，原因：$reason。如已支付，退款将原路退回。", "order", orderNo)
            }
            Topics.ORDER_COMPLETED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                notify(userId, 1, "订单已完成", "订单 $orderNo 已确认收货，感谢您选择 Sylvie 商城，快去分享您的使用体验吧。", "order", orderNo)
            }
            Topics.ORDER_PRICE_CHANGED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val newPay = payload.str("newPayAmount")
                val reason = payload.str("reason")
                notify(userId, 1, "订单价格已调整", "订单 $orderNo 应付金额已调整为 ¥$newPay（原因：$reason），请按新金额完成支付。", "order", orderNo)
            }
            Topics.AFTER_SALE_CREATED -> {
                val userId = payload.long("userId") ?: return
                val afterSaleNo = payload.str("afterSaleNo")
                val orderNo = payload.str("orderNo")
                notify(userId, 1, "售后申请已提交", "售后单 $afterSaleNo（订单 $orderNo）已提交，商家将尽快处理。", "after_sale", afterSaleNo)
            }
            Topics.AFTER_SALE_UPDATED -> {
                val userId = payload.long("userId") ?: return
                val afterSaleNo = payload.str("afterSaleNo")
                val statusText = payload.str("statusText").ifBlank { "状态更新" }
                notify(userId, 1, "售后进度更新", "售后单 $afterSaleNo 当前状态：$statusText。", "after_sale", afterSaleNo)
            }
            Topics.PAYMENT_REFUND_SUCCEEDED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val amount = payload.str("amount")
                val refundNo = payload.str("refundNo")
                notify(userId, 1, "退款成功", "订单 $orderNo 的退款 ¥$amount 已原路退回（退款单 $refundNo），请注意查收。", "refund", refundNo)
                sms(userId, "refund_success", mapOf("orderNo" to orderNo, "amount" to amount))
            }
            Topics.PAYMENT_REFUND_FAILED -> {
                val userId = payload.long("userId") ?: return
                val orderNo = payload.str("orderNo")
                val refundNo = payload.str("refundNo")
                notify(userId, 1, "退款处理中", "订单 $orderNo 的退款（$refundNo）处理异常，客服将尽快为您处理，请耐心等待。", "refund", refundNo)
            }
        }
    }

    private fun notify(userId: Long, type: Int, title: String, content: String, bizType: String, bizNo: String) {
        notificationService.send(
            NotificationCommand(
                userId = userId,
                type = type,
                title = title,
                content = content,
                bizType = bizType,
                bizNo = bizNo,
            )
        )
    }

    private fun sms(userId: Long, templateCode: String, params: Map<String, String>) {
        val mobile = memberQuery.getMember(userId)?.mobile ?: return
        runCatching { smsSender.send(mobile, templateCode, params) }
            .onFailure { log.warn("短信通知失败 userId={} template={}: {}", userId, templateCode, it.message) }
    }

    private fun JsonObject.str(key: String): String = (this[key] as? JsonPrimitive)?.content ?: ""
    private fun JsonObject.long(key: String): Long? = (this[key] as? JsonPrimitive)?.content?.toLongOrNull()
}
