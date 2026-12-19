package com.sylvie.shop.app.aggregator

import com.sylvie.shop.aftersale.api.AfterSaleCreatedEvent
import com.sylvie.shop.aftersale.api.AfterSaleUpdatedEvent
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.order.api.OrderCancelledEvent
import com.sylvie.shop.order.api.OrderCompletedEvent
import com.sylvie.shop.order.api.OrderDeliveredEvent
import com.sylvie.shop.order.api.OrderPaidEvent
import com.sylvie.shop.order.api.OrderPriceChangedEvent
import com.sylvie.shop.order.api.OrderSubmittedEvent
import com.sylvie.shop.payment.api.RefundFailedEvent
import com.sylvie.shop.payment.api.RefundSucceededEvent
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventMessage
import com.sylvie.shop.platform.mq.Topics
import com.sylvie.shop.platform.support.SmsSender
import com.sylvie.shop.system.api.NotificationCommand
import com.sylvie.shop.system.api.NotificationService
import org.slf4j.LoggerFactory

/**
 * 订单/售后/退款事件的站内信与短信通知处理器（Outbox 异步消费，失败自动重试）。
 * 事件载荷统一使用各模块 api 中的强类型 DTO 解码（ADR-009）。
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
        val handled = when (event.topic) {
            Topics.ORDER_SUBMITTED -> decode<OrderSubmittedEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "订单提交成功",
                        "您的订单 ${payload.orderNo} 已提交，应付金额 ¥${payload.payAmount}，请在 15 分钟内完成支付。",
                        "order", payload.orderNo,
                    )
                }
            }
            Topics.ORDER_PAID -> decode<OrderPaidEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "支付成功",
                        "订单 ${payload.orderNo} 已支付成功，金额 ¥${payload.payAmount}，我们将尽快为您安排发货。",
                        "order", payload.orderNo,
                    )
                }
            }
            Topics.ORDER_DELIVERED -> decode<OrderDeliveredEvent>(event).also { payload ->
                if (payload != null) {
                    val company = payload.companyName.ifBlank { "快递" }
                    notify(
                        payload.userId, 1, "订单已发货",
                        "订单 ${payload.orderNo} 已由 $company 发出，运单号 ${payload.trackingNo}，请注意查收。",
                        "order", payload.orderNo,
                    )
                    sms(
                        payload.userId,
                        "order_delivered",
                        mapOf("orderNo" to payload.orderNo, "company" to company, "trackingNo" to payload.trackingNo),
                    )
                }
            }
            Topics.ORDER_CANCELLED -> decode<OrderCancelledEvent>(event).also { payload ->
                if (payload != null) {
                    val reason = payload.reason.ifBlank { "订单已取消" }
                    notify(
                        payload.userId, 1, "订单已取消",
                        "订单 ${payload.orderNo} 已取消，原因：$reason。如已支付，退款将原路退回。",
                        "order", payload.orderNo,
                    )
                }
            }
            Topics.ORDER_COMPLETED -> decode<OrderCompletedEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "订单已完成",
                        "订单 ${payload.orderNo} 已确认收货，感谢您选择 Sylvie 商城，快去分享您的使用体验吧。",
                        "order", payload.orderNo,
                    )
                }
            }
            Topics.ORDER_PRICE_CHANGED -> decode<OrderPriceChangedEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "订单价格已调整",
                        "订单 ${payload.orderNo} 应付金额已调整为 ¥${payload.newPayAmount}（原因：${payload.reason}），请按新金额完成支付。",
                        "order", payload.orderNo,
                    )
                }
            }
            Topics.AFTER_SALE_CREATED -> decode<AfterSaleCreatedEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "售后申请已提交",
                        "售后单 ${payload.afterSaleNo}（订单 ${payload.orderNo}）已提交，商家将尽快处理。",
                        "after_sale", payload.afterSaleNo,
                    )
                }
            }
            Topics.AFTER_SALE_UPDATED -> decode<AfterSaleUpdatedEvent>(event).also { payload ->
                if (payload != null) {
                    val statusText = payload.statusText.ifBlank { "状态更新" }
                    notify(
                        payload.userId, 1, "售后进度更新",
                        "售后单 ${payload.afterSaleNo} 当前状态：$statusText。",
                        "after_sale", payload.afterSaleNo,
                    )
                }
            }
            Topics.PAYMENT_REFUND_SUCCEEDED -> decode<RefundSucceededEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "退款成功",
                        "订单 ${payload.orderNo} 的退款 ¥${payload.amount} 已原路退回（退款单 ${payload.refundNo}），请注意查收。",
                        "refund", payload.refundNo,
                    )
                    sms(payload.userId, "refund_success", mapOf("orderNo" to payload.orderNo, "amount" to payload.amount))
                }
            }
            Topics.PAYMENT_REFUND_FAILED -> decode<RefundFailedEvent>(event).also { payload ->
                if (payload != null) {
                    notify(
                        payload.userId, 1, "退款处理中",
                        "订单 ${payload.orderNo} 的退款（${payload.refundNo}）处理异常，客服将尽快为您处理，请耐心等待。",
                        "refund", payload.refundNo,
                    )
                }
            }
            else -> null
        }
        if (handled == null) {
            log.warn("通知事件载荷解码失败或主题未处理: topic={} eventId={}", event.topic, event.eventId)
        }
    }

    private inline fun <reified T> decode(event: EventMessage): T? =
        runCatching { ShopJson.decodeFromString<T>(event.payload) }.getOrNull()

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
}
