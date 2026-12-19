package com.sylvie.shop.order.application

import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.order.api.OrderPaidEvent
import com.sylvie.shop.order.domain.OperatorTypes
import com.sylvie.shop.order.domain.OrderStatus
import com.sylvie.shop.order.domain.PayStatus
import com.sylvie.shop.order.infrastructure.OmsOrderTable
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.PaymentSucceededEvent
import com.sylvie.shop.payment.api.RefundCommand
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventMessage
import com.sylvie.shop.platform.mq.EventPayloads
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.mq.Topics
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ProductQuery
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.slf4j.LoggerFactory
import java.math.BigDecimal

/**
 * 消费 payment.succeeded 事件：
 * - 待付款订单：条件更新 0→1，写流水与 ORDER_PAID，并确认库存/活动库存、加销量；
 * - 已取消订单：自动全额退款（关单后支付）；
 * - 已支付/售后中订单：重复支付自动退款。
 * 所有分支均按 paymentNo 幂等，异常上抛由 Outbox 重试。
 */
class PaymentSucceededHandler(
    private val orderRepository: OrderRepository,
    private val paymentApi: PaymentApi,
    private val inventoryCommand: InventoryCommand,
    private val marketingQuery: MarketingQuery,
    private val productQuery: ProductQuery,
    private val eventPublisher: EventPublisher,
) : EventHandler {
    override val consumerName: String = "order-payment-succeeded"
    override val topics: Set<String> = setOf(Topics.PAYMENT_SUCCEEDED)

    private val log = LoggerFactory.getLogger(PaymentSucceededHandler::class.java)

    private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    override suspend fun handle(event: EventMessage) {
        val payload = EventPayloads.decode<PaymentSucceededEvent>(event.payload)
        val paidAmount = Money.of(payload.amount)
        val paidAt = runCatching { TimeUtils.parseIso(payload.paidAt) }.getOrDefault(TimeUtils.now())
        val foundOrder = dbQuery { orderRepository.findOrderByNo(payload.orderNo) }
        if (foundOrder == null) {
            log.warn("支付成功事件对应订单不存在，忽略 orderNo={} paymentNo={}", payload.orderNo, payload.paymentNo)
            return
        }
        val order = foundOrder
        if (order.orderStatus == OrderStatus.PENDING_PAY) {
            val transitioned = dbTx {
                val rows = OmsOrderTable.updateAudited({
                    (OmsOrderTable.id eq order.id) and
                        (OmsOrderTable.orderStatus eq OrderStatus.PENDING_PAY.toShort()) and
                        OmsOrderTable.notDeleted()
                }) {
                    it[OmsOrderTable.orderStatus] = OrderStatus.PENDING_SHIP.toShort()
                    it[OmsOrderTable.payStatus] = PayStatus.PAID.toShort()
                    it[OmsOrderTable.payMethod] = payload.channel.toShort()
                    it[OmsOrderTable.paidAt] = paidAt
                }
                if (rows == 0) return@dbTx false
                val latest = orderRepository.findOrderById(order.id) ?: order
                orderRepository.insertStatusLog(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    fromStatus = OrderStatus.PENDING_PAY,
                    toStatus = OrderStatus.PENDING_SHIP,
                    action = "支付成功",
                    operatorType = OperatorTypes.SYSTEM,
                    operatorId = 0L,
                    operatorName = "系统",
                    reason = "支付单：${payload.paymentNo}".take(255),
                )
                eventPublisher.publish(
                    Topics.ORDER_PAID,
                    EventPayloads.encode(
                        OrderPaidEvent(
                            orderNo = order.orderNo,
                            userId = latest.userId,
                            payAmount = Money.format(latest.payAmount),
                            paidAt = TimeUtils.formatIsoRequired(paidAt),
                        )
                    ),
                )
                true
            }
            if (transitioned) {
                afterPaid(order)
                return
            }
            // 并发下状态已被其他流程改写：按最新状态处理
            val latest = dbQuery { orderRepository.findOrderByNo(payload.orderNo) } ?: return
            handleByStatus(latest, payload, paidAmount)
            return
        }
        handleByStatus(order, payload, paidAmount)
    }

    /** 支付成功后的履约副作用：确认库存、确认活动库存、增加销量。失败仅告警，不抛异常避免重复重试覆盖状态。 */
    private suspend fun afterPaid(order: OrderRecord) {
        val items = try {
            dbQuery { orderRepository.findItemsByOrderNo(order.orderNo) }
        } catch (e: Exception) {
            log.warn("加载订单明细失败 orderNo={}: {}", order.orderNo, e.message)
            emptyList()
        }
        try {
            val confirmed = io { inventoryCommand.confirm(order.orderNo) }
            if (!confirmed) {
                log.warn("支付成功但库存确认失败（可能预占已过期），orderNo={}", order.orderNo)
            }
        } catch (e: Exception) {
            log.error("支付成功但库存确认异常，orderNo={}: {}", order.orderNo, e.message)
        }
        if (items.any { it.activityId > 0L }) {
            try {
                val ok = io { marketingQuery.confirmActivityStock(order.orderNo) }
                if (!ok) log.warn("支付成功但活动库存确认失败，orderNo={}", order.orderNo)
            } catch (e: Exception) {
                log.error("支付成功但活动库存确认异常，orderNo={}: {}", order.orderNo, e.message)
            }
        }
        items.forEach { item ->
            try {
                io { productQuery.addSales(item.skuId, item.quantity) }
            } catch (e: Exception) {
                log.warn("支付成功后增加销量失败 orderNo={} skuId={}: {}", order.orderNo, item.skuId, e.message)
            }
        }
    }

    private suspend fun handleByStatus(order: OrderRecord, payload: PaymentSucceededEvent, amount: BigDecimal) {
        when (order.orderStatus) {
            OrderStatus.PENDING_PAY -> throw IllegalStateException("订单状态并发更新失败，等待重试 orderNo=${order.orderNo}")
            OrderStatus.CANCELLED -> refundClosedOrder(order, payload, amount)
            OrderStatus.PENDING_SHIP, OrderStatus.PENDING_RECEIVE, OrderStatus.COMPLETED, OrderStatus.AFTER_SALE ->
                refundDuplicatePayment(order, payload, amount)
            else -> log.warn("支付成功事件遇到未知订单状态 orderNo={} status={}", order.orderNo, order.orderStatus)
        }
    }

    /** 关单后支付：自动全额退款并记录流水。 */
    private suspend fun refundClosedOrder(order: OrderRecord, payload: PaymentSucceededEvent, amount: BigDecimal) {
        val action = "关单后支付自动退款"
        val logReason = "支付单 ${payload.paymentNo} 关单后支付自动退款".take(255)
        val payment = try {
            io { paymentApi.getPayment(payload.paymentNo) }
        } catch (e: Exception) {
            log.warn("关单后自动退款查询支付单失败 orderNo={} paymentNo={}: {}", order.orderNo, payload.paymentNo, e.message)
            null
        }
        if (payment == null) {
            log.warn("关单后自动退款：支付单不存在，忽略 orderNo={} paymentNo={}", order.orderNo, payload.paymentNo)
            return
        }
        if (payment.refundedAmount.signum() > 0 && payment.refundedAmount >= amount) {
            log.info("关单后自动退款已处理，幂等跳过 orderNo={} paymentNo={}", order.orderNo, payload.paymentNo)
            ensureStatusLog(order, action, logReason)
            return
        }
        val result = try {
            io {
                paymentApi.createRefund(
                    RefundCommand(
                        orderId = order.id,
                        orderNo = order.orderNo,
                        paymentNo = payload.paymentNo,
                        afterSaleNo = "",
                        amount = amount,
                        reason = "订单已关闭自动退款",
                        operatorType = OperatorTypes.SYSTEM,
                        operatorId = 0L,
                    )
                )
            }
        } catch (e: Exception) {
            val again = runCatching { io { paymentApi.getPayment(payload.paymentNo) } }.getOrNull()
            if (again != null && again.refundedAmount.signum() > 0 && again.refundedAmount >= amount) {
                ensureStatusLog(order, action, logReason)
                return
            }
            throw e
        }
        ensureStatusLog(order, action, logReason)
        if (!result.success) {
            log.warn(
                "关单后自动退款未成功 orderNo={} paymentNo={} message={}",
                order.orderNo,
                payload.paymentNo,
                result.message,
            )
        }
    }

    /** 已支付订单收到另一笔支付：重复支付自动退款（同一 paymentNo 重复投递则幂等跳过）。 */
    private suspend fun refundDuplicatePayment(order: OrderRecord, payload: PaymentSucceededEvent, amount: BigDecimal) {
        val action = "重复支付自动退款"
        val logReason = "支付单 ${payload.paymentNo} 重复支付自动退款".take(255)
        val payment = try {
            io { paymentApi.getPayment(payload.paymentNo) }
        } catch (e: Exception) {
            log.warn("重复支付退款查询支付单失败 orderNo={} paymentNo={}: {}", order.orderNo, payload.paymentNo, e.message)
            null
        }
        if (payment == null) {
            log.warn("重复支付退款：支付单不存在，忽略 orderNo={} paymentNo={}", order.orderNo, payload.paymentNo)
            return
        }
        if (payment.refundedAmount.signum() > 0 && payment.refundedAmount >= amount) {
            log.info("重复支付退款已处理，幂等跳过 orderNo={} paymentNo={}", order.orderNo, payload.paymentNo)
            ensureStatusLog(order, action, logReason)
            return
        }
        val paidPayment = try {
            io { paymentApi.getPaymentByOrder(order.orderNo) }
        } catch (e: Exception) {
            log.warn("重复支付检查查询订单支付单失败 orderNo={}: {}", order.orderNo, e.message)
            null
        }
        if (paidPayment != null && paidPayment.paymentNo == payload.paymentNo && paidPayment.status == 1) {
            log.info("支付成功事件重复投递，跳过 orderNo={} paymentNo={}", order.orderNo, payload.paymentNo)
            return
        }
        val result = try {
            io {
                paymentApi.createRefund(
                    RefundCommand(
                        orderId = order.id,
                        orderNo = order.orderNo,
                        paymentNo = payload.paymentNo,
                        afterSaleNo = "",
                        amount = amount,
                        reason = "重复支付自动退款",
                        operatorType = OperatorTypes.SYSTEM,
                        operatorId = 0L,
                    )
                )
            }
        } catch (e: Exception) {
            val again = runCatching { io { paymentApi.getPayment(payload.paymentNo) } }.getOrNull()
            if (again != null && again.refundedAmount.signum() > 0 && again.refundedAmount >= amount) {
                ensureStatusLog(order, action, logReason)
                return
            }
            throw e
        }
        ensureStatusLog(order, action, logReason)
        if (!result.success) {
            log.warn(
                "重复支付自动退款未成功 orderNo={} paymentNo={} message={}",
                order.orderNo,
                payload.paymentNo,
                result.message,
            )
        }
    }

    private suspend fun ensureStatusLog(order: OrderRecord, action: String, reason: String) {
        val safeReason = reason.take(255)
        dbTx {
            val existing = orderRepository.findStatusLogByAction(order.id, action, safeReason)
            if (existing == null) {
                orderRepository.insertStatusLog(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    fromStatus = order.orderStatus,
                    toStatus = order.orderStatus,
                    action = action,
                    operatorType = OperatorTypes.SYSTEM,
                    operatorId = 0L,
                    operatorName = "系统",
                    reason = safeReason,
                )
            }
        }
    }
}
