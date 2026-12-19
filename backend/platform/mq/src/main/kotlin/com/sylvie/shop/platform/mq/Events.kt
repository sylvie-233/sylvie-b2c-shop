package com.sylvie.shop.platform.mq

import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.OutboxEvents
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.updateAudited
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.slf4j.LoggerFactory
import java.util.UUID

/** 跨模块领域事件主题（只表达"发生了什么"，消费者自行保证幂等）。 */
object Topics {
    const val ORDER_SUBMITTED = "order.submitted"
    const val ORDER_PAID = "order.paid"
    const val ORDER_DELIVERED = "order.delivered"
    const val ORDER_CANCELLED = "order.cancelled"
    const val ORDER_COMPLETED = "order.completed"
    const val ORDER_PRICE_CHANGED = "order.price_changed"
    const val PAYMENT_SUCCEEDED = "payment.succeeded"
    const val PAYMENT_REFUND_SUCCEEDED = "payment.refund_succeeded"
    const val PAYMENT_REFUND_FAILED = "payment.refund_failed"
    const val AFTER_SALE_CREATED = "aftersale.created"
    const val AFTER_SALE_UPDATED = "aftersale.updated"
    const val COUPON_RECEIVED = "marketing.coupon_received"
}

@Serializable
data class EventMessage(
    val eventId: String,
    val topic: String,
    val occurredAt: String,
    val payload: String,
)

/**
 * 事件发布端口。本地事务内调用（Outbox 与业务数据同事务提交），
 * 业务模块不直接依赖 MQ 客户端。
 */
interface EventPublisher {
    fun publish(topic: String, payload: String, eventId: String = UUID.randomUUID().toString())
}

/** Outbox 实现：写入 sys_outbox_event，由 OutboxDispatcher 异步投递给本地订阅者。 */
class OutboxEventPublisher : EventPublisher {
    override fun publish(topic: String, payload: String, eventId: String) {
        OutboxEvents.insertAudited {
            it[OutboxEvents.eventId] = eventId
            it[OutboxEvents.topic] = topic
            it[OutboxEvents.payloadJson] = payload
            it[status] = 0
            it[retryCount] = 0
            it[lastError] = ""
        }
    }
}

/** 事件订阅者；consumerName 全局唯一，用于消费幂等表。 */
interface EventHandler {
    val consumerName: String
    val topics: Set<String>
    suspend fun handle(event: EventMessage)
}

/**
 * Outbox 投递器：轮询待投递事件 → 按 topic 分发给处理器 → 记录消费幂等。
 * 处理失败按退避重试；单个处理器失败不影响其他处理器（每个消费者独立推进）。
 */
class OutboxDispatcher(
    private val handlers: List<EventHandler>,
    private val maxRetries: Int = 8,
) {
    private val log = LoggerFactory.getLogger(OutboxDispatcher::class.java)
    private var pollJob: Job? = null

    /** 执行一轮投递，返回本轮成功处理的事件数。 */
    suspend fun dispatchOnce(batchSize: Int = 50): Int {
        val pending = dbQuery {
            OutboxEvents.selectAll()
                .where {
                    (OutboxEvents.status eq 0) or
                        ((OutboxEvents.status eq 2) and (OutboxEvents.nextRetryAt lessEq TimeUtils.now()))
                }
                .orderBy(OutboxEvents.id to org.jetbrains.exposed.v1.core.SortOrder.ASC)
                .limit(batchSize)
                .map { row ->
                    EventMessage(
                        eventId = row[OutboxEvents.eventId],
                        topic = row[OutboxEvents.topic],
                        occurredAt = TimeUtils.formatIsoRequired(row[OutboxEvents.createdAt]),
                        payload = row[OutboxEvents.payloadJson],
                    )
                }
        }
        if (pending.isEmpty()) return 0
        var handledEvents = 0
        for (event in pending) {
            val matched = handlers.filter { event.topic in it.topics }
            var allOk = true
            var lastError = ""
            for (handler in matched) {
                val consumed = isConsumed(handler.consumerName, event.eventId)
                if (consumed) continue
                try {
                    handler.handle(event)
                    markConsumed(handler.consumerName, event.eventId)
                } catch (e: Throwable) {
                    allOk = false
                    lastError = "${handler.consumerName}: ${e.message ?: e.javaClass.simpleName}"
                    log.warn("事件 [{}] 处理失败 consumer={}: {}", event.topic, handler.consumerName, e.message)
                }
            }
            if (allOk) {
                markPublished(event.eventId)
                handledEvents++
            } else {
                markFailed(event.eventId, lastError)
            }
        }
        return handledEvents
    }

    /** 在后台协程中循环轮询。 */
    fun start(scope: CoroutineScope, intervalMs: Long = 500) {
        if (pollJob?.isActive == true) return
        pollJob = scope.launch(Dispatchers.Default) {
            log.info("Outbox 投递器已启动，interval={}ms，handlers={}", intervalMs, handlers.size)
            while (isActive) {
                try {
                    dispatchOnce()
                } catch (e: Throwable) {
                    log.error("Outbox 投递轮询异常: {}", e.message)
                }
                delay(intervalMs)
            }
        }
    }

    fun stop() {
        pollJob?.cancel()
        pollJob = null
    }

    private suspend fun isConsumed(consumer: String, eventId: String): Boolean = dbQuery {
        com.sylvie.shop.platform.persistence.EventConsumes.selectAll()
            .where {
                (com.sylvie.shop.platform.persistence.EventConsumes.consumer eq consumer) and
                    (com.sylvie.shop.platform.persistence.EventConsumes.eventId eq eventId)
            }
            .count() > 0
    }

    private suspend fun markConsumed(consumer: String, eventId: String) {
        runCatching {
            transaction {
                com.sylvie.shop.platform.persistence.EventConsumes.insertAudited {
                    it[com.sylvie.shop.platform.persistence.EventConsumes.consumer] = consumer
                    it[com.sylvie.shop.platform.persistence.EventConsumes.eventId] = eventId
                }
            }
        }.onFailure { log.debug("消费幂等记录已存在或写入失败: {} / {} - {}", consumer, eventId, it.message) }
    }

    private suspend fun markPublished(eventId: String) {
        dbTx {
            OutboxEvents.updateAudited({
                OutboxEvents.eventId eq eventId
            }) {
                it[status] = 1
                it[publishedAt] = TimeUtils.now()
                it[lastError] = ""
            }
        }
    }

    private suspend fun markFailed(eventId: String, error: String) {
        dbTx {
            val row = OutboxEvents.selectAll().where { OutboxEvents.eventId eq eventId }.firstOrNull() ?: return@dbTx
            val retries = row[OutboxEvents.retryCount] + 1
            val delaySeconds = when {
                retries <= 1 -> 5L
                retries == 2 -> 15L
                retries == 3 -> 60L
                retries == 4 -> 300L
                else -> 1800L
            }
            OutboxEvents.updateAudited({ OutboxEvents.eventId eq eventId }) {
                it[status] = 2
                it[retryCount] = retries
                it[nextRetryAt] = TimeUtils.now().plusSeconds(delaySeconds)
                it[lastError] = error.take(500)
            }
        }
    }
}

/** 事件载荷 JSON 编解码辅助。 */
object EventPayloads {
    inline fun <reified T> encode(value: T): String = ShopJson.encodeToString(value)
    inline fun <reified T> decode(payload: String): T = ShopJson.decodeFromString<T>(payload)
}
