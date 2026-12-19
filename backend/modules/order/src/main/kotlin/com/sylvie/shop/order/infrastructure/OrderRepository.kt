package com.sylvie.shop.order.infrastructure

import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

/**
 * 订单模块数据访问：只包含非 suspend 的 Exposed 读写，调用方负责包裹在 dbTx / dbQuery 中。
 * 跨表统计只访问本模块 oms_* 表，不 JOIN 其他模块表。
 */
class OrderRepository {

    // ==================== 订单读取 ====================

    fun findOrderByNo(orderNo: String): OrderRecord? =
        OmsOrderTable.selectAll()
            .where { (OmsOrderTable.orderNo eq orderNo) and OmsOrderTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { toOrderRecord(it) }

    fun findOrderById(id: Long): OrderRecord? =
        OmsOrderTable.selectAll()
            .where { (OmsOrderTable.id eq id) and OmsOrderTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { toOrderRecord(it) }

    fun findOrdersByCreatedRange(start: LocalDateTime?, end: LocalDateTime?): List<OrderRecord> {
        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = OmsOrderTable.notDeleted()
            if (start != null) c = c and (OmsOrderTable.createdAt greaterEq start)
            if (end != null) c = c and (OmsOrderTable.createdAt lessEq end)
            return c
        }
        return OmsOrderTable.selectAll()
            .where { cond() }
            .orderBy(OmsOrderTable.createdAt to SortOrder.ASC, OmsOrderTable.id to SortOrder.ASC)
            .map { toOrderRecord(it) }
    }

    fun findPaidOrdersByPaidRange(start: LocalDateTime?, end: LocalDateTime?): List<OrderRecord> {
        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = OmsOrderTable.notDeleted() and
                (OmsOrderTable.payStatus inList listOf(1.toShort(), 2.toShort(), 3.toShort())) and
                OmsOrderTable.paidAt.isNotNull()
            if (start != null) c = c and (OmsOrderTable.paidAt greaterEq start)
            if (end != null) c = c and (OmsOrderTable.paidAt lessEq end)
            return c
        }
        return OmsOrderTable.selectAll()
            .where { cond() }
            .orderBy(OmsOrderTable.paidAt to SortOrder.ASC, OmsOrderTable.id to SortOrder.ASC)
            .map { toOrderRecord(it) }
    }

    fun findOrdersByUser(userId: Long, limit: Int): List<OrderRecord> =
        OmsOrderTable.selectAll()
            .where { (OmsOrderTable.userId eq userId) and OmsOrderTable.notDeleted() }
            .orderBy(OmsOrderTable.createdAt to SortOrder.DESC, OmsOrderTable.id to SortOrder.DESC)
            .limit(limit.coerceIn(1, 200))
            .map { toOrderRecord(it) }

