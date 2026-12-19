package com.sylvie.shop.order.application

import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.order.api.OrderCancelledEvent
import com.sylvie.shop.order.api.OrderCompletedEvent
import com.sylvie.shop.order.domain.DeliveryStatus
import com.sylvie.shop.order.domain.OperatorTypes
import com.sylvie.shop.order.domain.OrderStatus
import com.sylvie.shop.order.domain.PayStatus
import com.sylvie.shop.order.infrastructure.OmsOrderTable
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.mq.EventPayloads
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.mq.Topics
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.lessEq
import org.slf4j.LoggerFactory
import java.math.BigDecimal
import java.math.RoundingMode

/** 关单前 1 分钟支付提醒事件主题（站内信处理器可订阅；缓存标记保证每单只发一次）。 */
const val TOPIC_ORDER_PAY_REMINDER = "order.pay_timeout"

/** 定时关闭超时未支付订单（每分钟）：条件更新 0→4、写流水、发事件、补偿释放资源。 */
class CloseUnpaidOrdersJob(
    private val orderRepository: OrderRepository,
    private val orderCompensator: OrderCompensator,
    private val eventPublisher: EventPublisher,
    private val cacheClient: CacheClient?,
) : ScheduledJob {
    override val name: String = "close-unpaid-orders"
    override val cron: String = "0 * * * * ?"
    override val description: String = "每分钟关闭超时未支付订单并释放库存/活动库存/优惠券/积分"

    private val log = LoggerFactory.getLogger(CloseUnpaidOrdersJob::class.java)

    override suspend fun execute() {
        val now = TimeUtils.now()
        remindClosingSoon(now)
        var totalClosed = 0
        var rounds = 0
        while (rounds < 100) {
            rounds++
            val batch = dbQuery { orderRepository.findExpiredUnpaidOrders(now, 200) }
            if (batch.isEmpty()) break
            var closedInBatch = 0
            batch.forEach { order ->
                val closed = try {
                    closeExpired(order, now)
                } catch (e: Exception) {
                    log.error("超时关单处理失败 orderNo={}: {}", order.orderNo, e.message)
                    false
                }
                if (closed) closedInBatch++
            }
            totalClosed += closedInBatch
            if (batch.size < 200 || closedInBatch == 0) break
        }
        if (totalClosed > 0) log.info("超时未支付订单关闭完成，本次关闭 {} 单", totalClosed)
    }

    private suspend fun remindClosingSoon(now: java.time.LocalDateTime) {
        val cache = cacheClient ?: return
        val until = now.plusMinutes(1)
        val closingSoon = try {
            dbQuery { orderRepository.findOrdersClosingSoon(now, until, 200) }
        } catch (e: Exception) {
            log.warn("查询即将超时订单失败: {}", e.message)
            return
        }
        closingSoon.forEach { order ->
            val marker = "sylvie:order:pay_remind:${order.orderNo}"
            val first = runCatching { cache.setIfAbsent(marker, "1", 600) }.getOrDefault(false)
            if (!first) return@forEach
            val deadline = order.payDeadline
            if (deadline == null) return@forEach
            runCatching {
                eventPublisher.publish(
                    TOPIC_ORDER_PAY_REMINDER,
                    EventPayloads.encode(
                        PayReminderPayload(
                            orderNo = order.orderNo,
                            userId = order.userId,
                            payAmount = Money.format(order.payAmount),
                            payDeadline = TimeUtils.formatIsoRequired(deadline),
                        )
                    ),
                )
            }.onFailure { log.warn("发布支付超时提醒事件失败 orderNo={}: {}", order.orderNo, it.message) }
        }
    }

    private suspend fun closeExpired(order: OrderRecord, now: java.time.LocalDateTime): Boolean {
        val reason = "超时未支付"
        val updated = dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_PAY.toShort()) and
                    (OmsOrderTable.payStatus eq PayStatus.UNPAID.toShort()) and
                    OmsOrderTable.notDeleted()
            }) {
                it[OmsOrderTable.orderStatus] = OrderStatus.CANCELLED.toShort()
                it[OmsOrderTable.closedBy] = 2.toShort()
                it[OmsOrderTable.cancelledAt] = now
                it[OmsOrderTable.cancelReason] = reason
            }
            if (rows == 0) return@dbTx false
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.PENDING_PAY,
                toStatus = OrderStatus.CANCELLED,
                action = "超时关单",
                operatorType = OperatorTypes.SYSTEM,
                operatorId = 0L,
                operatorName = "系统",
                reason = reason,
            )
            eventPublisher.publish(
                Topics.ORDER_CANCELLED,
                EventPayloads.encode(
                    OrderCancelledEvent(order.orderNo, order.userId, reason, TimeUtils.formatIsoRequired(now))
                ),
            )
            true
        }
        if (updated) {
            orderCompensator.releaseAll(order.orderNo, order.userId, order.couponRecordId, order.pointsUsed, "订单超时关闭退回")
        }
        return updated
    }
}

