package com.sylvie.shop.client.order.domain

import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.CouponOption
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.OrderItemDetailDto
import com.sylvie.shop.client.contract.model.OrderListItemDto
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.time.TimeUtils
import kotlinx.datetime.Instant

object OrderStatus {
    const val PENDING_PAY = 0
    const val PENDING_DELIVER = 1
    const val PENDING_RECEIVE = 2
    const val COMPLETED = 3
    const val CANCELLED = 4
    const val AFTER_SALE = 5
}

object AfterSaleStatus {
    const val PENDING_AUDIT = 0
    const val PENDING_RETURN = 1
    const val PENDING_RECEIVE = 2
    const val REFUNDING = 3
    const val EXCHANGE_DELIVERING = 4
    const val COMPLETED = 5
    const val REJECTED = 6
    const val CLOSED = 7

    val ACTIVE = setOf(0, 1, 2, 3, 4)
}

object AfterSaleType {
    const val REFUND_ONLY = 0
    const val RETURN_REFUND = 1
    const val EXCHANGE = 2
}

object OrderLabels {
    fun orderStatus(status: Int): String = when (status) {
        0 -> "待付款"
        1 -> "待发货"
        2 -> "待收货"
        3 -> "已完成"
        4 -> "已取消"
        5 -> "售后中"
        else -> "未知状态"
    }


    fun payStatusText(status: Int): String = when (status) {
        0 -> "未支付"
        1 -> "已支付"
        2 -> "已全额退款"
        3 -> "部分退款"
        else -> "未知"
    }

    fun deliveryStatusText(status: Int): String = when (status) {
        0 -> "未发货"
        1 -> "已发货"
        2 -> "已签收"
        else -> "未知"
    }

    fun payMethodText(method: Int): String = when (method) {
        0 -> "未支付"
        1 -> "微信支付"
        2 -> "支付宝"
        else -> "其他方式"
    }

    fun orderSourceText(source: Int): String = when (source) {
        0 -> "PC 商城"
        1 -> "H5 商城"
        2 -> "微信小程序"
        3 -> "Android 客户端"
        4 -> "Windows 桌面端"
        else -> "其他来源"
    }

    fun invoiceStatusText(status: Int): String = when (status) {
        0 -> "待开票"
        1 -> "已开票"
        2 -> "已红冲"
        else -> "未知"
    }

    fun invoiceTypeText(type: Int): String = when (type) {
        1 -> "个人"
        2 -> "企业"
        else -> "未选择"
    }

    fun afterSaleStatus(status: Int): String = when (status) {
        0 -> "待审核"
        1 -> "待寄回"
        2 -> "待收货"
        3 -> "退款中"
        4 -> "换货发货"
        5 -> "已完成"
        6 -> "已拒绝"
        7 -> "已关闭"
        else -> "未知状态"
    }


    fun afterSaleType(type: Int): String = when (type) {
        0 -> "仅退款"
        1 -> "退货退款"
        2 -> "换货"
        else -> "售后"
    }

    fun aftersaleActionText(action: String): String = when (action) {
        "apply" -> "提交售后申请"
        "audit" -> "客服审核"
        "cancel" -> "取消售后"
        "ship_back" -> "寄回商品"
        "receive" -> "商家收货"
        "refund" -> "完成退款"
        "exchange_deliver" -> "换货发货"
        "reject" -> "审核拒绝"
        "appeal" -> "发起申诉"
        "close" -> "关闭售后"
        "finish" -> "售后完成"
        else -> action.ifBlank { "状态更新" }
    }

    fun orderActionText(action: String): String = when (action) {
        "create" -> "提交订单"
        "pay" -> "支付成功"
        "cancel" -> "取消订单"
        "deliver" -> "商家发货"
        "confirm" -> "确认收货"
        "extend" -> "延长收货"
        "close" -> "订单关闭"
        "invoice" -> "申请发票"
        else -> action.ifBlank { "状态更新" }
    }

    val AFTER_SALE_REASONS: List<Pair<String, String>> = listOf(
        "不想要了" to "不想要了",
        "拍错了" to "拍错了",
        "质量问题" to "质量问题",
        "少件漏发" to "少件漏发",
        "发错货" to "发错货",
        "其他" to "其他",
    )
}

object OrderRules {
    private const val AFTER_SALE_DAYS = 7L
    private const val REVIEW_DAYS = 15L
    private val DAY_MILLIS = 24L * 60 * 60 * 1000

    fun isOrderNotFound(error: AppError): Boolean =
        error is AppError.Api && (error.httpStatus == 404 || error.code == 40001 || error.code == 40005)

    fun isAfterSaleNotFound(error: AppError): Boolean =
        error is AppError.Api && (error.httpStatus == 404 || error.code == 60001 || error.code == 60005)