    fun queryPortalOrders(userId: Long, status: Int?, limit: Int, offset: Long): Pair<List<OrderRecord>, Long> {
        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = (OmsOrderTable.userId eq userId) and OmsOrderTable.notDeleted()
            if (status != null) c = c and (OmsOrderTable.orderStatus eq status.toShort())
            return c
        }
        val total = OmsOrderTable.selectAll().where { cond() }.count()
        val rows = OmsOrderTable.selectAll().where { cond() }
            .orderBy(OmsOrderTable.createdAt to SortOrder.DESC, OmsOrderTable.id to SortOrder.DESC)
            .limit(limit).offset(offset)
            .map { toOrderRecord(it) }
        return rows to total
    }

    fun countOrdersByStatusForUser(userId: Long): Map<Int, Long> =
        OmsOrderTable.selectAll()
            .where { (OmsOrderTable.userId eq userId) and OmsOrderTable.notDeleted() }
            .map { it[OmsOrderTable.orderStatus].toInt() }
            .groupingBy { it }
            .eachCount()
            .mapValues { it.value.toLong() }

    /** 后台列表/导出通用筛选查询；返回当前页记录与总条数。 */
    fun queryAdminOrders(filter: AdminOrderFilter, limit: Int, offset: Long): Pair<List<OrderRecord>, Long> {
        val matchedOrderIds = resolveAdminOrderIds(filter) ?: return emptyList<OrderRecord>() to 0L

        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = OmsOrderTable.notDeleted()
            filter.orderNo?.trim()?.takeIf { it.isNotEmpty() }?.let {
                c = c and (OmsOrderTable.orderNo like "%${it}%")
            }
            filter.userId?.let { c = c and (OmsOrderTable.userId eq it) }
            filter.status?.let { c = c and (OmsOrderTable.orderStatus eq it.toShort()) }
            filter.payStatus?.let { c = c and (OmsOrderTable.payStatus eq it.toShort()) }
            filter.payMethod?.let { c = c and (OmsOrderTable.payMethod eq it.toShort()) }
            filter.startDate?.trim()?.takeIf { it.isNotEmpty() }?.let {
                c = c and (OmsOrderTable.createdAt greaterEq TimeUtils.parseDateStart(it))
            }
            filter.endDate?.trim()?.takeIf { it.isNotEmpty() }?.let {
                c = c and (OmsOrderTable.createdAt lessEq TimeUtils.parseDateEnd(it))
            }
            if (matchedOrderIds != null) {
                if (matchedOrderIds.isEmpty()) return OmsOrderTable.id eq -1L
                c = c and (OmsOrderTable.id inList matchedOrderIds)
            }
            return c
        }
        val total = OmsOrderTable.selectAll().where { cond() }.count()
        if (total == 0L) return emptyList<OrderRecord>() to 0L
        val rows = OmsOrderTable.selectAll().where { cond() }
            .orderBy(OmsOrderTable.createdAt to SortOrder.DESC, OmsOrderTable.id to SortOrder.DESC)
            .limit(limit.coerceAtLeast(1)).offset(offset.coerceAtLeast(0))
            .map { toOrderRecord(it) }
        return rows to total
    }

    /** 返回 null 表示筛选条件未限制订单 ID；返回空集合表示匹配不到任何订单。 */
    private fun resolveAdminOrderIds(filter: AdminOrderFilter): Set<Long>? {
        var ids: Set<Long>? = null

        val mobile = filter.mobile?.trim()?.takeIf { it.isNotEmpty() }
        val receiverName = filter.receiverName?.trim()?.takeIf { it.isNotEmpty() }
        if (mobile != null || receiverName != null) {
            val extraIds = OmsOrderExtraTable.selectAll()
                .where {
                    var c: Op<Boolean> = OmsOrderExtraTable.notDeleted()
                    if (mobile != null) c = c and (OmsOrderExtraTable.receiverPhone like "%$mobile%")
                    if (receiverName != null) c = c and (OmsOrderExtraTable.receiverName like "%$receiverName%")
                    c
                }
                .map { it[OmsOrderExtraTable.orderId] }
                .toSet()
            ids = ids?.intersect(extraIds) ?: extraIds
        }

        val productName = filter.productName?.trim()?.takeIf { it.isNotEmpty() }
        if (productName != null) {
            val itemIds = OmsOrderItemTable.selectAll()
                .where { (OmsOrderItemTable.productName like "%$productName%") and OmsOrderItemTable.notDeleted() }
                .map { it[OmsOrderItemTable.orderId] }
                .toSet()
            ids = ids?.intersect(itemIds) ?: itemIds
        }
        return ids
    }

    fun findAbnormalOrders(): List<OrderRecord> =
        OmsOrderTable.selectAll()
            .where {
                OmsOrderTable.notDeleted() and (
                    ((OmsOrderTable.payStatus inList listOf(1.toShort(), 3.toShort())) and (OmsOrderTable.orderStatus eq 0.toShort())) or
                        ((OmsOrderTable.orderStatus eq 4.toShort()) and (OmsOrderTable.payStatus inList listOf(1.toShort(), 3.toShort())))
                    )
            }
            .orderBy(OmsOrderTable.createdAt to SortOrder.DESC, OmsOrderTable.id to SortOrder.DESC)
            .map { toOrderRecord(it) }

    // ==================== 扩展/明细/流水/物流读取 ====================

    fun findExtraByOrderId(orderId: Long): OrderExtraRecord? =
        OmsOrderExtraTable.selectAll()
            .where { (OmsOrderExtraTable.orderId eq orderId) and OmsOrderExtraTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { toExtraRecord(it) }

    fun findExtrasByOrderIds(orderIds: Collection<Long>): Map<Long, OrderExtraRecord> {
        if (orderIds.isEmpty()) return emptyMap()
        return chunkedIds(orderIds).flatMap { chunk ->
            OmsOrderExtraTable.selectAll()
                .where { (OmsOrderExtraTable.orderId inList chunk) and OmsOrderExtraTable.notDeleted() }
                .map { toExtraRecord(it) }
        }.associateBy { it.orderId }
    }

    fun findItemById(itemId: Long): OrderItemRecord? =
        OmsOrderItemTable.selectAll()
            .where { (OmsOrderItemTable.id eq itemId) and OmsOrderItemTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { toItemRecord(it) }

    fun findItemsByOrderId(orderId: Long): List<OrderItemRecord> =
        OmsOrderItemTable.selectAll()
            .where { (OmsOrderItemTable.orderId eq orderId) and OmsOrderItemTable.notDeleted() }
            .orderBy(OmsOrderItemTable.id to SortOrder.ASC)
            .map { toItemRecord(it) }

    fun findItemsByOrderIds(orderIds: Collection<Long>): List<OrderItemRecord> {
        if (orderIds.isEmpty()) return emptyList()
        return chunkedIds(orderIds).flatMap { chunk ->
            OmsOrderItemTable.selectAll()
                .where { (OmsOrderItemTable.orderId inList chunk) and OmsOrderItemTable.notDeleted() }
                .orderBy(OmsOrderItemTable.orderId to SortOrder.ASC, OmsOrderItemTable.id to SortOrder.ASC)
                .map { toItemRecord(it) }
        }
    }

    fun findItemsByOrderNo(orderNo: String): List<OrderItemRecord> =
        OmsOrderItemTable.selectAll()
            .where { (OmsOrderItemTable.orderNo eq orderNo) and OmsOrderItemTable.notDeleted() }
            .orderBy(OmsOrderItemTable.id to SortOrder.ASC)
            .map { toItemRecord(it) }

    fun findLogsByOrderId(orderId: Long): List<OrderStatusLogRecord> =
        OmsOrderStatusLogTable.selectAll()
            .where { (OmsOrderStatusLogTable.orderId eq orderId) and OmsOrderStatusLogTable.notDeleted() }
            .orderBy(OmsOrderStatusLogTable.id to SortOrder.ASC)
            .map { toLogRecord(it) }

    fun findStatusLogByAction(orderId: Long, action: String, reason: String): OrderStatusLogRecord? =
        OmsOrderStatusLogTable.selectAll()
            .where {
                (OmsOrderStatusLogTable.orderId eq orderId) and
                    (OmsOrderStatusLogTable.action eq action) and
                    (OmsOrderStatusLogTable.reason eq reason) and
                    OmsOrderStatusLogTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
            ?.let { toLogRecord(it) }

    fun findDeliveriesByOrderNo(orderNo: String): List<OrderDeliveryRecord> =
        OmsOrderDeliveryTable.selectAll()
            .where { (OmsOrderDeliveryTable.orderNo eq orderNo) and OmsOrderDeliveryTable.notDeleted() }
            .orderBy(OmsOrderDeliveryTable.id to SortOrder.ASC)
            .map { toDeliveryRecord(it) }

    fun findLatestDeliveryByOrderNo(orderNo: String): OrderDeliveryRecord? =
        OmsOrderDeliveryTable.selectAll()
            .where { (OmsOrderDeliveryTable.orderNo eq orderNo) and OmsOrderDeliveryTable.notDeleted() }
            .orderBy(OmsOrderDeliveryTable.deliveredAt to SortOrder.DESC, OmsOrderDeliveryTable.id to SortOrder.DESC)
            .limit(1)
            .firstOrNull()
            ?.let { toDeliveryRecord(it) }

    fun findLatestDeliveriesByOrderNos(orderNos: Collection<String>): Map<String, OrderDeliveryRecord> {
        if (orderNos.isEmpty()) return emptyMap()
        val result = LinkedHashMap<String, OrderDeliveryRecord>()
        chunkedIds(orderNos).forEach { chunk ->
            OmsOrderDeliveryTable.selectAll()
                .where { (OmsOrderDeliveryTable.orderNo inList chunk) and OmsOrderDeliveryTable.notDeleted() }
                .orderBy(OmsOrderDeliveryTable.deliveredAt to SortOrder.DESC, OmsOrderDeliveryTable.id to SortOrder.DESC)
                .forEach { row ->
                    val rec = toDeliveryRecord(row)
                    if (!result.containsKey(rec.orderNo)) result[rec.orderNo] = rec
                }
        }
        return result
    }

    fun findDeliveryByTrackingNo(trackingNo: String, excludeId: Long? = null): OrderDeliveryRecord? =
        OmsOrderDeliveryTable.selectAll()
            .where {
                var c: Op<Boolean> = (OmsOrderDeliveryTable.trackingNo eq trackingNo) and OmsOrderDeliveryTable.notDeleted()
                if (excludeId != null) c = c and (OmsOrderDeliveryTable.id neq excludeId)
                c
            }
            .limit(1)
            .firstOrNull()
            ?.let { toDeliveryRecord(it) }

    // ==================== 幂等 / 限购统计 / 定时任务查询 ====================

    fun findIdempotency(userId: Long, idemKey: String): OrderIdempotencyRecord? =
        OmsOrderIdempotencyTable.selectAll()
            .where {
                (OmsOrderIdempotencyTable.userId eq userId) and
                    (OmsOrderIdempotencyTable.idemKey eq idemKey) and
                    OmsOrderIdempotencyTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
            ?.let { row ->
                OrderIdempotencyRecord(
                    id = row[OmsOrderIdempotencyTable.id],
                    userId = row[OmsOrderIdempotencyTable.userId],
                    idemKey = row[OmsOrderIdempotencyTable.idemKey],
                    orderNo = row[OmsOrderIdempotencyTable.orderNo],
                    expireAt = row[OmsOrderIdempotencyTable.expireAt],
                )
            }

    fun insertIdempotency(userId: Long, idemKey: String, orderNo: String, expireAt: LocalDateTime): Long =
        OmsOrderIdempotencyTable.insertAudited {
            it[OmsOrderIdempotencyTable.userId] = userId
            it[OmsOrderIdempotencyTable.idemKey] = idemKey
            it[OmsOrderIdempotencyTable.orderNo] = orderNo
            it[OmsOrderIdempotencyTable.expireAt] = expireAt
        } get OmsOrderIdempotencyTable.id

    fun countUserOrdersBetween(userId: Long, start: LocalDateTime, end: LocalDateTime): Long =
        OmsOrderTable.selectAll()
            .where {
                (OmsOrderTable.userId eq userId) and
                    (OmsOrderTable.createdAt greaterEq start) and
                    (OmsOrderTable.createdAt lessEq end) and
                    OmsOrderTable.notDeleted()
            }
            .count()

    fun sumUserSkuQuantitiesBetween(
        userId: Long,
        skuIds: Collection<Long>,
        start: LocalDateTime,
        end: LocalDateTime,
    ): Map<Long, Int> {
        if (skuIds.isEmpty()) return emptyMap()
        val orderIds = OmsOrderTable.selectAll()
            .where {
                (OmsOrderTable.userId eq userId) and
                    (OmsOrderTable.createdAt greaterEq start) and
                    (OmsOrderTable.createdAt lessEq end) and
                    (OmsOrderTable.orderStatus neq 4.toShort()) and
                    OmsOrderTable.notDeleted()
            }
            .map { it[OmsOrderTable.id] }
        if (orderIds.isEmpty()) return emptyMap()
        val result = HashMap<Long, Int>()
        chunkedIds(orderIds).forEach { orderChunk ->
            OmsOrderItemTable.selectAll()
                .where {
                    (OmsOrderItemTable.orderId inList orderChunk) and
                        (OmsOrderItemTable.skuId inList skuIds) and
                        OmsOrderItemTable.notDeleted()
                }
                .forEach { row ->
                    val skuId = row[OmsOrderItemTable.skuId]
                    result[skuId] = (result[skuId] ?: 0) + row[OmsOrderItemTable.quantity]
                }
        }
        return result
    }

    fun findExpiredUnpaidOrders(now: LocalDateTime, limit: Int): List<OrderRecord> =
        OmsOrderTable.selectAll()
            .where {
                (OmsOrderTable.orderStatus eq 0.toShort()) and
                    (OmsOrderTable.payStatus eq 0.toShort()) and
                    (OmsOrderTable.payDeadline less now) and
                    OmsOrderTable.notDeleted()
            }
            .orderBy(OmsOrderTable.id to SortOrder.ASC)
            .limit(limit)
            .map { toOrderRecord(it) }

    fun findOrdersClosingSoon(now: LocalDateTime, until: LocalDateTime, limit: Int): List<OrderRecord> =
        OmsOrderTable.selectAll()
            .where {
                (OmsOrderTable.orderStatus eq 0.toShort()) and
                    (OmsOrderTable.payStatus eq 0.toShort()) and
                    (OmsOrderTable.payDeadline greaterEq now) and
                    (OmsOrderTable.payDeadline lessEq until) and
                    OmsOrderTable.notDeleted()
            }
            .orderBy(OmsOrderTable.id to SortOrder.ASC)
            .limit(limit)
            .map { toOrderRecord(it) }

    fun findAutoConfirmDueOrders(now: LocalDateTime, limit: Int): List<OrderRecord> =
        OmsOrderTable.selectAll()
            .where {
                (OmsOrderTable.orderStatus eq 2.toShort()) and
                    (OmsOrderTable.autoConfirmAt lessEq now) and
                    OmsOrderTable.notDeleted()
            }
            .orderBy(OmsOrderTable.id to SortOrder.ASC)
            .limit(limit)
            .map { toOrderRecord(it) }

    fun findOrdersWithStatusAndDeadlinePending(): List<OrderRecord> =
        OmsOrderTable.selectAll()
            .where { (OmsOrderTable.orderStatus eq 0.toShort()) and OmsOrderTable.notDeleted() }
            .map { toOrderRecord(it) }

    /** 商品/SKU 是否被订单项引用（含所有历史订单）。 */
    fun countItemsByProductId(productId: Long): Long =
        OmsOrderItemTable.selectAll()
            .where { (OmsOrderItemTable.productId eq productId) and OmsOrderItemTable.notDeleted() }
            .count()

    fun countItemsBySkuId(skuId: Long): Long =
        OmsOrderItemTable.selectAll()
            .where { (OmsOrderItemTable.skuId eq skuId) and OmsOrderItemTable.notDeleted() }
            .count()

    // ==================== 写入辅助 ====================

    fun insertStatusLog(
        orderId: Long,
        orderNo: String,
        fromStatus: Int,
        toStatus: Int,
        action: String,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
        reason: String,
    ): Long = OmsOrderStatusLogTable.insertAudited {
        it[OmsOrderStatusLogTable.orderId] = orderId
        it[OmsOrderStatusLogTable.orderNo] = orderNo
        it[OmsOrderStatusLogTable.fromStatus] = fromStatus.toShort()
        it[OmsOrderStatusLogTable.toStatus] = toStatus.toShort()
        it[OmsOrderStatusLogTable.action] = action.take(32)
        it[OmsOrderStatusLogTable.operatorType] = operatorType.toShort()
        it[OmsOrderStatusLogTable.operatorId] = operatorId
        it[OmsOrderStatusLogTable.operatorName] = operatorName.take(32)
        it[OmsOrderStatusLogTable.reason] = reason.take(255)
    } get OmsOrderStatusLogTable.id

    // ==================== ResultRow 映射 ====================

    private fun toOrderRecord(row: ResultRow): OrderRecord = OrderRecord(
        id = row[OmsOrderTable.id],
        orderNo = row[OmsOrderTable.orderNo],
        userId = row[OmsOrderTable.userId],
        orderStatus = row[OmsOrderTable.orderStatus].toInt(),
        payStatus = row[OmsOrderTable.payStatus].toInt(),
        deliveryStatus = row[OmsOrderTable.deliveryStatus].toInt(),
        goodsAmount = row[OmsOrderTable.goodsAmount],
        freightAmount = row[OmsOrderTable.freightAmount],
        couponAmount = row[OmsOrderTable.couponAmount],
        pointAmount = row[OmsOrderTable.pointAmount],
        discountAmount = row[OmsOrderTable.discountAmount],
        payAmount = row[OmsOrderTable.payAmount],
        refundedAmount = row[OmsOrderTable.refundedAmount],
        costAmount = row[OmsOrderTable.costAmount],
        couponRecordId = row[OmsOrderTable.couponRecordId],
        pointsUsed = row[OmsOrderTable.pointsUsed],
        payMethod = row[OmsOrderTable.payMethod].toInt(),
        source = row[OmsOrderTable.sourceType].toInt(),
        payDeadline = row[OmsOrderTable.payDeadline],
        paidAt = row[OmsOrderTable.paidAt],
        deliveredAt = row[OmsOrderTable.deliveredAt],
        receivedAt = row[OmsOrderTable.receivedAt],
        finishedAt = row[OmsOrderTable.finishedAt],
        cancelledAt = row[OmsOrderTable.cancelledAt],
        autoConfirmAt = row[OmsOrderTable.autoConfirmAt],
        extendCount = row[OmsOrderTable.extendCount].toInt(),
        invoiceType = row[OmsOrderTable.invoiceType].toInt(),
        invoiceStatus = row[OmsOrderTable.invoiceStatus].toInt(),
        closedBy = row[OmsOrderTable.closedBy].toInt(),
        clientIp = row[OmsOrderTable.clientIp],
        cancelReason = row[OmsOrderTable.cancelReason],
        createdAt = row[OmsOrderTable.createdAt],
        updatedAt = row[OmsOrderTable.updatedAt],
        version = row[OmsOrderTable.version],
    )

    private fun toExtraRecord(row: ResultRow): OrderExtraRecord = OrderExtraRecord(
        id = row[OmsOrderExtraTable.id],
        orderId = row[OmsOrderExtraTable.orderId],
        orderNo = row[OmsOrderExtraTable.orderNo],
        receiverName = row[OmsOrderExtraTable.receiverName],
        receiverPhone = row[OmsOrderExtraTable.receiverPhone],
        receiverProvince = row[OmsOrderExtraTable.receiverProvince],
        receiverCity = row[OmsOrderExtraTable.receiverCity],
        receiverDistrict = row[OmsOrderExtraTable.receiverDistrict],
        receiverAddress = row[OmsOrderExtraTable.receiverAddress],
        receiverPostalCode = row[OmsOrderExtraTable.receiverPostalCode],
        buyerRemark = row[OmsOrderExtraTable.buyerRemark],
        adminRemark = row[OmsOrderExtraTable.adminRemark],
        invoiceTitle = row[OmsOrderExtraTable.invoiceTitle],
        invoiceTaxNo = row[OmsOrderExtraTable.invoiceTaxNo],
        invoiceEmail = row[OmsOrderExtraTable.invoiceEmail],
    )

    private fun toItemRecord(row: ResultRow): OrderItemRecord = OrderItemRecord(
        id = row[OmsOrderItemTable.id],
        orderId = row[OmsOrderItemTable.orderId],
        orderNo = row[OmsOrderItemTable.orderNo],
        userId = row[OmsOrderItemTable.userId],
        productId = row[OmsOrderItemTable.productId],
        skuId = row[OmsOrderItemTable.skuId],
        productName = row[OmsOrderItemTable.productName],
        skuName = row[OmsOrderItemTable.skuName],
        specValuesJson = row[OmsOrderItemTable.specValuesJson],
        imageUrl = row[OmsOrderItemTable.imageUrl],
        price = row[OmsOrderItemTable.price],
        originalPrice = row[OmsOrderItemTable.originalPrice],
        quantity = row[OmsOrderItemTable.quantity],
        goodsAmount = row[OmsOrderItemTable.goodsAmount],
        couponAmount = row[OmsOrderItemTable.couponAmount],
        pointAmount = row[OmsOrderItemTable.pointAmount],
        discountAmount = row[OmsOrderItemTable.discountAmount],
        payAmount = row[OmsOrderItemTable.payAmount],
        costPrice = row[OmsOrderItemTable.costPrice],
        refundedQty = row[OmsOrderItemTable.refundedQty],
        refundedAmount = row[OmsOrderItemTable.refundedAmount],
        reviewed = row[OmsOrderItemTable.reviewed] == 1.toShort(),
        activityId = row[OmsOrderItemTable.activityId],
        activityPrice = row[OmsOrderItemTable.activityPrice],
        categoryId = row[OmsOrderItemTable.categoryId],
        brandId = row[OmsOrderItemTable.brandId],
        createdAt = row[OmsOrderItemTable.createdAt],
        version = row[OmsOrderItemTable.version],
    )

    private fun toLogRecord(row: ResultRow): OrderStatusLogRecord = OrderStatusLogRecord(
        id = row[OmsOrderStatusLogTable.id],
        orderId = row[OmsOrderStatusLogTable.orderId],
        orderNo = row[OmsOrderStatusLogTable.orderNo],
        fromStatus = row[OmsOrderStatusLogTable.fromStatus].toInt(),
        toStatus = row[OmsOrderStatusLogTable.toStatus].toInt(),
        action = row[OmsOrderStatusLogTable.action],
        operatorType = row[OmsOrderStatusLogTable.operatorType].toInt(),
        operatorId = row[OmsOrderStatusLogTable.operatorId],
        operatorName = row[OmsOrderStatusLogTable.operatorName],
        reason = row[OmsOrderStatusLogTable.reason],
        createdAt = row[OmsOrderStatusLogTable.createdAt],
    )

    private fun toDeliveryRecord(row: ResultRow): OrderDeliveryRecord = OrderDeliveryRecord(
        id = row[OmsOrderDeliveryTable.id],
        orderId = row[OmsOrderDeliveryTable.orderId],
        orderNo = row[OmsOrderDeliveryTable.orderNo],
        expressCompanyCode = row[OmsOrderDeliveryTable.expressCompanyCode],
        expressCompanyName = row[OmsOrderDeliveryTable.expressCompanyName],
        trackingNo = row[OmsOrderDeliveryTable.trackingNo],
        deliveredAt = row[OmsOrderDeliveryTable.deliveredAt],
        deliveredBy = row[OmsOrderDeliveryTable.deliveredBy],
        remark = row[OmsOrderDeliveryTable.remark],
        modifyReason = row[OmsOrderDeliveryTable.modifyReason],
        modifiedAt = row[OmsOrderDeliveryTable.modifiedAt],
        version = row[OmsOrderDeliveryTable.version],
    )

    private fun <T> chunkedIds(ids: Collection<T>, size: Int = 1000): List<List<T>> =
        ids.toList().distinct().chunked(size)
}
