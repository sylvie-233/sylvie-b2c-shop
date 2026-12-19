package com.sylvie.shop.order.application

import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.order.domain.OrderStatus
import com.sylvie.shop.order.domain.PayStatus
import com.sylvie.shop.order.domain.parseSpecValues
import com.sylvie.shop.order.infrastructure.OrderDeliveryRecord
import com.sylvie.shop.order.infrastructure.OrderExtraRecord
import com.sylvie.shop.order.infrastructure.OrderItemRecord
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.order.infrastructure.OrderStatusLogRecord
import com.sylvie.shop.payment.api.InvoiceSnapshot
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.PaymentSnapshot
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.dbQuery
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.slf4j.LoggerFactory

data class OrderBundle(
    val extras: Map<Long, OrderExtraRecord>,
    val itemsByOrderId: Map<Long, List<OrderItemRecord>>,
    val latestDeliveries: Map<String, OrderDeliveryRecord>,
)

/** 订单聚合装配：把订单主表、扩展、明细、流水、物流与支付/发票快照拼装为接口 DTO。 */
class OrderAssembler(
    private val orderRepository: OrderRepository,
    private val paymentApi: PaymentApi,
    private val memberQuery: MemberQuery,
    private val settingProvider: SettingProvider,
) {
    private val log = LoggerFactory.getLogger(OrderAssembler::class.java)

    private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    suspend fun loadBundle(orders: List<OrderRecord>): OrderBundle {
        if (orders.isEmpty()) return OrderBundle(emptyMap(), emptyMap(), emptyMap())
        val orderIds = orders.map { it.id }
        val orderNos = orders.map { it.orderNo }
        return dbQuery {
            val extras = orderRepository.findExtrasByOrderIds(orderIds)
            val items = orderRepository.findItemsByOrderIds(orderIds).groupBy { it.orderId }
            val deliveries = orderRepository.findLatestDeliveriesByOrderNos(orderNos)
            OrderBundle(extras, items, deliveries)
        }
    }

    suspend fun toDetail(order: OrderRecord): OrderDetailDto {
        val (extra, items, logs, deliveries) = dbQuery {
            val e = orderRepository.findExtraByOrderId(order.id)
            val i = orderRepository.findItemsByOrderId(order.id)
            val l = orderRepository.findLogsByOrderId(order.id)
            val d = orderRepository.findDeliveriesByOrderNo(order.orderNo)
            Bundle4(e, i, l, d)
        }
        val payment = loadPayment(order.orderNo)
        val invoice = loadInvoice(order.orderNo)
        return OrderDetailDto(
            orderNo = order.orderNo,
            orderStatus = order.orderStatus,
            payStatus = order.payStatus,
            deliveryStatus = order.deliveryStatus,
            goodsAmount = Money.format(order.goodsAmount),
            freightAmount = Money.format(order.freightAmount),
            couponAmount = Money.format(order.couponAmount),
            pointAmount = Money.format(order.pointAmount),
            discountAmount = Money.format(order.discountAmount),
            payAmount = Money.format(order.payAmount),
            refundedAmount = Money.format(order.refundedAmount),
            pointsUsed = order.pointsUsed,
            payMethod = order.payMethod,
            source = order.source,
            payDeadline = TimeUtils.formatIso(order.payDeadline),
            createdAt = TimeUtils.formatIsoRequired(order.createdAt),
            paidAt = TimeUtils.formatIso(order.paidAt),
            deliveredAt = TimeUtils.formatIso(order.deliveredAt),
            receivedAt = TimeUtils.formatIso(order.receivedAt),
            finishedAt = TimeUtils.formatIso(order.finishedAt),
            cancelledAt = TimeUtils.formatIso(order.cancelledAt),
            cancelReason = order.cancelReason,
            autoConfirmAt = TimeUtils.formatIso(order.autoConfirmAt),
            extendCount = order.extendCount,
            receiver = toReceiver(extra),
            buyerRemark = extra?.buyerRemark ?: "",
            invoiceType = order.invoiceType,
            items = items.map { toItemDetail(it) },
            statusLogs = logs.map { toStatusLog(it) },
            deliveries = deliveries.map { toDelivery(it) },
            payment = payment,
            invoice = invoice,
        )
    }

    suspend fun toAdminDetail(order: OrderRecord): AdminOrderDetailDto {
        val (extra, items, logs, deliveries) = dbQuery {
            val e = orderRepository.findExtraByOrderId(order.id)
            val i = orderRepository.findItemsByOrderId(order.id)
            val l = orderRepository.findLogsByOrderId(order.id)
            val d = orderRepository.findDeliveriesByOrderNo(order.orderNo)
            Bundle4(e, i, l, d)
        }
        val memberNickname = try {
            io { memberQuery.getMember(order.userId)?.nickname }
        } catch (e: Exception) {
            log.warn("查询订单会员昵称失败 userId={}: {}", order.userId, e.message)
            null
        }
        val payment = loadPayment(order.orderNo)
        val invoice = loadInvoice(order.orderNo)
        return AdminOrderDetailDto(
            orderNo = order.orderNo,
            orderStatus = order.orderStatus,
            payStatus = order.payStatus,
            deliveryStatus = order.deliveryStatus,
            goodsAmount = Money.format(order.goodsAmount),
            freightAmount = Money.format(order.freightAmount),
            couponAmount = Money.format(order.couponAmount),
            pointAmount = Money.format(order.pointAmount),
            discountAmount = Money.format(order.discountAmount),
            payAmount = Money.format(order.payAmount),
            refundedAmount = Money.format(order.refundedAmount),
            costAmount = Money.format(order.costAmount),
            pointsUsed = order.pointsUsed,
            payMethod = order.payMethod,
            source = order.source,
            payDeadline = TimeUtils.formatIso(order.payDeadline),
            createdAt = TimeUtils.formatIsoRequired(order.createdAt),
            paidAt = TimeUtils.formatIso(order.paidAt),
            deliveredAt = TimeUtils.formatIso(order.deliveredAt),
            receivedAt = TimeUtils.formatIso(order.receivedAt),
            finishedAt = TimeUtils.formatIso(order.finishedAt),
            cancelledAt = TimeUtils.formatIso(order.cancelledAt),
            cancelReason = order.cancelReason,
            autoConfirmAt = TimeUtils.formatIso(order.autoConfirmAt),
            extendCount = order.extendCount,
            userId = order.userId,
            memberNickname = memberNickname,
            receiver = toReceiver(extra),
            buyerRemark = extra?.buyerRemark ?: "",
            adminRemark = extra?.adminRemark ?: "",
            invoiceType = order.invoiceType,
            items = items.map { toItemDetail(it) },
            statusLogs = logs.map { toStatusLog(it) },
            deliveries = deliveries.map { toDelivery(it) },
            payment = payment,
            invoice = invoice,
        )
    }

    suspend fun toAdminItems(orders: List<OrderRecord>): List<AdminOrderItemDto> {
        if (orders.isEmpty()) return emptyList()
        val bundle = loadBundle(orders)
        return orders.map { order ->
            val extra = bundle.extras[order.id]
            val items = bundle.itemsByOrderId[order.id].orEmpty()
            val delivery = bundle.latestDeliveries[order.orderNo]
            toAdminItem(order, extra, items, delivery)
        }
    }

    suspend fun toPortalListItems(orders: List<OrderRecord>): List<OrderListItemDto> {
        if (orders.isEmpty()) return emptyList()
        val bundle = loadBundle(orders)
        val applyDays = settingProvider.getInt("aftersale_apply_days", 7)
        return orders.map { order ->
            val items = bundle.itemsByOrderId[order.id].orEmpty()
            val totalQuantity = items.sumOf { it.quantity }
            val goods = items.map { item ->
                OrderListGoodsDto(
                    productId = item.productId,
                    skuId = item.skuId,
                    productName = item.productName,
                    skuName = item.skuName,
                    imageUrl = item.imageUrl,
                    price = Money.format(item.price),
                    quantity = item.quantity,
                )
            }
            OrderListItemDto(
                orderNo = order.orderNo,
                orderStatus = order.orderStatus,
                payStatus = order.payStatus,
                deliveryStatus = order.deliveryStatus,
                payAmount = Money.format(order.payAmount),
                goodsAmount = Money.format(order.goodsAmount),
                freightAmount = Money.format(order.freightAmount),
                createdAt = TimeUtils.formatIsoRequired(order.createdAt),
                payDeadline = TimeUtils.formatIso(order.payDeadline),
                paidAt = TimeUtils.formatIso(order.paidAt),
                cancelReason = order.cancelReason,
                items = goods,
                totalQuantity = totalQuantity,
                actions = OrderActionDto(
                    canCancel = order.orderStatus == OrderStatus.PENDING_PAY && order.payStatus == PayStatus.UNPAID,
                    canConfirm = order.orderStatus == OrderStatus.PENDING_RECEIVE,
                    canExtend = order.orderStatus == OrderStatus.PENDING_RECEIVE && order.extendCount == 0,
                    canAfterSale = canAfterSale(order, items, applyDays),
                    canRebuy = items.isNotEmpty(),
                ),
            )
        }
    }

    fun toAdminItem(
        order: OrderRecord,
        extra: OrderExtraRecord?,
        items: List<OrderItemRecord>,
        delivery: OrderDeliveryRecord?,
    ): AdminOrderItemDto {
        val totalQuantity = items.sumOf { it.quantity }
        val first = items.firstOrNull()?.productName ?: ""
        val summary = when {
            first.isEmpty() -> ""
            totalQuantity > 1 -> "$first 等${totalQuantity}件"
            else -> first
        }
        return AdminOrderItemDto(
            id = order.id,
            orderNo = order.orderNo,
            userId = order.userId,
            receiverName = extra?.receiverName ?: "",
            receiverPhone = extra?.receiverPhone ?: "",
            orderStatus = order.orderStatus,
            payStatus = order.payStatus,
            deliveryStatus = order.deliveryStatus,
            payMethod = order.payMethod,
            source = order.source,
            goodsAmount = Money.format(order.goodsAmount),
            freightAmount = Money.format(order.freightAmount),
            payAmount = Money.format(order.payAmount),
            refundedAmount = Money.format(order.refundedAmount),
            itemCount = totalQuantity,
            productSummary = summary,
            createdAt = TimeUtils.formatIsoRequired(order.createdAt),
            paidAt = TimeUtils.formatIso(order.paidAt),
            deliveredAt = TimeUtils.formatIso(order.deliveredAt),
            trackingNo = delivery?.trackingNo ?: "",
        )
    }

    private fun canAfterSale(order: OrderRecord, items: List<OrderItemRecord>, applyDays: Int): Boolean {
        if (items.isEmpty()) return false
        if (items.none { it.refundedQty < it.quantity }) return false
        return when (order.orderStatus) {
            OrderStatus.PENDING_SHIP, OrderStatus.PENDING_RECEIVE -> true
            OrderStatus.COMPLETED -> {
                val base = order.finishedAt ?: order.receivedAt ?: order.createdAt
                !TimeUtils.now().isAfter(base.plusDays(applyDays.coerceAtLeast(0).toLong()))
            }
            else -> false
        }
    }

    private fun toReceiver(extra: OrderExtraRecord?): ReceiverDto = ReceiverDto(
        name = extra?.receiverName ?: "",
        phone = extra?.receiverPhone ?: "",
        province = extra?.receiverProvince ?: "",
        city = extra?.receiverCity ?: "",
        district = extra?.receiverDistrict ?: "",
        address = extra?.receiverAddress ?: "",
        postalCode = extra?.receiverPostalCode ?: "",
    )

    private fun toItemDetail(item: OrderItemRecord): OrderItemDetailDto = OrderItemDetailDto(
        id = item.id,
        productId = item.productId,
        skuId = item.skuId,
        productName = item.productName,
        skuName = item.skuName,
        specValues = parseSpecValues(item.specValuesJson),
        imageUrl = item.imageUrl,
        price = Money.format(item.price),
        originalPrice = Money.format(item.originalPrice),
        quantity = item.quantity,
        goodsAmount = Money.format(item.goodsAmount),
        couponAmount = Money.format(item.couponAmount),
        pointAmount = Money.format(item.pointAmount),
        payAmount = Money.format(item.payAmount),
        refundedQty = item.refundedQty,
        refundedAmount = Money.format(item.refundedAmount),
        reviewed = item.reviewed,
        activityId = item.activityId.takeIf { it > 0L },
    )

    private fun toStatusLog(log: OrderStatusLogRecord): OrderStatusLogDto = OrderStatusLogDto(
        fromStatus = log.fromStatus,
        toStatus = log.toStatus,
        action = log.action,
        operatorType = log.operatorType,
        operatorName = log.operatorName,
        reason = log.reason,
        createdAt = TimeUtils.formatIsoRequired(log.createdAt),
    )

    private fun toDelivery(delivery: OrderDeliveryRecord): DeliveryDto = DeliveryDto(
        id = delivery.id,
        companyCode = delivery.expressCompanyCode,
        companyName = delivery.expressCompanyName,
        trackingNo = delivery.trackingNo,
        deliveredAt = TimeUtils.formatIso(delivery.deliveredAt),
        remark = delivery.remark,
        modifyReason = delivery.modifyReason,
        modifiedAt = TimeUtils.formatIso(delivery.modifiedAt),
    )

    private suspend fun loadPayment(orderNo: String): PaymentSnapshotDto? {
        val payment = try {
            io { paymentApi.getPaymentByOrder(orderNo) }
        } catch (e: Exception) {
            log.warn("查询订单支付单失败 orderNo={}: {}", orderNo, e.message)
            null
        }
        return payment?.let { toPaymentDto(it) }
    }

    private suspend fun loadInvoice(orderNo: String): InvoiceDto? {
        val invoice = try {
            io { paymentApi.getInvoiceByOrder(orderNo) }
        } catch (e: Exception) {
            log.warn("查询订单发票失败 orderNo={}: {}", orderNo, e.message)
            null
        }
        return invoice?.let { toInvoiceDto(it) }
    }

    private fun toPaymentDto(p: PaymentSnapshot): PaymentSnapshotDto = PaymentSnapshotDto(
        id = p.id,
        paymentNo = p.paymentNo,
        orderId = p.orderId,
        orderNo = p.orderNo,
        userId = p.userId,
        channel = p.channel,
        tradeType = p.tradeType,
        amount = Money.format(p.amount),
        status = p.status,
        refundedAmount = Money.format(p.refundedAmount),
        transactionNo = p.transactionNo,
        payUrl = p.payUrl,
        provider = p.provider,
        paidAt = TimeUtils.formatIso(p.paidAt),
        expireAt = TimeUtils.formatIso(p.expireAt),
        createdAt = TimeUtils.formatIsoRequired(p.createdAt),
    )

    fun toInvoiceDto(i: InvoiceSnapshot): InvoiceDto = InvoiceDto(
        id = i.id,
        invoiceNo = i.invoiceNo,
        orderId = i.orderId,
        orderNo = i.orderNo,
        userId = i.userId,
        type = i.type,
        title = i.title,
        taxNo = i.taxNo,
        email = i.email,
        amount = Money.format(i.amount),
        content = i.content,
        status = i.status,
        invoicedAt = TimeUtils.formatIso(i.invoicedAt),
        redFlushedAt = TimeUtils.formatIso(i.redFlushedAt),
        remark = i.remark,
        createdAt = TimeUtils.formatIsoRequired(i.createdAt),
    )

    private data class Bundle4(
        val extra: OrderExtraRecord?,
        val items: List<OrderItemRecord>,
        val logs: List<OrderStatusLogRecord>,
        val deliveries: List<OrderDeliveryRecord>,
    )
}