    fun withinDays(iso: String?, days: Long, now: Instant = TimeUtils.now()): Boolean {
        val instant = TimeUtils.parse(iso) ?: return false
        return (now - instant).inWholeMilliseconds in 0..(days * DAY_MILLIS)
    }

    fun canCancel(order: OrderDetailDto): Boolean =
        order.orderStatus == OrderStatus.PENDING_PAY && order.payStatus == 0

    fun canPay(order: OrderDetailDto): Boolean = order.orderStatus == OrderStatus.PENDING_PAY

    fun canConfirm(order: OrderDetailDto): Boolean = order.orderStatus == OrderStatus.PENDING_RECEIVE

    fun canExtend(order: OrderDetailDto): Boolean =
        order.orderStatus == OrderStatus.PENDING_RECEIVE && order.extendCount == 0

    fun canRebuy(order: OrderDetailDto): Boolean =
        order.items.isNotEmpty() && order.orderStatus in setOf(OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.AFTER_SALE)

    fun canApplyAfterSaleForOrder(order: OrderDetailDto): Boolean {
        val eligibleStatus = when (order.orderStatus) {
            OrderStatus.PENDING_DELIVER, OrderStatus.PENDING_RECEIVE -> true
            OrderStatus.COMPLETED -> withinDays(order.finishedAt, AFTER_SALE_DAYS)
            else -> false
        }
        return eligibleStatus && order.items.any { it.refundedQty < it.quantity }
    }

    fun activeAfterSalesForItem(
        orderNo: String,
        itemId: Long,
        related: List<AfterSaleListItemDto>,
    ): List<AfterSaleListItemDto> = related.filter { it.orderNo == orderNo && it.orderItemId == itemId }

    fun canApplyAfterSaleForItem(
        order: OrderDetailDto,
        item: OrderItemDetailDto,
        related: List<AfterSaleListItemDto>,
    ): Boolean {
        if (!canApplyAfterSaleForOrder(order)) return false
        if (item.refundedQty >= item.quantity) return false
        val records = activeAfterSalesForItem(order.orderNo, item.id, related)
        if (records.size >= 2) return false
        if (records.any { it.status in AfterSaleStatus.ACTIVE }) return false
        return true
    }

    fun activeAfterSaleForItem(
        orderNo: String,
        itemId: Long,
        related: List<AfterSaleListItemDto>,
    ): AfterSaleListItemDto? = related.firstOrNull {
        it.orderNo == orderNo && it.orderItemId == itemId && it.status in AfterSaleStatus.ACTIVE
    }

    fun canReviewItem(order: OrderDetailDto, item: OrderItemDetailDto): Boolean {
        if (order.orderStatus != OrderStatus.COMPLETED) return false
        if (item.reviewed) return false
        if (item.refundedQty >= item.quantity) return false
        return withinDays(order.finishedAt, REVIEW_DAYS)
    }

    fun canApplyInvoice(order: OrderDetailDto): Boolean =
        order.orderStatus == OrderStatus.COMPLETED && order.payStatus in setOf(1, 3) && order.invoice == null

    /** 商品完成后 7 天内且未超过单件可退数量时可申请售后；用于申请页商品候选校验。 */
    fun eligibleAfterSaleItems(order: OrderDetailDto): List<OrderItemDetailDto> {
        if (!canApplyAfterSaleForOrder(order)) return emptyList()
        return order.items.filter { it.refundedQty < it.quantity }
    }

    fun afterSaleTypesForOrder(order: OrderDetailDto): List<Int> = when (order.orderStatus) {
        OrderStatus.PENDING_DELIVER -> listOf(AfterSaleType.REFUND_ONLY)
        OrderStatus.PENDING_RECEIVE -> listOf(AfterSaleType.REFUND_ONLY, AfterSaleType.RETURN_REFUND, AfterSaleType.EXCHANGE)
        OrderStatus.COMPLETED -> if (withinDays(order.finishedAt, AFTER_SALE_DAYS)) {
            listOf(AfterSaleType.RETURN_REFUND, AfterSaleType.EXCHANGE)
        } else {
            emptyList()
        }
        else -> emptyList()
    }

    fun suggestedRefundAmount(
        order: OrderDetailDto,
        item: OrderItemDetailDto,
        quantity: Int,
    ): String {
        val maxCents = (com.sylvie.shop.client.core.money.Money.parseCents(item.payAmount) -
            com.sylvie.shop.client.core.money.Money.parseCents(item.refundedAmount))
        if (maxCents <= 0L) return "0.00"
        val perUnit = com.sylvie.shop.client.core.money.Money.parseCents(item.payAmount) / item.quantity.coerceAtLeast(1)
        val suggested = (perUnit * quantity).coerceAtMost(maxCents)
        return com.sylvie.shop.client.core.money.Money.plain(suggested)
    }
}
