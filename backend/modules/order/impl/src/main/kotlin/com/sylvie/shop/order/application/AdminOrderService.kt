package com.sylvie.shop.order.application

import com.sylvie.shop.order.api.OrderCancelledEvent
import com.sylvie.shop.order.api.OrderDeliveredEvent
import com.sylvie.shop.order.api.OrderPriceChangedEvent
import com.sylvie.shop.order.domain.DeliveryStatus
import com.sylvie.shop.order.domain.OperatorTypes
import com.sylvie.shop.order.domain.OrderStatus
import com.sylvie.shop.order.domain.PayStatus
import com.sylvie.shop.order.domain.payMethodText
import com.sylvie.shop.order.infrastructure.AdminOrderFilter
import com.sylvie.shop.order.infrastructure.OmsOrderDeliveryTable
import com.sylvie.shop.order.infrastructure.OmsOrderExtraTable
import com.sylvie.shop.order.infrastructure.OmsOrderTable
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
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
import com.sylvie.shop.platform.web.FileResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import java.time.format.DateTimeFormatter

data class PriceUpdateResult(
    val detail: AdminOrderDetailDto,
    val oldPay: String,
    val newPay: String,
    val reason: String,
)

/** 后台订单管理：查询、导出、异常单、改价、备注、发货、修改物流、关闭、修改地址。 */
class AdminOrderService(
    private val orderRepository: OrderRepository,
    private val orderAssembler: OrderAssembler,
    private val orderCompensator: OrderCompensator,
    private val paymentApi: PaymentApi,
    private val eventPublisher: EventPublisher,
    private val settingProvider: SettingProvider,
) {
    private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    // ==================== 查询 ====================

    suspend fun list(filter: AdminOrderFilter, query: PageQuery): PageResult<AdminOrderItemDto> {
        val (rows, total) = dbQuery { orderRepository.queryAdminOrders(filter, query.safeSize, query.offset) }
        val list = orderAssembler.toAdminItems(rows)
        return PageResult.of(list, total, query)
    }

    suspend fun detail(orderNo: String): AdminOrderDetailDto {
        val order = requireOrder(orderNo)
        return orderAssembler.toAdminDetail(order)
    }

    suspend fun abnormal(): List<AdminOrderItemDto> {
        val rows = dbQuery { orderRepository.findAbnormalOrders() }
        return orderAssembler.toAdminItems(rows)
    }

    suspend fun export(filter: AdminOrderFilter): FileResult {
        val (orders, total) = dbQuery { orderRepository.queryAdminOrders(filter, 50001, 0) }
        if (total > 50000L || orders.size > 50000) {
            bizError(ErrorCodes.EXPORT_TOO_LARGE, "导出数据超过 50000 行，请缩小筛选范围")
        }
        val bundle = orderAssembler.loadBundle(orders)
        val header = listOf(
            "订单号", "下单时间", "订单状态", "支付状态", "支付方式", "商品名称", "规格", "数量", "单价", "实付金额",
            "收货人", "收货电话", "省", "市", "区", "详细地址", "快递公司", "快递单号", "买家备注", "商家备注",
        )
        val rows = mutableListOf<List<String>>()
        orders.forEach { order ->
            val extra = bundle.extras[order.id]
            val items = bundle.itemsByOrderId[order.id].orEmpty()
            val delivery = bundle.latestDeliveries[order.orderNo]
            val prefix = listOf(
                order.orderNo,
                TimeUtils.formatDateTime(order.createdAt) ?: "",
                OrderStatus.text(order.orderStatus),
                PayStatus.text(order.payStatus),
                payMethodText(order.payMethod),
            )
            val suffix = listOf(
                extra?.receiverName ?: "",
                extra?.receiverPhone ?: "",
                extra?.receiverProvince ?: "",
                extra?.receiverCity ?: "",
                extra?.receiverDistrict ?: "",
                extra?.receiverAddress ?: "",
                delivery?.expressCompanyName ?: "",
                delivery?.trackingNo ?: "",
                extra?.buyerRemark ?: "",
                extra?.adminRemark ?: "",
            )
            if (items.isEmpty()) {
                rows.add(prefix + listOf("", "", "0", "0.00", Money.format(order.payAmount)) + suffix)
            } else {
                items.forEach { item ->
                    rows.add(
                        prefix + listOf(
                            item.productName,
                            item.skuName,
                            item.quantity.toString(),
                            Money.format(item.price),
                            Money.format(item.payAmount),
                        ) + suffix
                    )
                }
            }
        }
        val bytes = csvBytes(header, rows)
        val fileName = "orders_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(fileName = fileName, contentType = "text/csv; charset=utf-8", bytes = bytes)
    }

    // ==================== 改价 ====================

    suspend fun updatePrice(orderNo: String, req: AdminPriceRequest, adminId: Long, adminName: String): PriceUpdateResult {
        val order = requireOrder(orderNo)
        if (order.orderStatus != OrderStatus.PENDING_PAY) bizError(ErrorCodes.ORDER_STATUS_INVALID, "仅待付款订单可改价")
        if (order.payStatus != PayStatus.UNPAID) bizError(ErrorCodes.ORDER_STATUS_INVALID, "订单已支付，不可改价")
        val reason = req.reason.trim()
        if (reason.isEmpty()) paramError("改价原因不能为空", "reason")
        if (reason.length > 255) paramError("改价原因不能超过 255 字", "reason")
        val newPay = Money.of(req.payAmount)
        if (newPay.signum() <= 0) bizError(ErrorCodes.ORDER_PRICE_INVALID, "改价金额必须大于 0")
        if (newPay > order.payAmount) bizError(ErrorCodes.ORDER_PRICE_INVALID, "改价金额不能高于原应付金额")
        val minCostEnabled = settingProvider.getBoolean("order_price_min_cost_enabled", true)
        if (minCostEnabled && newPay < order.costAmount) {
            bizError(ErrorCodes.ORDER_PRICE_INVALID, "改价金额不得低于成本价")
        }
        val oldPay = order.payAmount
        val newDiscount = Money.of(order.discountAmount.add(oldPay.subtract(newPay)))
        // 先关闭旧金额的待支付单，避免用户继续按原金额支付；失败则整个改价不生效
        io { paymentApi.cancelPendingPayments(orderNo) }
        val finalReason = reason
        dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_PAY.toShort()) and
                    (OmsOrderTable.payStatus eq PayStatus.UNPAID.toShort()) and
                    OmsOrderTable.notDeleted()
            }) {
                it[OmsOrderTable.payAmount] = newPay
                it[OmsOrderTable.discountAmount] = newDiscount
            }
            if (rows == 0) throw BizException(ErrorCodes.ORDER_STATUS_INVALID, "订单状态已变更，无法改价")
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.PENDING_PAY,
                toStatus = OrderStatus.PENDING_PAY,
                action = "后台改价",
                operatorType = OperatorTypes.ADMIN,
                operatorId = adminId,
                operatorName = adminName,
                reason = finalReason,
            )
            eventPublisher.publish(
                Topics.ORDER_PRICE_CHANGED,
                EventPayloads.encode(
                    OrderPriceChangedEvent(
                        orderNo = order.orderNo,
                        userId = order.userId,
                        oldPayAmount = Money.format(oldPay),
                        newPayAmount = Money.format(newPay),
                        reason = finalReason,
                    )
                ),
            )
        }
        val updatedDetail = detail(orderNo)
        return PriceUpdateResult(
            detail = updatedDetail,
            oldPay = Money.format(oldPay),
            newPay = Money.format(newPay),
            reason = finalReason,
        )
    }

    // ==================== 备注 ====================

    suspend fun updateRemark(orderNo: String, req: AdminRemarkRequest): AdminOrderDetailDto {
        val order = requireOrder(orderNo)
        val remark = req.remark.trim()
        if (remark.length > 300) paramError("商家备注不能超过 300 字", "remark")
        dbTx {
            val rows = OmsOrderExtraTable.updateAudited({
                (OmsOrderExtraTable.orderId eq order.id) and OmsOrderExtraTable.notDeleted()
            }) {
                it[OmsOrderExtraTable.adminRemark] = remark.take(512)
            }
            if (rows == 0) {
                OmsOrderExtraTable.insertAudited {
                    it[OmsOrderExtraTable.orderId] = order.id
                    it[OmsOrderExtraTable.orderNo] = order.orderNo
                    it[receiverName] = ""
                    it[receiverPhone] = ""
                    it[receiverProvince] = ""
                    it[receiverCity] = ""
                    it[receiverDistrict] = ""
                    it[receiverAddress] = ""
                    it[receiverPostalCode] = ""
                    it[buyerRemark] = ""
                    it[adminRemark] = remark.take(512)
                    it[invoiceTitle] = ""
                    it[invoiceTaxNo] = ""
                    it[invoiceEmail] = ""
                }
            }
        }
        return detail(orderNo)
    }

    // ==================== 发货 / 批量发货 / 修改物流单号 ====================

    suspend fun deliver(orderNo: String, req: DeliverRequest, adminId: Long, adminName: String): AdminOrderDetailDto {
        doDeliver(orderNo, req, adminId, adminName)
        return detail(orderNo)
    }

    private suspend fun doDeliver(orderNo: String, req: DeliverRequest, adminId: Long, adminName: String) {
        val code = req.expressCompanyCode.trim()
        val companyName = req.expressCompanyName.trim()
        val trackingNo = req.trackingNo.trim()
        val remark = req.remark.trim()
        if (code.isEmpty() || code.length > 32) paramError("快递公司编码不能为空且不超过 32 字", "expressCompanyCode")
        if (companyName.isEmpty() || companyName.length > 64) paramError("快递公司名称不能为空且不超过 64 字", "expressCompanyName")
        if (trackingNo.isEmpty() || trackingNo.length > 64) paramError("物流单号不能为空且不超过 64 字", "trackingNo")
        if (remark.length > 255) paramError("发货备注不能超过 255 字", "remark")

        val order = requireOrder(orderNo)
        if (order.orderStatus != OrderStatus.PENDING_SHIP) {
            bizError(ErrorCodes.ORDER_DELIVER_INVALID, "仅待发货订单可发货")
        }
        val exists = dbQuery { orderRepository.findDeliveryByTrackingNo(trackingNo) }
        if (exists != null) bizError(ErrorCodes.TRACKING_NO_EXISTS, "物流单号已存在")

        val now = TimeUtils.now()
        val autoDays = settingProvider.getInt("order_auto_confirm_days", 10).coerceAtLeast(0)
        val autoConfirmAt = now.plusDays(autoDays.toLong())

        try {
            dbTx {
                val rows = OmsOrderTable.updateAudited({
                    (OmsOrderTable.id eq order.id) and
                        (OmsOrderTable.orderStatus eq OrderStatus.PENDING_SHIP.toShort()) and
                        OmsOrderTable.notDeleted()
                }) {
                    it[OmsOrderTable.orderStatus] = OrderStatus.PENDING_RECEIVE.toShort()
                    it[OmsOrderTable.deliveryStatus] = DeliveryStatus.SHIPPED.toShort()
                    it[OmsOrderTable.deliveredAt] = now
                    it[OmsOrderTable.autoConfirmAt] = autoConfirmAt
                }
                if (rows == 0) throw BizException(ErrorCodes.ORDER_DELIVER_INVALID, "订单状态已变更，无法发货")
                OmsOrderDeliveryTable.insertAudited {
                    it[OmsOrderDeliveryTable.orderId] = order.id
                    it[OmsOrderDeliveryTable.orderNo] = order.orderNo
                    it[OmsOrderDeliveryTable.expressCompanyCode] = code
                    it[OmsOrderDeliveryTable.expressCompanyName] = companyName
                    it[OmsOrderDeliveryTable.trackingNo] = trackingNo
                    it[OmsOrderDeliveryTable.deliveredAt] = now
                    it[OmsOrderDeliveryTable.deliveredBy] = adminId
                    it[OmsOrderDeliveryTable.remark] = remark
                    it[OmsOrderDeliveryTable.modifyReason] = ""
                    it[OmsOrderDeliveryTable.modifiedAt] = null
                }
                orderRepository.insertStatusLog(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    fromStatus = OrderStatus.PENDING_SHIP,
                    toStatus = OrderStatus.PENDING_RECEIVE,
                    action = "发货",
                    operatorType = OperatorTypes.ADMIN,
                    operatorId = adminId,
                    operatorName = adminName,
                    reason = remark,
                )
                eventPublisher.publish(
                    Topics.ORDER_DELIVERED,
                    EventPayloads.encode(
                        OrderDeliveredEvent(
                            orderNo = order.orderNo,
                            userId = order.userId,
                            companyName = companyName,
                            trackingNo = trackingNo,
                            deliveredAt = TimeUtils.formatIsoRequired(now),
                        )
                    ),
                )
            }
        } catch (e: Throwable) {
            if (isDuplicateKey(e)) bizError(ErrorCodes.TRACKING_NO_EXISTS, "物流单号已存在")
            throw e
        }
    }

    suspend fun batchDeliver(req: BatchDeliverRequest, adminId: Long, adminName: String): BatchDeliverResponse {
        if (req.items.isEmpty()) paramError("发货列表不能为空", "items")
        if (req.items.size > 200) paramError("单次批量发货最多 200 单", "items")
        val results = mutableListOf<BatchDeliverResultItem>()
        var successCount = 0
        var failCount = 0
        req.items.forEach { item ->
            val orderNo = item.orderNo.trim()
            if (orderNo.isEmpty()) {
                failCount++
                results.add(BatchDeliverResultItem(orderNo = "", success = false, message = "订单号不能为空"))
                return@forEach
            }
            try {
                doDeliver(
                    orderNo,
                    DeliverRequest(
                        expressCompanyCode = item.expressCompanyCode,
                        expressCompanyName = item.expressCompanyName,
                        trackingNo = item.trackingNo,
                        remark = item.remark,
                    ),
                    adminId,
                    adminName,
                )
                successCount++
                results.add(BatchDeliverResultItem(orderNo = orderNo, success = true, message = ""))
            } catch (e: Exception) {
                failCount++
                results.add(BatchDeliverResultItem(orderNo = orderNo, success = false, message = e.message ?: "发货失败"))
            }
        }
        return BatchDeliverResponse(successCount = successCount, failCount = failCount, results = results)
    }

    suspend fun updateTracking(orderNo: String, req: UpdateTrackingRequest, adminId: Long, adminName: String): AdminOrderDetailDto {
        val order = requireOrder(orderNo)
        val shippedAt = order.deliveredAt
            ?: bizError(ErrorCodes.ORDER_DELIVER_INVALID, "订单尚未发货，无法修改物流单号")
        if (order.deliveryStatus == DeliveryStatus.UNSHIPPED) {
            bizError(ErrorCodes.ORDER_DELIVER_INVALID, "订单尚未发货，无法修改物流单号")
        }
        val now = TimeUtils.now()
        if (shippedAt.isBefore(now.minusHours(24))) {
            bizError(ErrorCodes.ORDER_DELIVER_INVALID, "发货超过 24 小时，无法修改物流单号")
        }
        val trackingNo = req.trackingNo.trim()
        if (trackingNo.isEmpty() || trackingNo.length > 64) paramError("物流单号不能为空且不超过 64 字", "trackingNo")
        val reason = req.reason.trim()
        if (reason.isEmpty()) paramError("修改原因不能为空", "reason")
        if (reason.length > 255) paramError("修改原因不能超过 255 字", "reason")
        val newCode = req.expressCompanyCode?.trim()?.takeIf { it.isNotEmpty() }
        val newName = req.expressCompanyName?.trim()?.takeIf { it.isNotEmpty() }
        if (newCode != null && newCode.length > 32) paramError("快递公司编码不能超过 32 字", "expressCompanyCode")
        if (newName != null && newName.length > 64) paramError("快递公司名称不能超过 64 字", "expressCompanyName")

        val delivery = dbQuery { orderRepository.findLatestDeliveryByOrderNo(order.orderNo) }
            ?: bizError(ErrorCodes.ORDER_DELIVER_INVALID, "物流单不存在")
        if (trackingNo != delivery.trackingNo) {
            val dup = dbQuery { orderRepository.findDeliveryByTrackingNo(trackingNo, excludeId = delivery.id) }
            if (dup != null) bizError(ErrorCodes.TRACKING_NO_EXISTS, "物流单号已存在")
        }
        try {
            dbTx {
                val rows = OmsOrderDeliveryTable.updateAudited({
                    (OmsOrderDeliveryTable.id eq delivery.id) and OmsOrderDeliveryTable.notDeleted()
                }) {
                    it[OmsOrderDeliveryTable.trackingNo] = trackingNo
                    it[OmsOrderDeliveryTable.expressCompanyCode] = newCode ?: delivery.expressCompanyCode
                    it[OmsOrderDeliveryTable.expressCompanyName] = newName ?: delivery.expressCompanyName
                    it[OmsOrderDeliveryTable.modifyReason] = reason
                    it[OmsOrderDeliveryTable.modifiedAt] = now
                }
                if (rows == 0) throw BizException(ErrorCodes.ORDER_DELIVER_INVALID, "物流单不存在")
                orderRepository.insertStatusLog(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    fromStatus = order.orderStatus,
                    toStatus = order.orderStatus,
                    action = "修改物流单号",
                    operatorType = OperatorTypes.ADMIN,
                    operatorId = adminId,
                    operatorName = adminName,
                    reason = reason,
                )
            }
        } catch (e: Throwable) {
            if (isDuplicateKey(e)) bizError(ErrorCodes.TRACKING_NO_EXISTS, "物流单号已存在")
            throw e
        }
        return detail(orderNo)
    }

    // ==================== 关闭订单 ====================

    suspend fun close(orderNo: String, req: CloseOrderRequest, adminId: Long, adminName: String): AdminOrderDetailDto {
        val reason = req.reason.trim()
        if (reason.isEmpty()) paramError("关闭原因不能为空", "reason")
        if (reason.length > 255) paramError("关闭原因不能超过 255 字", "reason")
        val order = requireOrder(orderNo)
        if (order.orderStatus != OrderStatus.PENDING_PAY) {
            bizError(ErrorCodes.ORDER_STATUS_INVALID, "仅待付款订单可关闭，已支付订单请通过售后/退款流程处理")
        }
        if (order.payStatus != PayStatus.UNPAID) {
            bizError(ErrorCodes.ORDER_STATUS_INVALID, "订单已支付，请通过售后/退款流程处理")
        }
        val now = TimeUtils.now()
        val updated = dbTx {
            val rows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_PAY.toShort()) and
                    (OmsOrderTable.payStatus eq PayStatus.UNPAID.toShort()) and
                    OmsOrderTable.notDeleted()
            }) {
                it[OmsOrderTable.orderStatus] = OrderStatus.CANCELLED.toShort()
                it[OmsOrderTable.closedBy] = 3.toShort()
                it[OmsOrderTable.cancelledAt] = now
                it[OmsOrderTable.cancelReason] = reason
            }
            if (rows == 0) return@dbTx false
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = OrderStatus.PENDING_PAY,
                toStatus = OrderStatus.CANCELLED,
                action = "后台关闭",
                operatorType = OperatorTypes.ADMIN,
                operatorId = adminId,
                operatorName = adminName,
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
        if (!updated) bizError(ErrorCodes.ORDER_STATUS_INVALID, "订单状态已变更，无法关闭")
        orderCompensator.releaseAll(order.orderNo, order.userId, order.couponRecordId, order.pointsUsed, "订单关闭退回")
        return detail(orderNo)
    }

    // ==================== 修改收货地址 ====================

    suspend fun updateAddress(orderNo: String, req: UpdateAddressRequest, adminId: Long, adminName: String): AdminOrderDetailDto {
        val order = requireOrder(orderNo)
        if (order.orderStatus != OrderStatus.PENDING_SHIP) {
            bizError(ErrorCodes.ORDER_STATUS_INVALID, "仅待发货订单可修改收货地址")
        }
        val receiverName = req.receiverName.trim()
        if (receiverName.isEmpty() || receiverName.length > 32) paramError("收货人姓名需在 1-32 字之间", "receiverName")
        val receiverPhone = req.receiverPhone.trim()
        Validators.requireMobile(receiverPhone, "receiverPhone")
        val province = req.province.trim()
        val city = req.city.trim()
        val district = req.district.trim()
        if (province.isEmpty() || province.length > 32) paramError("省份不能为空且不超过 32 字", "province")
        if (city.isEmpty() || city.length > 32) paramError("城市不能为空且不超过 32 字", "city")
        if (district.isEmpty() || district.length > 32) paramError("区县不能为空且不超过 32 字", "district")
        val detailAddress = req.detailAddress.trim()
        if (detailAddress.isEmpty() || detailAddress.length > 255) paramError("详细地址不能为空且不超过 255 字", "detailAddress")
        val postalCode = req.postalCode.trim()
        if (postalCode.length > 10) paramError("邮编不能超过 10 位", "postalCode")
        val reason = req.reason.trim()
        if (reason.isEmpty()) paramError("修改原因不能为空", "reason")
        if (reason.length > 255) paramError("修改原因不能超过 255 字", "reason")

        dbTx {
            // 条件更新订单行（仅校验仍为待发货），防止与并发发货冲突
            val guardRows = OmsOrderTable.updateAudited({
                (OmsOrderTable.id eq order.id) and
                    (OmsOrderTable.orderStatus eq OrderStatus.PENDING_SHIP.toShort()) and
                    OmsOrderTable.notDeleted()
            }) { }
            if (guardRows == 0) throw BizException(ErrorCodes.ORDER_STATUS_INVALID, "订单状态已变更，无法修改收货地址")
            val rows = OmsOrderExtraTable.updateAudited({
                (OmsOrderExtraTable.orderId eq order.id) and OmsOrderExtraTable.notDeleted()
            }) {
                it[OmsOrderExtraTable.receiverName] = receiverName
                it[OmsOrderExtraTable.receiverPhone] = receiverPhone
                it[OmsOrderExtraTable.receiverProvince] = province
                it[OmsOrderExtraTable.receiverCity] = city
                it[OmsOrderExtraTable.receiverDistrict] = district
                it[OmsOrderExtraTable.receiverAddress] = detailAddress
                it[OmsOrderExtraTable.receiverPostalCode] = postalCode
            }
            if (rows == 0) {
                OmsOrderExtraTable.insertAudited {
                    it[OmsOrderExtraTable.orderId] = order.id
                    it[OmsOrderExtraTable.orderNo] = order.orderNo
                    it[OmsOrderExtraTable.receiverName] = receiverName
                    it[OmsOrderExtraTable.receiverPhone] = receiverPhone
                    it[OmsOrderExtraTable.receiverProvince] = province
                    it[OmsOrderExtraTable.receiverCity] = city
                    it[OmsOrderExtraTable.receiverDistrict] = district
                    it[OmsOrderExtraTable.receiverAddress] = detailAddress
                    it[OmsOrderExtraTable.receiverPostalCode] = postalCode
                    it[OmsOrderExtraTable.buyerRemark] = ""
                    it[OmsOrderExtraTable.adminRemark] = ""
                    it[OmsOrderExtraTable.invoiceTitle] = ""
                    it[OmsOrderExtraTable.invoiceTaxNo] = ""
                    it[OmsOrderExtraTable.invoiceEmail] = ""
                }
            }
            orderRepository.insertStatusLog(
                orderId = order.id,
                orderNo = order.orderNo,
                fromStatus = order.orderStatus,
                toStatus = order.orderStatus,
                action = "修改收货地址",
                operatorType = OperatorTypes.ADMIN,
                operatorId = adminId,
                operatorName = adminName,
                reason = reason,
            )
        }
        return detail(orderNo)
    }

    // ==================== 内部辅助 ====================

    private suspend fun requireOrder(orderNo: String): OrderRecord =
        dbQuery { orderRepository.findOrderByNo(orderNo) }
            ?: bizError(ErrorCodes.ORDER_NOT_FOUND, "订单不存在")

    private fun isDuplicateKey(e: Throwable): Boolean {
        var cur: Throwable? = e
        while (cur != null) {
            val msg = cur.message ?: ""
            if (msg.contains("Duplicate entry", ignoreCase = true) ||
                msg.contains("uk_delivery_tracking", ignoreCase = true) ||
                msg.contains("Unique index or primary key violation", ignoreCase = true)
            ) {
                return true
            }
            cur = cur.cause
        }
        return false
    }

    private fun csvBytes(header: List<String>, rows: List<List<String>>): ByteArray {
        fun esc(value: String): String {
            val s = value.replace("\"", "\"\"")
            return if (s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r')) "\"$s\"" else s
        }
        val sb = StringBuilder("\uFEFF")
        sb.append(header.joinToString(",") { esc(it) }).append("\r\n")
        rows.forEach { row -> sb.append(row.joinToString(",") { esc(it) }).append("\r\n") }
        return sb.toString().toByteArray(Charsets.UTF_8)
    }
}
