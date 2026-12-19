package com.sylvie.shop.aftersale.application

import com.sylvie.shop.payment.api.RefundFailedEvent
import com.sylvie.shop.payment.api.RefundSucceededEvent
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventMessage
import com.sylvie.shop.platform.mq.EventPayloads
import com.sylvie.shop.platform.mq.Topics
import org.slf4j.LoggerFactory

// 支付退款结果事件消费者：推进售后单完成或记录失败原因，与同步退款路径通过条件更新幂等互斥。
class RefundResultHandler(
    private val service: AfterSaleService,
) : EventHandler {
    private val log = LoggerFactory.getLogger(RefundResultHandler::class.java)

    override val consumerName: String = "aftersale-refund-result"

    override val topics: Set<String> = setOf(
        Topics.PAYMENT_REFUND_SUCCEEDED,
        Topics.PAYMENT_REFUND_FAILED,
    )

    override suspend fun handle(event: EventMessage) {
        when (event.topic) {
            Topics.PAYMENT_REFUND_SUCCEEDED -> {
                val payload = runCatching { EventPayloads.decode<RefundSucceededEvent>(event.payload) }.getOrNull()
                if (payload == null) {
                    log.warn("退款成功事件载荷解析失败 eventId={}", event.eventId)
                    return
                }
                service.handleRefundSucceeded(payload)
            }
            Topics.PAYMENT_REFUND_FAILED -> {
                val payload = runCatching { EventPayloads.decode<RefundFailedEvent>(event.payload) }.getOrNull()
                if (payload == null) {
                    log.warn("退款失败事件载荷解析失败 eventId={}", event.eventId)
                    return
                }
                service.handleRefundFailed(payload)
            }
        }
    }
}