/** 定时自动确认收货（每小时）：status=2 且 auto_confirm_at <= now，条件更新 2→3 并发放积分。 */
class AutoConfirmOrdersJob(
    private val orderRepository: OrderRepository,
    private val eventPublisher: EventPublisher,
    private val memberQuery: MemberQuery,
    private val settingProvider: SettingProvider,
) : ScheduledJob {
    override val name: String = "auto-confirm-orders"
    override val cron: String = "0 0 * * * ?"
    override val description: String = "每小时自动确认到期未收货订单并发起积分赠送"

    private val log = LoggerFactory.getLogger(AutoConfirmOrdersJob::class.java)

    override suspend fun execute() {
        val now = TimeUtils.now()
        var totalConfirmed = 0
        var rounds = 0
        while (rounds < 100) {
            rounds++
            val batch = dbQuery { orderRepository.findAutoConfirmDueOrders(now, 200) }
            if (batch.isEmpty()) break
            var confirmedInBatch = 0
            batch.forEach { order ->
                val ok = try {
                    autoConfirm(order, now)
                } catch (e: Exception) {
                    log.error("自动确认收货失败 orderNo={}: {}", order.orderNo, e.message)
                    false
                }
                if (ok) confirmedInBatch++
            }
            totalConfirmed += confirmedInBatch
            if (batch.size < 200 || confirmedInBatch == 0) break
        }
        if (totalConfirmed > 0) log.info("自动确认收货完成，本次确认 {} 单", totalConfirmed)
    }

    private suspend fun autoConfirm(order: OrderRecord, now: java.time.LocalDateTime): Boolean {
        val updated = dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_RECEIVE.toShort()) and
                    (OmsOrderTable.autoConfirmAt lessEq now) and
                    OmsOrderTable.notDeleted()
            }) {
                it[OmsOrderTable.orderStatus] = OrderStatus.COMPLETED.toShort()
                it[OmsOrderTable.deliveryStatus] = DeliveryStatus.RECEIVED.toShort()
                it[OmsOrderTable.receivedAt] = now
                it[OmsOrderTable.finishedAt] = now
            }
            if (rows == 0) return@dbTx false
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.PENDING_RECEIVE,
                toStatus = OrderStatus.COMPLETED,
                action = "自动确认收货",
                operatorType = OperatorTypes.SYSTEM,
                operatorId = 0L,
                operatorName = "系统",
                reason = "发货后到期自动确认收货",
            )
            eventPublisher.publish(
                Topics.ORDER_COMPLETED,
                EventPayloads.encode(
                    OrderCompletedEvent(
                        orderNo = order.orderNo,
                        userId = order.userId,
                        payAmount = Money.format(order.payAmount),
                        finishedAt = TimeUtils.formatIsoRequired(now),
                    )
                ),
            )
            true
        }
        if (!updated) return false
        grantPoints(order)
        return true
    }

    private suspend fun grantPoints(order: OrderRecord) {
        val pointsPerYuan = settingProvider.getInt("points_per_yuan", 1).coerceAtLeast(0)
        if (pointsPerYuan <= 0) return
        val points = order.payAmount.multiply(BigDecimal(pointsPerYuan)).setScale(0, RoundingMode.FLOOR).toInt()
        if (points <= 0) return
        runCatching {
            withContext(Dispatchers.IO) {
                memberQuery.grantPoints(order.userId, points, order.orderNo, "确认收货赠送")
            }
        }.onFailure { log.warn("自动确认收货赠送积分失败 userId={} orderNo={}: {}", order.userId, order.orderNo, it.message) }
    }
}
