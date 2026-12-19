package com.sylvie.shop.order.application

import com.sylvie.shop.order.api.AfterSaleEligibility
import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.order.api.OrderItemSnapshot
import com.sylvie.shop.order.api.OrderSnapshot
import com.sylvie.shop.order.domain.DeliveryStatus
import com.sylvie.shop.order.domain.OperatorTypes
import com.sylvie.shop.order.domain.OrderStatus
import com.sylvie.shop.order.domain.PayStatus
import com.sylvie.shop.order.infrastructure.OmsOrderItemTable
import com.sylvie.shop.order.infrastructure.OmsOrderTable
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.persistence.updateOptimistic
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import java.math.BigDecimal

/** 售后模块访问订单的端口实现：资格校验、售后中状态、售后完成回写、评价标记。 */
class OrderAftersaleServiceImpl(
    private val orderRepository: OrderRepository,
    private val settingProvider: SettingProvider,
) : OrderAftersaleApi {

    override fun getOrder(orderNo: String): OrderSnapshot? = dbTxBlocking {
        val order = orderRepository.findOrderByNo(orderNo) ?: return@dbTxBlocking null
        val extra = orderRepository.findExtraByOrderId(order.id)
        val items = orderRepository.findItemsByOrderId(order.id)
        order.toOrderSnapshot(extra, items)
    }

    override fun getOrderItem(orderItemId: Long): OrderItemSnapshot? = dbTxBlocking {
        orderRepository.findItemById(orderItemId)?.toOrderItemSnapshot()
    }

    override fun getOrderItems(orderNo: String): List<OrderItemSnapshot> = dbTxBlocking {
        orderRepository.findItemsByOrderNo(orderNo).map { it.toOrderItemSnapshot() }
    }

    override fun canApplyAfterSale(orderNo: String, orderItemId: Long, type: Int): AfterSaleEligibility = dbTxBlocking {
        val order = orderRepository.findOrderByNo(orderNo)
            ?: return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "订单不存在")
        val item = orderRepository.findItemById(orderItemId)
        if (item == null) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "订单商品不存在")
        }
        if (item.orderId != order.id) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "订单商品不存在")
        }
        if (type !in 0..2) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "不支持的售后类型")
        }
        val status = order.orderStatus
        if (status == OrderStatus.AFTER_SALE) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "订单存在处理中的售后")
        }
        if (status == OrderStatus.PENDING_PAY) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "订单未支付，不能申请售后")
        }
        if (status == OrderStatus.CANCELLED) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "订单已取消，不能申请售后")
        }
        if (type == 0) {
            if (status != OrderStatus.PENDING_SHIP && status != OrderStatus.PENDING_RECEIVE) {
                val reason = if (status == OrderStatus.COMPLETED) "订单已完成，请申请退货退款" else "当前订单状态不支持仅退款"
                return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = reason)
            }
        } else {
            if (status == OrderStatus.PENDING_SHIP) {
                return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "待发货订单仅支持仅退款")
            }
            if (status != OrderStatus.PENDING_RECEIVE && status != OrderStatus.COMPLETED) {
                return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "当前订单状态不支持该售后类型")
            }
            if (status == OrderStatus.COMPLETED) {
                val applyDays = settingProvider.getInt("aftersale_apply_days", 7).coerceAtLeast(0)
                val base = order.finishedAt ?: order.receivedAt ?: order.createdAt
                if (TimeUtils.now().isAfter(base.plusDays(applyDays.toLong()))) {
                    return@dbTxBlocking AfterSaleEligibility(
                        allowed = false,
                        reason = "订单已完成超过售后申请期限，售后资格已过期",
                    )
                }
            }
        }
        val maxQty = item.quantity - item.refundedQty
        if (maxQty <= 0) {
            return@dbTxBlocking AfterSaleEligibility(allowed = false, reason = "该商品已全额退款")
        }
        val maxAmount = Money.positiveOrZero(item.payAmount.subtract(item.refundedAmount))
        AfterSaleEligibility(allowed = true, reason = "", maxQty = maxQty, maxAmount = maxAmount)
    }

    override fun markAfterSaleInProgress(orderNo: String, afterSaleNo: String): Boolean = dbTxBlocking {
        val order = orderRepository.findOrderByNo(orderNo) ?: return@dbTxBlocking false
        val reasonText = "售后单：$afterSaleNo".take(255)
        when (order.orderStatus) {
            OrderStatus.AFTER_SALE -> true
            OrderStatus.COMPLETED -> {
                val rows = OmsOrderTable.updateAudited({
                    (OmsOrderTable.id eq order.id) and
                        (OmsOrderTable.orderStatus eq OrderStatus.COMPLETED.toShort()) and
                        OmsOrderTable.notDeleted()
                }) {
                    it[OmsOrderTable.orderStatus] = OrderStatus.AFTER_SALE.toShort()
                }
                if (rows == 0) return@dbTxBlocking false
                orderRepository.insertStatusLog(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    fromStatus = OrderStatus.COMPLETED,
                    toStatus = OrderStatus.AFTER_SALE,
                    action = "申请售后",
                    operatorType = OperatorTypes.USER,
                    operatorId = order.userId,
                    operatorName = "会员",
                    reason = reasonText,
                )
                true
            }
            OrderStatus.PENDING_SHIP, OrderStatus.PENDING_RECEIVE -> {
                orderRepository.insertStatusLog(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    fromStatus = order.orderStatus,
                    toStatus = order.orderStatus,
                    action = "申请售后",
                    operatorType = OperatorTypes.USER,
                    operatorId = order.userId,
                    operatorName = "会员",
                    reason = reasonText,
                )
                true
            }
            else -> false
        }
    }

    override fun cancelAfterSale(orderNo: String, afterSaleNo: String): Boolean = dbTxBlocking {
        val order = orderRepository.findOrderByNo(orderNo) ?: return@dbTxBlocking false
        if (order.orderStatus != OrderStatus.AFTER_SALE) return@dbTxBlocking true
        val rows = OmsOrderTable.updateAudited({
            (OmsOrderTable.id eq order.id) and
                (OmsOrderTable.orderStatus eq OrderStatus.AFTER_SALE.toShort()) and
                OmsOrderTable.notDeleted()
        }) {
            it[OmsOrderTable.orderStatus] = OrderStatus.COMPLETED.toShort()
        }
        if (rows > 0) {
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.AFTER_SALE,
                toStatus = OrderStatus.COMPLETED,
                action = "售后关闭",
                operatorType = OperatorTypes.SYSTEM,
                operatorId = 0L,
                operatorName = "系统",
                reason = "售后单：$afterSaleNo".take(255),
            )
        }
        true
    }

    override fun completeAfterSale(
        orderNo: String,
        orderItemId: Long,
        afterSaleNo: String,
        type: Int,
        refundQty: Int,
        refundAmount: BigDecimal,
        fullyCancelOrder: Boolean,
    ): Boolean {
        repeat(3) {
            val ok = try {
                dbTxBlocking {
                    completeOnce(orderNo, orderItemId, afterSaleNo, type, refundQty, refundAmount, fullyCancelOrder)
                }
            } catch (e: RetryTransactionException) {
                null
            }
            if (ok != null) return ok
        }
        return false
    }

    private class RetryTransactionException : RuntimeException("order state changed concurrently, retry")

    private fun completeOnce(
        orderNo: String,
        orderItemId: Long,
        afterSaleNo: String,
        type: Int,
        refundQty: Int,
        refundAmount: BigDecimal,
        fullyCancelOrder: Boolean,
    ): Boolean {
        val order = orderRepository.findOrderByNo(orderNo) ?: return false
        val item = orderRepository.findItemById(orderItemId) ?: return false
        if (item.orderId != order.id) return false
        val now = TimeUtils.now()

        val safeRefundQty = refundQty.coerceAtLeast(0)
        val safeRefundAmount = Money.positiveOrZero(refundAmount)
        val nextItemQty = minOf(item.refundedQty + safeRefundQty, item.quantity)
        val nextItemAmount = Money.of(item.refundedAmount.add(safeRefundAmount)).min(item.payAmount).let {
            if (it.signum() < 0) Money.ZERO else Money.of(it)
        }
        val itemRows = OmsOrderItemTable.updateOptimistic(item.id, item.version) {
            it[OmsOrderItemTable.refundedQty] = nextItemQty
            it[OmsOrderItemTable.refundedAmount] = nextItemAmount
        }
        // 必须抛异常触发事务回滚，避免重试时重复累加明细退款
        if (itemRows == 0) throw RetryTransactionException()

        val allItems = orderRepository.findItemsByOrderId(order.id)
        val allRefunded = allItems.isNotEmpty() && allItems.all { it.refundedQty >= it.quantity }
        val nextRefundedAmount = Money.of(order.refundedAmount.add(safeRefundAmount)).min(order.payAmount).let {
            if (it.signum() < 0) Money.ZERO else Money.of(it)
        }
        var nextPayStatus = order.payStatus
        val exchangeNoRefund = type == 2 && safeRefundAmount.signum() == 0
        if (!exchangeNoRefund) {
            nextPayStatus = when {
                order.payAmount.signum() > 0 && nextRefundedAmount >= order.payAmount -> PayStatus.REFUNDED
                nextRefundedAmount.signum() > 0 -> PayStatus.PARTIAL_REFUNDED
                else -> order.payStatus
            }
        }

        val oldStatus = order.orderStatus
        var nextStatus = oldStatus
        var nextDeliveryStatus = order.deliveryStatus
        var nextReceivedAt = order.receivedAt
        var nextFinishedAt = order.finishedAt
        var nextCancelledAt = order.cancelledAt
        var nextClosedBy = order.closedBy
        var nextCancelReason = order.cancelReason

        val shouldCancel = type == 0 && oldStatus == OrderStatus.PENDING_SHIP && (allRefunded || fullyCancelOrder)
        when {
            shouldCancel -> {
                nextStatus = OrderStatus.CANCELLED
                nextCancelledAt = now
                nextClosedBy = 2
                nextCancelReason = "售后全额退款"
            }
            oldStatus == OrderStatus.AFTER_SALE -> {
                nextStatus = OrderStatus.COMPLETED
            }
            type == 1 && oldStatus == OrderStatus.PENDING_RECEIVE -> {
                nextStatus = OrderStatus.COMPLETED
                nextDeliveryStatus = DeliveryStatus.RECEIVED
                nextReceivedAt = now
                nextFinishedAt = now
            }
        }

        val orderRows = OmsOrderTable.updateAudited({
            (OmsOrderTable.id eq order.id) and
                (OmsOrderTable.orderStatus eq oldStatus.toShort()) and
                (OmsOrderTable.version eq order.version) and
                OmsOrderTable.notDeleted()
        }) {
            it[OmsOrderTable.refundedAmount] = nextRefundedAmount
            it[OmsOrderTable.payStatus] = nextPayStatus.toShort()
            if (nextStatus != oldStatus) it[OmsOrderTable.orderStatus] = nextStatus.toShort()
            if (nextDeliveryStatus != order.deliveryStatus) it[OmsOrderTable.deliveryStatus] = nextDeliveryStatus.toShort()
            if (nextReceivedAt != order.receivedAt) it[OmsOrderTable.receivedAt] = nextReceivedAt
            if (nextFinishedAt != order.finishedAt) it[OmsOrderTable.finishedAt] = nextFinishedAt
            if (nextCancelledAt != order.cancelledAt) it[OmsOrderTable.cancelledAt] = nextCancelledAt
            if (nextClosedBy != order.closedBy) it[OmsOrderTable.closedBy] = nextClosedBy.toShort()
            if (nextCancelReason != order.cancelReason) it[OmsOrderTable.cancelReason] = nextCancelReason
        }
        if (orderRows == 0) throw RetryTransactionException()

        orderRepository.insertStatusLog(
            orderId = order.id,
            orderNo = order.orderNo,
            fromStatus = oldStatus,
            toStatus = nextStatus,
            action = "售后完成",
            operatorType = OperatorTypes.SYSTEM,
            operatorId = 0L,
            operatorName = "系统",
            reason = "售后单：$afterSaleNo".take(255),
        )
        return true
    }

    override fun markItemReviewed(orderItemId: Long): Boolean = dbTxBlocking {
        val item = orderRepository.findItemById(orderItemId) ?: return@dbTxBlocking false
        if (item.reviewed) return@dbTxBlocking false
        val rows = OmsOrderItemTable.updateAudited({
            (OmsOrderItemTable.id eq item.id) and
                (OmsOrderItemTable.reviewed eq 0.toShort()) and
                OmsOrderItemTable.notDeleted()
        }) {
            it[OmsOrderItemTable.reviewed] = 1.toShort()
        }
        rows > 0
    }
}
