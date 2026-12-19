package com.sylvie.shop.order.application

import com.sylvie.shop.cart.api.CartApi
import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.inventory.api.ReserveItem
import com.sylvie.shop.marketing.api.ActivityReserveItem
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.order.api.OrderCancelledEvent
import com.sylvie.shop.order.api.OrderCompletedEvent
import com.sylvie.shop.order.api.OrderSubmittedEvent
import com.sylvie.shop.order.domain.DeliveryStatus
import com.sylvie.shop.order.domain.OperatorTypes
import com.sylvie.shop.order.domain.OrderStatus
import com.sylvie.shop.order.domain.PayStatus
import com.sylvie.shop.order.domain.encodeSpecValues
import com.sylvie.shop.order.infrastructure.OmsOrderExtraTable
import com.sylvie.shop.order.infrastructure.OmsOrderIdempotencyTable
import com.sylvie.shop.order.infrastructure.OmsOrderItemTable
import com.sylvie.shop.order.infrastructure.OmsOrderTable
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.payment.api.InvoiceApplyCommand
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.mq.EventPayloads
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.mq.Topics
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.support.LogisticsProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.slf4j.LoggerFactory
import java.math.BigDecimal
import java.math.RoundingMode
import java.security.MessageDigest

/** 前台订单用例：下单、列表、详情、取消、确认收货、延长收货、物流、再次购买、发票。 */
class OrderPortalService(
    private val orderRepository: OrderRepository,
    private val checkoutService: CheckoutService,
    private val orderAssembler: OrderAssembler,
    private val orderCompensator: OrderCompensator,
    private val cartApi: CartApi,
    private val memberQuery: MemberQuery,
    private val marketingQuery: MarketingQuery,
    private val inventoryCommand: InventoryCommand,
    private val paymentApi: PaymentApi,
    private val eventPublisher: EventPublisher,
    private val bizNoGenerator: com.sylvie.shop.platform.common.BizNoGenerator,
    private val settingProvider: SettingProvider,
    private val logisticsProvider: LogisticsProvider,
    private val cacheClient: CacheClient?,
) {
    private val log = LoggerFactory.getLogger(OrderPortalService::class.java)
    private val emailRegex = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")

    private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    // ==================== 下单 ====================

    suspend fun createOrder(
        userId: Long,
        idemKeyHeader: String?,
        req: CreateOrderRequest,
        clientIp: String,
    ): CreateOrderResponse {
        val idemKey = idemKeyHeader?.trim().orEmpty()
        if (idemKey.isEmpty()) paramError("缺少 Idempotency-Key 请求头", "Idempotency-Key")
        if (idemKey.length > 64) paramError("Idempotency-Key 长度不能超过 64", "Idempotency-Key")

        val now = TimeUtils.now()
        // 1. 幂等键查询
        val existingIdem = dbQuery { orderRepository.findIdempotency(userId, idemKey) }
        if (existingIdem != null && existingIdem.expireAt.isAfter(now)) {
            val existingOrder = dbQuery { orderRepository.findOrderByNo(existingIdem.orderNo) }
            if (existingOrder != null) return toCreateResponse(existingOrder, idempotent = true)
        }

        // 2. 请求基础校验与收货地址
        if (req.addressId <= 0L) bizError(ErrorCodes.ADDRESS_REQUIRED, "请选择收货地址")
        val remark = req.remark.trim()
        if (remark.length > 200) paramError("买家备注不能超过 200 字", "remark")
        val source = req.source ?: 0
        if (source !in 0..4) paramError("订单来源不合法", "source")
        val address = io { memberQuery.getAddress(userId, req.addressId) }
            ?: bizError(ErrorCodes.ADDRESS_REQUIRED, "收货地址不存在")
        validateInvoice(req.invoice, emailRequired = false)
        val memberNickname = loadMemberNickname(userId)

        // 3. 构建行、快照、金额（严格校验库存/限购/优惠券/积分等）
        val draft = checkoutService.prepareCreate(userId, req, address)
        if (draft.items.isEmpty()) bizError(ErrorCodes.CART_EMPTY, "请选择要购买的商品")

        val timeoutMinutes = settingProvider.getInt("order_pay_timeout_minutes", 15).let { if (it <= 0) 15 else it }
        val orderTime = TimeUtils.now()
        val payDeadline = orderTime.plusMinutes(timeoutMinutes.toLong())
        val orderNo = generateOrderNo()

        // 5 秒业务防重：同一用户相同提交内容在 5 秒内只生成一笔订单
        val dedupKey = buildDedupKey(userId, draft, req)
        val cache = cacheClient
        if (cache != null) {
            val claimed = runCatching { cache.setIfAbsent(dedupKey, orderNo, 5) }.getOrDefault(true)
            if (!claimed) {
                val cachedOrderNo = runCatching { cache.get(dedupKey) }.getOrNull()
                if (!cachedOrderNo.isNullOrBlank()) {
                    waitForOrder(cachedOrderNo, attempts = 20)?.let { return toCreateResponse(it, idempotent = true) }
                }
                quickCheckIdempotentOrder(userId, idemKey)?.let { return toCreateResponse(it, idempotent = true) }
                bizError(ErrorCodes.CONFLICT, "请勿重复提交订单，请稍后再试")
            }
        }

        var inventoryReserved = false
        var activityReserved = false
        var couponUsed = false
        var pointsDeducted = false
        val couponRecordId = draft.couponRecordId

        try {
            // 5. 预占库存
            val reserveItems = draft.items.map { ReserveItem(it.sku.skuId, it.quantity) }
            val reserve = io { inventoryCommand.reserve(orderNo, reserveItems, timeoutMinutes * 60L + 300) }
            if (!reserve.success) {
                val failItem = draft.items.firstOrNull { it.sku.skuId == reserve.failSkuId }
                val failMsg = if (failItem != null) {
                    "商品「${skuDisplayName(failItem)}」库存不足，仅剩 ${reserve.available} 件"
                } else {
                    reserve.message.ifBlank { "库存不足，请稍后重试" }
                }
                throw BizException(ErrorCodes.STOCK_NOT_ENOUGH, failMsg)
            }
            inventoryReserved = true

            // 活动库存预占
            val activityItems = draft.items.filter { it.activityId > 0L }
                .map { ActivityReserveItem(it.activityId, it.sku.skuId, it.quantity) }
            if (activityItems.isNotEmpty()) {
                val activityOk = io { marketingQuery.reserveActivityStock(orderNo, activityItems) }
                if (!activityOk) throw BizException(ErrorCodes.ACTIVITY_STOCK_NOT_ENOUGH, "活动库存不足，请减少购买数量或稍后再试")
                activityReserved = true
            }

            // 6. 核销优惠券
            if (couponRecordId > 0L) {
                val couponOk = try {
                    io { marketingQuery.useCoupon(couponRecordId, userId, orderNo) }
                } catch (e: Exception) {
                    false
                }
                if (!couponOk) throw BizException(ErrorCodes.COUPON_USED, "优惠券不可用或已被使用")
                couponUsed = true
            }

            // 扣减积分
            if (draft.pointsUsed > 0) {
                val deductResult = try {
                    io { memberQuery.deductPoints(userId, draft.pointsUsed, orderNo, "订单抵扣") }
                } catch (e: Exception) {
                    null
                }
                if (deductResult == null || !deductResult.success) {
                    val msg = deductResult?.message?.takeIf { it.isNotBlank() } ?: "积分不足"
                    throw BizException(ErrorCodes.POINTS_NOT_ENOUGH, msg)
                }
                pointsDeducted = true
            }

            // 7. 落库：订单 + 扩展 + 明细 + 流水 + 幂等 + Outbox 事件（同一事务）
            val idemExpireAt = orderTime.plusMinutes(10)
            val createdAt = dbTx {
                if (existingIdem != null) {
                    val prevIdem = existingIdem
                    val updated = OmsOrderIdempotencyTable.updateAudited({
                        (OmsOrderIdempotencyTable.id eq prevIdem.id) and
                            (OmsOrderIdempotencyTable.expireAt eq prevIdem.expireAt)
                    }) {
                        it[OmsOrderIdempotencyTable.orderNo] = orderNo
                        it[OmsOrderIdempotencyTable.expireAt] = idemExpireAt
                    }
                    if (updated == 0) throw DuplicateIdempotencyException()
                } else {
                    orderRepository.insertIdempotency(userId, idemKey, orderNo, idemExpireAt)
                }

                val invoice = req.invoice
                val orderId = OmsOrderTable.insertAudited {
                    it[OmsOrderTable.orderNo] = orderNo
                    it[OmsOrderTable.userId] = userId
                    it[OmsOrderTable.orderStatus] = OrderStatus.PENDING_PAY.toShort()
                    it[OmsOrderTable.payStatus] = PayStatus.UNPAID.toShort()
                    it[OmsOrderTable.deliveryStatus] = DeliveryStatus.UNSHIPPED.toShort()
                    it[OmsOrderTable.goodsAmount] = draft.goodsAmount
                    it[OmsOrderTable.freightAmount] = draft.freightAmount
                    it[OmsOrderTable.couponAmount] = draft.couponAmount
                    it[OmsOrderTable.pointAmount] = draft.pointAmount
                    it[OmsOrderTable.discountAmount] = draft.discountAmount
                    it[OmsOrderTable.payAmount] = draft.payAmount
                    it[OmsOrderTable.refundedAmount] = Money.ZERO
                    it[OmsOrderTable.costAmount] = draft.costAmount
                    it[OmsOrderTable.couponRecordId] = couponRecordId
                    it[OmsOrderTable.pointsUsed] = draft.pointsUsed
                    it[OmsOrderTable.payMethod] = 0.toShort()
                    it[OmsOrderTable.sourceType] = source.toShort()
                    it[OmsOrderTable.payDeadline] = payDeadline
                    it[OmsOrderTable.paidAt] = null
                    it[OmsOrderTable.deliveredAt] = null
                    it[OmsOrderTable.receivedAt] = null
                    it[OmsOrderTable.finishedAt] = null
                    it[OmsOrderTable.cancelledAt] = null
                    it[OmsOrderTable.autoConfirmAt] = null
                    it[OmsOrderTable.extendCount] = 0.toShort()
                    it[OmsOrderTable.invoiceType] = (invoice?.type ?: 0).toShort()
                    it[OmsOrderTable.invoiceStatus] = 0.toShort()
                    it[OmsOrderTable.closedBy] = 0.toShort()
                    it[OmsOrderTable.clientIp] = clientIp.take(45)
                    it[OmsOrderTable.cancelReason] = ""
                } get OmsOrderTable.id

                OmsOrderExtraTable.insertAudited {
                    it[OmsOrderExtraTable.orderId] = orderId
                    it[OmsOrderExtraTable.orderNo] = orderNo
                    it[OmsOrderExtraTable.receiverName] = address.receiverName.take(32)
                    it[OmsOrderExtraTable.receiverPhone] = address.receiverPhone.take(20)
                    it[OmsOrderExtraTable.receiverProvince] = address.province.take(32)
                    it[OmsOrderExtraTable.receiverCity] = address.city.take(32)
                    it[OmsOrderExtraTable.receiverDistrict] = address.district.take(32)
                    it[OmsOrderExtraTable.receiverAddress] = address.detailAddress.take(255)
                    it[OmsOrderExtraTable.receiverPostalCode] = address.postalCode.take(10)
                    it[OmsOrderExtraTable.buyerRemark] = remark.take(255)
                    it[OmsOrderExtraTable.adminRemark] = ""
                    it[OmsOrderExtraTable.invoiceTitle] = (invoice?.title?.trim() ?: "").take(128)
                    it[OmsOrderExtraTable.invoiceTaxNo] = (invoice?.taxNo?.trim() ?: "").take(32)
                    it[OmsOrderExtraTable.invoiceEmail] = (invoice?.email?.trim() ?: "").take(128)
                }

                draft.items.forEach { item ->
                    val sku = item.sku
                    OmsOrderItemTable.insertAudited {
                        it[OmsOrderItemTable.orderId] = orderId
                        it[OmsOrderItemTable.orderNo] = orderNo
                        it[OmsOrderItemTable.userId] = userId
                        it[OmsOrderItemTable.productId] = sku.productId
                        it[OmsOrderItemTable.skuId] = sku.skuId
                        it[OmsOrderItemTable.productName] = sku.productName.take(128)
                        it[OmsOrderItemTable.skuName] = sku.skuName.take(128)
                        it[OmsOrderItemTable.specValuesJson] = encodeSpecValues(sku.specValues).take(512)
                        it[OmsOrderItemTable.imageUrl] = sku.imageUrl.take(512)
                        it[OmsOrderItemTable.price] = item.unitPrice
                        it[OmsOrderItemTable.originalPrice] = item.originalPrice
                        it[OmsOrderItemTable.quantity] = item.quantity
                        it[OmsOrderItemTable.goodsAmount] = item.goodsAmount
                        it[OmsOrderItemTable.couponAmount] = item.couponAmount
                        it[OmsOrderItemTable.pointAmount] = item.pointAmount
                        it[OmsOrderItemTable.discountAmount] = item.discountAmount
                        it[OmsOrderItemTable.payAmount] = item.payAmount
                        it[OmsOrderItemTable.costPrice] = item.costPrice
                        it[OmsOrderItemTable.refundedQty] = 0
                        it[OmsOrderItemTable.refundedAmount] = Money.ZERO
                        it[OmsOrderItemTable.reviewed] = 0.toShort()
                        it[OmsOrderItemTable.activityId] = item.activityId
                        it[OmsOrderItemTable.activityPrice] = item.activityPrice
                        it[OmsOrderItemTable.categoryId] = sku.categoryId
                        it[OmsOrderItemTable.brandId] = sku.brandId
                    }
                }

                orderRepository.insertStatusLog(
                    orderId = orderId,
                    orderNo = orderNo,
                    fromStatus = 0,
                    toStatus = 0,
                    action = "下单",
                    operatorType = OperatorTypes.USER,
                    operatorId = userId,
                    operatorName = memberNickname,
                    reason = "",
                )

                val createdRow = orderRepository.findOrderById(orderId)
                val createdAtValue = createdRow?.createdAt ?: TimeUtils.now()
                eventPublisher.publish(
                    Topics.ORDER_SUBMITTED,
                    EventPayloads.encode(
                        OrderSubmittedEvent(
                            orderNo = orderNo,
                            userId = userId,
                            payAmount = Money.format(draft.payAmount),
                            createdAt = TimeUtils.formatIsoRequired(createdAtValue),
                        )
                    ),
                )
                createdAtValue
            }

            // 来自购物车的条目下单成功后清理（失败仅告警）
            if (draft.source.fromCart && draft.source.cartItemIds.isNotEmpty()) {
                runCatching { io { cartApi.removeLines(userId, draft.source.cartItemIds) } }
                    .onFailure { log.warn("下单后清理购物车失败 userId={} orderNo={}: {}", userId, orderNo, it.message) }
            }

            return CreateOrderResponse(
                orderNo = orderNo,
                payAmount = Money.format(draft.payAmount),
                payDeadline = TimeUtils.formatIso(payDeadline),
                createdAt = TimeUtils.formatIsoRequired(createdAt),
                idempotent = false,
            )
        } catch (e: Throwable) {
            // 8. 任意步骤失败：按已完成步骤逆序补偿
            if (pointsDeducted) orderCompensator.restorePoints(userId, draft.pointsUsed, orderNo, "下单失败退回积分")
            if (couponUsed) orderCompensator.restoreCoupon(couponRecordId, userId, orderNo)
            if (activityReserved) orderCompensator.releaseActivityStock(orderNo)
            if (inventoryReserved) orderCompensator.releaseInventory(orderNo)
            if (cache != null) {
                runCatching { if (cache.get(dedupKey) == orderNo) cache.delete(dedupKey) }
            }
            if (e is DuplicateIdempotencyException || isDuplicateKey(e)) {
                waitForIdempotentOrder(userId, idemKey, attempts = 20)?.let { return toCreateResponse(it, idempotent = true) }
            } else {
                quickCheckIdempotentOrder(userId, idemKey)?.let { return toCreateResponse(it, idempotent = true) }
            }
            throw e
        }
    }

    // ==================== 查询 ====================

    suspend fun listOrders(userId: Long, status: Int?, query: PageQuery): PageResult<OrderListItemDto> {
        if (status != null && status !in 0..5) paramError("订单状态不合法", "status")
        val (rows, total) = dbQuery {
            orderRepository.queryPortalOrders(userId, status, query.safeSize, query.offset)
        }
        val list = orderAssembler.toPortalListItems(rows)
        return PageResult.of(list, total, query)
    }

    suspend fun counts(userId: Long): OrderCountsResponse {
        val counts = dbQuery { orderRepository.countOrdersByStatusForUser(userId) }
        val map = (0..5).associate { it.toString() to (counts[it] ?: 0L) }
        return OrderCountsResponse(status = map, afterSale = map["5"] ?: 0L)
    }

    suspend fun detail(userId: Long, orderNo: String): OrderDetailDto {
        val order = requireOwnedOrder(userId, orderNo)
        return orderAssembler.toDetail(order)
    }

    // ==================== 状态流转 ====================

    suspend fun cancel(userId: Long, orderNo: String, req: CancelOrderRequest): OrderStatusResponse {
        val order = requireOwnedOrder(userId, orderNo)
        if (order.orderStatus != OrderStatus.PENDING_PAY) {
            bizError(ErrorCodes.ORDER_CANNOT_CANCEL, "当前订单状态不可取消")
        }
        val rawReason = req.reason.trim().take(255)
        val cancelReason = rawReason.ifBlank { "用户取消" }
        val nickname = loadMemberNickname(userId)
        val now = TimeUtils.now()
        val updated = dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_PAY.toShort()) and
                    (OmsOrderTable.payStatus eq PayStatus.UNPAID.toShort()) and
                    OmsOrderTable.notDeleted()
            }) {
                it[OmsOrderTable.orderStatus] = OrderStatus.CANCELLED.toShort()
                it[OmsOrderTable.cancelledAt] = now
                it[OmsOrderTable.closedBy] = 1.toShort()
                it[OmsOrderTable.cancelReason] = cancelReason
            }
            if (rows == 0) return@dbTx false
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.PENDING_PAY,
                toStatus = OrderStatus.CANCELLED,
                action = "用户取消",
                operatorType = OperatorTypes.USER,
                operatorId = userId,
                operatorName = nickname,
                reason = rawReason,
            )
            eventPublisher.publish(
                Topics.ORDER_CANCELLED,
                EventPayloads.encode(
                    OrderCancelledEvent(order.orderNo, userId, cancelReason, TimeUtils.formatIsoRequired(now))
                ),
            )
            true
        }
        if (!updated) bizError(ErrorCodes.ORDER_CANNOT_CANCEL, "订单状态已变更，无法取消")
        orderCompensator.releaseAll(order.orderNo, order.userId, order.couponRecordId, order.pointsUsed, "订单取消退回")
        return OrderStatusResponse(orderNo = order.orderNo, orderStatus = OrderStatus.CANCELLED)
    }

    suspend fun confirm(userId: Long, orderNo: String): OrderStatusResponse {
        val order = requireOwnedOrder(userId, orderNo)
        if (order.orderStatus != OrderStatus.PENDING_RECEIVE) {
            bizError(ErrorCodes.ORDER_CANNOT_CONFIRM, "当前订单状态不可确认收货")
        }
        val nickname = loadMemberNickname(userId)
        val now = TimeUtils.now()
        val updated = dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_RECEIVE.toShort()) and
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
                action = "确认收货",
                operatorType = OperatorTypes.USER,
                operatorId = userId,
                operatorName = nickname,
                reason = "",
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
        if (!updated) bizError(ErrorCodes.ORDER_CANNOT_CONFIRM, "订单状态已变更，无法确认收货")
        grantConfirmPoints(userId, order.orderNo, order.payAmount)
        return OrderStatusResponse(orderNo = order.orderNo, orderStatus = OrderStatus.COMPLETED)
    }

    suspend fun extendReceipt(userId: Long, orderNo: String): OrderDetailDto {
        val order = requireOwnedOrder(userId, orderNo)
        if (order.orderStatus != OrderStatus.PENDING_RECEIVE || order.extendCount != 0) {
            bizError(ErrorCodes.ORDER_CANNOT_EXTEND, "当前订单不可延长收货")
        }
        val extendDays = settingProvider.getInt("order_extend_days", 3).coerceAtLeast(0)
        val base = order.autoConfirmAt ?: TimeUtils.now()
        val newAutoConfirmAt = base.plusDays(extendDays.toLong())
        val nickname = loadMemberNickname(userId)
        val updated = dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_RECEIVE.toShort()) and
                    (OmsOrderTable.extendCount eq 0.toShort()) and
                    OmsOrderTable.notDeleted()
            }) {
                it[OmsOrderTable.autoConfirmAt] = newAutoConfirmAt
                it[OmsOrderTable.extendCount] = 1.toShort()
            }
            if (rows == 0) return@dbTx false
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.PENDING_RECEIVE,
                toStatus = OrderStatus.PENDING_RECEIVE,
                action = "延长收货",
                operatorType = OperatorTypes.USER,
                operatorId = userId,
                operatorName = nickname,
                reason = "自动确认收货时间延长至 ${TimeUtils.formatDateTime(newAutoConfirmAt)}",
            )
            true
        }
        if (!updated) bizError(ErrorCodes.ORDER_CANNOT_EXTEND, "订单状态已变更，无法延长收货")
        val refreshed = dbQuery { orderRepository.findOrderById(order.id) } ?: order
        return orderAssembler.toDetail(refreshed)
    }

    // ==================== 物流 / 再次购买 / 发票 ====================

    suspend fun logistics(userId: Long, orderNo: String): LogisticsResponse {
        val order = requireOwnedOrder(userId, orderNo)
        val delivery = dbQuery { orderRepository.findLatestDeliveryByOrderNo(order.orderNo) }
            ?: return LogisticsResponse(delivered = false)
        val track = try {
            io { logisticsProvider.query(delivery.expressCompanyCode, delivery.expressCompanyName, delivery.trackingNo) }
        } catch (e: Exception) {
            log.warn("查询物流轨迹失败 orderNo={}: {}", orderNo, e.message)
            null
        }
        return LogisticsResponse(
            delivered = true,
            companyCode = delivery.expressCompanyCode,
            companyName = delivery.expressCompanyName,
            trackingNo = delivery.trackingNo,
            deliveredAt = TimeUtils.formatIso(delivery.deliveredAt),
            state = track?.state ?: "",
            traces = track?.traces?.map { LogisticsTraceDto(it.time, it.description, it.location) } ?: emptyList(),
        )
    }

    suspend fun rebuy(userId: Long, orderNo: String): RebuyResponse {
        val order = requireOwnedOrder(userId, orderNo)
        val items = dbQuery { orderRepository.findItemsByOrderId(order.id) }
        var addedCount = 0
        val skipped = mutableListOf<RebuySkipped>()
        items.forEach { item ->
            val qty = item.quantity.coerceIn(1, 99)
            try {
                val result = io { cartApi.addItem(userId, item.skuId, qty) }
                if (result.success) {
                    addedCount++
                } else {
                    skipped.add(RebuySkipped(item.productName, result.reason.ifBlank { "加入购物车失败" }))
                }
            } catch (e: Exception) {
                skipped.add(RebuySkipped(item.productName, e.message ?: "加入购物车失败"))
            }
        }
        return RebuyResponse(addedCount = addedCount, skipped = skipped)
    }

    suspend fun applyInvoice(userId: Long, orderNo: String, req: InvoiceApplyRequest): InvoiceDto {
        val order = requireOwnedOrder(userId, orderNo)
        if (order.orderStatus != OrderStatus.COMPLETED ||
            (order.payStatus != PayStatus.PAID && order.payStatus != PayStatus.PARTIAL_REFUNDED)
        ) {
            bizError(ErrorCodes.INVOICE_INVALID, "订单完成后可申请发票")
        }
        val input = InvoiceInput(req.type, req.title, req.taxNo, req.email)
        validateInvoice(input, emailRequired = true)
        val title = req.title.trim()
        val taxNo = req.taxNo.trim()
        val email = req.email.trim()
        val snapshot = io {
            paymentApi.applyInvoice(
                InvoiceApplyCommand(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    userId = userId,
                    type = req.type,
                    title = title,
                    taxNo = taxNo,
                    email = email,
                    amount = order.payAmount,
                    content = "商品明细",
                )
            )
        }
        runCatching {
            dbTx {
                OmsOrderTable.updateAudited({ (OmsOrderTable.id eq order.id) and OmsOrderTable.notDeleted() }) {
                    it[OmsOrderTable.invoiceType] = req.type.toShort()
                }
            }
        }.onFailure { log.warn("回写订单发票类型失败 orderNo={}: {}", orderNo, it.message) }
        return orderAssembler.toInvoiceDto(snapshot)
    }

    // ==================== 内部辅助 ====================

    private suspend fun requireOwnedOrder(userId: Long, orderNo: String): OrderRecord {
        val order = dbQuery { orderRepository.findOrderByNo(orderNo) }
            ?: bizError(ErrorCodes.ORDER_NOT_FOUND, "订单不存在")
        if (order.userId != userId) bizError(ErrorCodes.ORDER_NOT_BELONG_TO_USER, "无权操作该订单")
        return order
    }

    private fun validateInvoice(invoice: InvoiceInput?, emailRequired: Boolean) {
        if (invoice == null) return
        if (invoice.type != 1 && invoice.type != 2) bizError(ErrorCodes.INVOICE_INVALID, "发票类型不合法")
        val title = invoice.title.trim()
        if (title.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "发票抬头不能为空")
        if (title.length > 128) bizError(ErrorCodes.INVOICE_INVALID, "发票抬头不能超过 128 字")
        val taxNo = invoice.taxNo.trim()
        if (invoice.type == 2 && taxNo.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "企业发票需填写税号")
        if (taxNo.length > 32) bizError(ErrorCodes.INVOICE_INVALID, "税号不能超过 32 位")
        val email = invoice.email.trim()
        if (email.length > 128) bizError(ErrorCodes.INVOICE_INVALID, "邮箱不能超过 128 位")
        if (emailRequired && email.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "请填写接收发票的邮箱")
        if (email.isNotEmpty() && !emailRegex.matches(email)) bizError(ErrorCodes.INVOICE_INVALID, "邮箱格式不正确")
    }

    private suspend fun loadMemberNickname(userId: Long): String {
        return try {
            val nickname = io { memberQuery.getMember(userId)?.nickname } ?: ""
            nickname.trim().takeIf { it.isNotEmpty() }?.take(32) ?: "会员"
        } catch (e: Exception) {
            log.warn("查询会员昵称失败 userId={}: {}", userId, e.message)
            "会员"
        }
    }

    private suspend fun grantConfirmPoints(userId: Long, orderNo: String, payAmount: BigDecimal) {
        val pointsPerYuan = settingProvider.getInt("points_per_yuan", 1).coerceAtLeast(0)
        if (pointsPerYuan <= 0) return
        val points = payAmount.multiply(BigDecimal(pointsPerYuan)).setScale(0, RoundingMode.FLOOR).toInt()
        if (points <= 0) return
        runCatching { io { memberQuery.grantPoints(userId, points, orderNo, "确认收货赠送") } }
            .onFailure { log.warn("确认收货赠送积分失败 userId={} orderNo={}: {}", userId, orderNo, it.message) }
    }

    private suspend fun generateOrderNo(): String {
        repeat(3) {
            val no = bizNoGenerator.next("")
            val exists = dbQuery { orderRepository.findOrderByNo(no) } != null
            if (!exists) return no
        }
        // 极端冲突时追加时间戳后四位以保证唯一
        val base = bizNoGenerator.next("")
        return (base + TimeUtils.now().nano.toString().takeLast(4)).take(32)
    }

    private fun toCreateResponse(order: OrderRecord, idempotent: Boolean): CreateOrderResponse = CreateOrderResponse(
        orderNo = order.orderNo,
        payAmount = Money.format(order.payAmount),
        payDeadline = TimeUtils.formatIso(order.payDeadline),
        createdAt = TimeUtils.formatIsoRequired(order.createdAt),
        idempotent = idempotent,
    )

    private fun buildDedupKey(userId: Long, draft: CreateDraft, req: CreateOrderRequest): String {
        val raw = buildString {
            append(userId).append('|')
            append(req.addressId).append('|')
            append(draft.items.joinToString(";") { "${it.sku.skuId}x${it.quantity}" }).append('|')
            append(req.couponRecordId?.toString() ?: "null").append('|')
            append(req.usePoints?.toString() ?: "null").append('|')
            append(req.pointsToUse?.toString() ?: "null")
        }
        val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
        return "sylvie:order:dedup:$userId:" + digest.joinToString("") { "%02x".format(it) }
    }

    private suspend fun waitForOrder(orderNo: String, attempts: Int): OrderRecord? {
        repeat(attempts) { idx ->
            val found = dbQuery { orderRepository.findOrderByNo(orderNo) }
            if (found != null) return found
            if (idx < attempts - 1) delay(120)
        }
        return null
    }

    private suspend fun waitForIdempotentOrder(userId: Long, idemKey: String, attempts: Int): OrderRecord? {
        repeat(attempts) { idx ->
            val order = quickCheckIdempotentOrder(userId, idemKey)
            if (order != null) return order
            if (idx < attempts - 1) delay(120)
        }
        return null
    }

    private suspend fun quickCheckIdempotentOrder(userId: Long, idemKey: String): OrderRecord? {
        val idem = dbQuery { orderRepository.findIdempotency(userId, idemKey) } ?: return null
        if (!idem.expireAt.isAfter(TimeUtils.now())) return null
        return dbQuery { orderRepository.findOrderByNo(idem.orderNo) }
    }

    private fun isDuplicateKey(e: Throwable): Boolean {
        var cur: Throwable? = e
        while (cur != null) {
            val msg = cur.message ?: ""
            if (msg.contains("Duplicate entry", ignoreCase = true) ||
                msg.contains("uk_order_idem", ignoreCase = true) ||
                msg.contains("uk_order_order_no", ignoreCase = true) ||
                msg.contains("Unique index or primary key violation", ignoreCase = true)
            ) {
                return true
            }
            cur = cur.cause
        }
        return false
    }

    private fun skuDisplayName(item: OrderItemDraft): String =
        if (item.sku.skuName.isBlank()) item.sku.productName else "${item.sku.productName}（${item.sku.skuName}）"

    private class DuplicateIdempotencyException : RuntimeException("duplicate idempotency key")
}
