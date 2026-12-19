package com.sylvie.shop.platform.persistence

import org.jetbrains.exposed.v1.javatime.datetime

/**
 * Outbox 事件表（platform/mq 的投递器读写）。
 * 业务模块在本地事务中写事件，投递器轮询后分发；下游通过 sys_event_consume 幂等消费。
 */
object OutboxEvents : BaseTable("sys_outbox_event") {
    val eventId = varchar("event_id", 64)
    val topic = varchar("topic", 64)
    val payloadJson = text("payload_json")
    val status = short("status") // 0待投递 1已投递 2失败
    val retryCount = integer("retry_count")
    val nextRetryAt = datetime("next_retry_at").nullable()
    val publishedAt = datetime("published_at").nullable()
    val lastError = varchar("last_error", 512).default("")
}

object EventConsumes : BaseTable("sys_event_consume") {
    val consumer = varchar("consumer", 64)
    val eventId = varchar("event_id", 64)
}
