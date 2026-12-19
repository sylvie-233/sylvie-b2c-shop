package com.sylvie.shop.aftersale.application

import com.sylvie.shop.aftersale.api.AfterSaleCreatedEvent
import com.sylvie.shop.aftersale.api.AfterSaleUpdatedEvent

import com.sylvie.shop.aftersale.infrastructure.AfterSaleTable
import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.order.api.OrderItemSnapshot
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.RefundCommand
import com.sylvie.shop.payment.api.RefundFailedEvent
import com.sylvie.shop.payment.api.RefundResult
import com.sylvie.shop.payment.api.RefundSucceededEvent
import com.sylvie.shop.platform.cache.LockExecutor
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.BizNoGenerator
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
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ProductQuery
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.slf4j.LoggerFactory
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Duration
import java.time.LocalDateTime

class AfterSaleService(
    private val orderApi: OrderAftersaleApi,
    private val paymentApi: PaymentApi,
    private val inventoryCommand: InventoryCommand,
    private val productQuery: ProductQuery,
    private val settingProvider: SettingProvider,
    private val eventPublisher: EventPublisher,
    private val bizNoGenerator: BizNoGenerator,
    private val lockExecutor: LockExecutor? = null,
    private val repository: AfterSaleRepository = AfterSaleRepository(),
) {
    private val log = LoggerFactory.getLogger(AfterSaleService::class.java)

    // ==================== 前台：申请 / 列表 / 详情 ====================

    suspend fun apply(userId: Long, req: ApplyAfterSaleRequest): AfterSaleDetailDto {
        val prepared = withContext(Dispatchers.IO) { prepareApply(userId, req) }
        withContext(Dispatchers.IO) {
            val lock = lockExecutor
            if (lock != null) {
                lock.withLock("aftersale:apply:${prepared.item.id}", waitSeconds = 3, leaseSeconds = 15) {
                    dbTxBlocking { persistApply(prepared) }
                } ?: bizError(ErrorCodes.CONFLICT, "操作过于频繁，请稍后重试")
            } else {
                dbTxBlocking { persistApply(prepared) }
            }
        }
        return detailPortal(userId, prepared.afterSaleNo)
    }

    private suspend fun prepareApply(userId: Long, req: ApplyAfterSaleRequest): PreparedApply {
        val orderNo = req.orderNo.trim()
        if (orderNo.isEmpty()) paramError("订单号不能为空", "orderNo")
        if (orderNo.length > 32) paramError("订单号过长", "orderNo")
        if (req.orderItemId <= 0) paramError("订单商品不能为空", "orderItemId")
        if (req.type !in 0..2) bizError(ErrorCodes.AFTER_SALE_ITEM_INVALID, "售后类型不合法")

        val reasonCode = req.reasonCode.trim()
        if (reasonCode.isEmpty()) paramError("请选择售后原因", "reasonCode")
        if (reasonCode.length > 32) paramError("售后原因编码过长", "reasonCode")
        val reasonTextInput = req.reasonText?.trim()?.takeIf { it.isNotEmpty() }
        if (reasonTextInput != null && reasonTextInput.length > 128) {
            paramError("售后原因说明不能超过 128 字", "reasonText")
        }
        val reasonText = reasonTextInput ?: reasonCode
        val description = req.description?.trim().orEmpty()
        if (description.length > 500) paramError("问题描述不能超过 500 字", "description")
        val images = req.images.orEmpty().map { it.trim() }.filter { it.isNotEmpty() }
        if (images.size > 5) paramError("凭证图片最多 5 张", "images")
        val imagesJson = EventPayloads.encode(images)
        if (imagesJson.length > 2048) paramError("凭证图片内容过长", "images")

        val order = orderApi.getOrder(orderNo)
            ?: bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "订单不存在或无权操作")
        if (order.userId != userId || order.orderNo != orderNo) {
            bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "订单不存在或无权操作")
        }
        val item = orderApi.getOrderItem(req.orderItemId)
            ?: bizError(ErrorCodes.AFTER_SALE_ITEM_INVALID, "订单商品不存在")
        if (item.orderId != order.id || item.orderNo != orderNo || item.userId != userId) {
            bizError(ErrorCodes.AFTER_SALE_ITEM_INVALID, "订单商品不存在")
        }

        if (dbQuery { repository.countActiveByOrderItem(req.orderItemId) } > 0) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "该商品有处理中的售后")
        }

        val eligibility = orderApi.canApplyAfterSale(orderNo, req.orderItemId, req.type)
        if (!eligibility.allowed) {
            val reason = eligibility.reason.ifBlank { "当前订单状态不可申请售后" }
            val expiredKeys = listOf("过期", "超时", "时限", "期限", "天数", "超过", "超出", "expired")
            val expired = expiredKeys.any { reason.contains(it, ignoreCase = true) }
            if (expired) bizError(ErrorCodes.AFTER_SALE_EXPIRED, reason) else bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, reason)
        }
        val maxQty = eligibility.maxQty
        if (req.quantity < 1 || req.quantity > maxQty) {
            paramError("申请数量需在 1-$maxQty 之间", "quantity")
        }
        val maxAmount = Money.positiveOrZero(eligibility.maxAmount)
        val rawAmount = req.applyAmount?.trim()?.takeIf { it.isNotEmpty() }
        val applyAmount: BigDecimal = when {
            req.type == AfterSaleType.EXCHANGE -> Money.ZERO
            rawAmount != null -> {
                val amount = Money.of(rawAmount)
                if (amount.signum() <= 0 || amount > maxAmount) {
                    bizError(ErrorCodes.AFTER_SALE_AMOUNT_EXCEEDED, "申请金额需大于 0 且不超过可退金额")
                }
                amount
            }
            else -> {
                val computed = if (item.quantity > 0 && item.payAmount.signum() > 0) {
                    item.payAmount.multiply(BigDecimal(req.quantity))
                        .divide(BigDecimal(item.quantity), 2, RoundingMode.HALF_UP)
                } else {
                    Money.ZERO
                }
                val capped = if (computed > maxAmount) maxAmount else computed
                Money.of(capped)
            }
        }

        return PreparedApply(
            afterSaleNo = bizNoGenerator.next("AS"),
            userId = userId,
            order = order,
            item = item,
            type = req.type,
            reasonCode = reasonCode,
            reasonText = reasonText,
            description = description,
            imagesJson = imagesJson,
            quantity = req.quantity,
            applyAmount = applyAmount,
        )
    }

    private fun persistApply(p: PreparedApply): Long {
        val maxTimes = settingProvider.getInt("aftersale_max_times_per_item", 2)
        if (repository.countActiveByOrderItem(p.item.id) > 0) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "该商品有处理中的售后")
        }
        if (repository.countAllByOrderItem(p.item.id) >= maxTimes) {
            bizError(ErrorCodes.AFTER_SALE_LIMIT_EXCEEDED, "该商品售后申请次数已达上限")
        }
        val newId = AfterSaleTable.insertAudited {
            it[AfterSaleTable.afterSaleNo] = p.afterSaleNo
            it[AfterSaleTable.orderId] = p.order.id
            it[AfterSaleTable.orderNo] = p.order.orderNo
            it[AfterSaleTable.orderItemId] = p.item.id
            it[AfterSaleTable.userId] = p.userId
            it[AfterSaleTable.type] = p.type.toShort()
            it[AfterSaleTable.reasonCode] = p.reasonCode
            it[AfterSaleTable.reasonText] = p.reasonText
            it[AfterSaleTable.description] = p.description
            it[AfterSaleTable.imagesJson] = p.imagesJson
            it[AfterSaleTable.quantity] = p.quantity
            it[AfterSaleTable.applyAmount] = Money.of(p.applyAmount)
            it[AfterSaleTable.approvedAmount] = Money.ZERO
            it[AfterSaleTable.refundNo] = ""
            it[AfterSaleTable.refundAmount] = Money.ZERO
            it[AfterSaleTable.returnCompanyName] = ""
            it[AfterSaleTable.returnTrackingNo] = ""
            it[AfterSaleTable.returnShippedAt] = null
            it[AfterSaleTable.status] = AfterSaleStatus.PENDING.toShort()
            it[AfterSaleTable.rejectReason] = ""
            it[AfterSaleTable.auditedBy] = 0
            it[AfterSaleTable.auditedAt] = null
            it[AfterSaleTable.receivedAt] = null
            it[AfterSaleTable.exchangeCompanyName] = ""
            it[AfterSaleTable.exchangeTrackingNo] = ""
            it[AfterSaleTable.exchangeDeliveredAt] = null
            it[AfterSaleTable.finishedAt] = null
            it[AfterSaleTable.closeReason] = ""
            it[AfterSaleTable.appealStatus] = 0
            it[AfterSaleTable.appealText] = ""
            it[AfterSaleTable.appealAt] = null
        } get AfterSaleTable.id

        repository.insertLog(
            afterSaleId = newId,
            afterSaleNoValue = p.afterSaleNo,
            fromStatus = AfterSaleStatus.PENDING,
            toStatus = AfterSaleStatus.PENDING,
            action = "提交申请",
            operatorType = AfterSaleOperatorType.USER,
            operatorId = p.userId,
            operatorName = "会员",
            remark = p.reasonText,
        )
        val marked = orderApi.markAfterSaleInProgress(p.order.orderNo, p.afterSaleNo)
        if (!marked) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "订单状态已变更，无法申请售后")
        }
        eventPublisher.publish(
            Topics.AFTER_SALE_CREATED,
            EventPayloads.encode(
                AfterSaleCreatedEvent(
                    afterSaleNo = p.afterSaleNo,
                    orderNo = p.order.orderNo,
                    userId = p.userId,
                    type = p.type,
                    status = AfterSaleStatus.PENDING,
                )
            ),
        )
        return newId
    }

    suspend fun listPortal(userId: Long, status: Int?, query: PageQuery): PageResult<AfterSaleListItemDto> {
        if (status != null) validateStatus(status)
        val (rows, total) = dbQuery { repository.listPortal(userId, status, query) }
        val itemMap = loadOrderItemMap(rows)
        val list = rows.map { row ->
            val info = itemMap[row.orderItemId]?.let { enrichProductInfo(it) } ?: Triple("", "", "")
            AfterSaleListItemDto(
                afterSaleNo = row.afterSaleNo,
                orderNo = row.orderNo,
                orderItemId = row.orderItemId,
                type = row.type,
                status = row.status,
                reasonText = row.reasonText,
                quantity = row.quantity,
                applyAmount = Money.format(row.applyAmount),
                approvedAmount = Money.format(row.approvedAmount),
                refundAmount = Money.format(row.refundAmount),
                productName = info.first,
                skuName = info.second,
                imageUrl = info.third,
                createdAt = TimeUtils.formatIso(row.createdAt) ?: "",
                updatedAt = TimeUtils.formatIso(row.updatedAt) ?: "",
                appealStatus = row.appealStatus,
            )
        }
        return PageResult.of(list, total, query)
    }

    suspend fun detailPortal(userId: Long, afterSaleNo: String): AfterSaleDetailDto {
        val (row, logs) = dbQuery {
            val row = repository.findByNo(afterSaleNo)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            if (row.userId != userId) bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "无权操作该售后单")
            row to repository.loadLogs(row.id)
        }
        return buildDetail(row, logs)
    }

    // ==================== 前台：取消 / 寄回 / 申诉 ====================

    suspend fun cancelPortal(userId: Long, afterSaleNo: String, req: CancelAfterSaleRequest): AfterSaleDetailDto {
        val reason = req.reason?.trim()?.takeIf { it.isNotEmpty() } ?: "用户取消"
        if (reason.length > 255) paramError("取消原因不能超过 255 字", "reason")
        dbTx {
            val row = repository.findByNo(afterSaleNo)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            if (row.userId != userId) bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "无权操作该售后单")
            if (row.status != AfterSaleStatus.PENDING && row.status != AfterSaleStatus.WAITING_RETURN) {
                bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可取消")
            }
            val updated = AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq row.id) and
                    (AfterSaleTable.status eq row.status.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                it[AfterSaleTable.status] = AfterSaleStatus.CLOSED.toShort()
                it[AfterSaleTable.closeReason] = reason
            }
            if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
            repository.insertLog(
                row.id, row.afterSaleNo, row.status, AfterSaleStatus.CLOSED, "用户取消",
                AfterSaleOperatorType.USER, userId, "会员", reason,
            )
            orderApi.cancelAfterSale(row.orderNo, row.afterSaleNo)
            publishUpdated(row, AfterSaleStatus.CLOSED, reason)
        }
        return detailPortal(userId, afterSaleNo)
    }

    suspend fun shipBackPortal(userId: Long, afterSaleNo: String, req: ShipBackAfterSaleRequest): AfterSaleDetailDto {
        val companyName = req.companyName.trim()
        val trackingNo = req.trackingNo.trim()
        Validators.requireLength(companyName, 1, 64, "companyName")
        Validators.requireLength(trackingNo, 1, 64, "trackingNo")
        dbTx {
            val row = repository.findByNo(afterSaleNo)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            if (row.userId != userId) bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "无权操作该售后单")
            if (row.type !in listOf(AfterSaleType.RETURN_REFUND, AfterSaleType.EXCHANGE) ||
                row.status != AfterSaleStatus.WAITING_RETURN
            ) {
                bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可寄回")
            }
            val now = TimeUtils.now()
            val updated = AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq row.id) and
                    (AfterSaleTable.status eq AfterSaleStatus.WAITING_RETURN.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                it[AfterSaleTable.status] = AfterSaleStatus.WAITING_RECEIVE.toShort()
                it[AfterSaleTable.returnCompanyName] = companyName
                it[AfterSaleTable.returnTrackingNo] = trackingNo
                it[AfterSaleTable.returnShippedAt] = now
                it[AfterSaleTable.closeReason] = ""
            }
            if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
            repository.insertLog(
                row.id, row.afterSaleNo, AfterSaleStatus.WAITING_RETURN, AfterSaleStatus.WAITING_RECEIVE,
                "寄回商品", AfterSaleOperatorType.USER, userId, "会员", "$companyName $trackingNo".take(255),
            )
            publishUpdated(row, AfterSaleStatus.WAITING_RECEIVE)
        }
        return detailPortal(userId, afterSaleNo)
    }

    suspend fun appealPortal(userId: Long, afterSaleNo: String, req: AppealAfterSaleRequest): AfterSaleDetailDto {
        val reason = req.reason.trim()
        if (reason.isEmpty()) paramError("申诉原因不能为空", "reason")
        if (reason.length > 500) paramError("申诉原因不能超过 500 字", "reason")
        dbTx {
            val row = repository.findByNo(afterSaleNo)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            if (row.userId != userId) bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "无权操作该售后单")
            if (row.status != AfterSaleStatus.REJECTED || row.appealStatus != 0) {
                bizError(ErrorCodes.AFTER_SALE_APPEAL_INVALID, "当前售后状态不可申诉")
            }
            val now = TimeUtils.now()
            val updated = AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq row.id) and
                    (AfterSaleTable.status eq AfterSaleStatus.REJECTED.toShort()) and
                    (AfterSaleTable.appealStatus eq 0.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                it[AfterSaleTable.status] = AfterSaleStatus.PENDING.toShort()
                it[AfterSaleTable.appealStatus] = 1.toShort()
                it[AfterSaleTable.appealText] = reason
                it[AfterSaleTable.appealAt] = now
                it[AfterSaleTable.rejectReason] = ""
                it[AfterSaleTable.auditedBy] = 0
                it[AfterSaleTable.auditedAt] = null
            }
            if (updated == 0) bizError(ErrorCodes.AFTER_SALE_APPEAL_INVALID, "当前售后状态不可申诉")
            repository.insertLog(
                row.id, row.afterSaleNo, AfterSaleStatus.REJECTED, AfterSaleStatus.PENDING,
                "用户申诉", AfterSaleOperatorType.USER, userId, "会员", reason.take(255),
            )
            val marked = orderApi.markAfterSaleInProgress(row.orderNo, row.afterSaleNo)
            if (!marked) bizError(ErrorCodes.AFTER_SALE_NOT_ALLOWED, "订单状态已变更，无法申诉")
            publishUpdated(row, AfterSaleStatus.PENDING, reason.take(255))
        }
        return detailPortal(userId, afterSaleNo)
    }

    // ==================== 后台：列表 / 详情 / 统计 ====================

    suspend fun listAdmin(filter: AdminAfterSaleFilter, query: PageQuery): PageResult<AdminAfterSaleItemDto> {
        filter.status?.let { validateStatus(it) }
        filter.type?.let { validateType(it) }
        val start = filter.startDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateStart(it) }
        val end = filter.endDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateEnd(it) }
        if (start != null && end != null && start.isAfter(end)) {
            paramError("开始日期不能晚于结束日期", "startDate")
        }
        val (rows, total) = dbQuery { repository.listAdmin(filter, start, end, query) }
        val itemMap = loadOrderItemMap(rows)
        val now = TimeUtils.now()
        val timeoutHours = settingProvider.getInt("aftersale_audit_timeout_hours", 72)
        val list = rows.map { row ->
            val info = itemMap[row.orderItemId]?.let { enrichProductInfo(it) } ?: Triple("", "", "")
            val (remaining, overdue) = computeRemaining(row, now, timeoutHours)
            AdminAfterSaleItemDto(
                afterSaleNo = row.afterSaleNo,
                orderNo = row.orderNo,
                orderItemId = row.orderItemId,
                type = row.type,
                status = row.status,
                reasonText = row.reasonText,
                quantity = row.quantity,
                applyAmount = Money.format(row.applyAmount),
                approvedAmount = Money.format(row.approvedAmount),
                refundAmount = Money.format(row.refundAmount),
                productName = info.first,
                skuName = info.second,
                imageUrl = info.third,
                createdAt = TimeUtils.formatIso(row.createdAt) ?: "",
                updatedAt = TimeUtils.formatIso(row.updatedAt) ?: "",
                appealStatus = row.appealStatus,
                userId = row.userId,
                description = row.description,
                images = row.images(),
                rejectReason = row.rejectReason,
                auditedAt = TimeUtils.formatIso(row.auditedAt),
                remainingHours = remaining,
                overdue = overdue,
                refundNo = row.refundNo,
                returnCompanyName = row.returnCompanyName,
                returnTrackingNo = row.returnTrackingNo,
            )
        }
        return PageResult.of(list, total, query)
    }

    suspend fun detailAdmin(afterSaleNo: String): AfterSaleDetailDto {
        val (row, logs) = dbQuery {
            val row = repository.findByNo(afterSaleNo)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            row to repository.loadLogs(row.id)
        }
        return buildDetail(row, logs)
    }

    suspend fun stats(startDate: String?, endDate: String?): AfterSaleStatsDto {
        val start = startDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateStart(it) }
        val end = endDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateEnd(it) }
        if (start != null && end != null && start.isAfter(end)) {
            paramError("开始日期不能晚于结束日期", "startDate")
        }
        val rows = dbQuery { repository.listForStats(start, end) }
        val total = rows.size.toLong()
        val pending = rows.count { it.status in 0..4 }.toLong()
        val completed = rows.count { it.status == AfterSaleStatus.COMPLETED }.toLong()
        val rejected = rows.count { it.status == AfterSaleStatus.REJECTED }.toLong()
        val refundTotal = Money.sum(rows.map { it.refundAmount })

        val byReason = rows.groupBy { it.reasonCode }.map { (reasonCode, group) ->
            val reasonText = group.groupingBy { it.reasonText }.eachCount()
                .maxByOrNull { it.value }?.key ?: ""
            AfterSaleReasonStatDto(
                reasonCode = reasonCode,
                reasonText = reasonText,
                count = group.size.toLong(),
                amount = Money.format(Money.sum(group.map { it.refundAmount })),
            )
        }.sortedWith(compareByDescending<AfterSaleReasonStatDto> { it.count }.thenBy { it.reasonCode })

        val byType = listOf(AfterSaleType.REFUND_ONLY, AfterSaleType.RETURN_REFUND, AfterSaleType.EXCHANGE).map { t ->
            AfterSaleTypeStatDto(type = t, count = rows.count { it.type == t }.toLong())
        }

        val terminal = rows.filter { it.status == AfterSaleStatus.COMPLETED || it.status == AfterSaleStatus.REJECTED || it.status == AfterSaleStatus.CLOSED }
        val avgHandleHours = if (terminal.isEmpty()) {
            0.0
        } else {
            val totalMillis = terminal.sumOf { row ->
                val endTime = row.finishedAt ?: row.updatedAt
                Duration.between(row.createdAt, endTime).toMillis().coerceAtLeast(0L)
            }
            BigDecimal(totalMillis)
                .divide(BigDecimal(terminal.size.toLong() * 3_600_000L), 2, RoundingMode.HALF_UP)
                .toDouble()
        }
        return AfterSaleStatsDto(
            total = total,
            pending = pending,
            completed = completed,
            rejected = rejected,
            refundAmountTotal = Money.format(refundTotal),
            byReason = byReason,
            byType = byType,
            avgHandleHours = avgHandleHours,
        )
    }

    // ==================== 后台：审核 / 收货 / 退款 / 换货 ====================

    suspend fun auditAdmin(afterSaleNo: String, req: AuditAfterSaleRequest, actor: AdminActor): AfterSaleDetailDto {
        val row = dbQuery { repository.findByNo(afterSaleNo) }
            ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
        if (row.status != AfterSaleStatus.PENDING) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可审核")
        }
        if (!req.approved) {
            val rejectReason = req.rejectReason?.trim().orEmpty()
            if (rejectReason.isEmpty()) paramError("拒绝原因不能为空", "rejectReason")
            if (rejectReason.length > 255) paramError("拒绝原因不能超过 255 字", "rejectReason")
            dbTx {
                val cur = repository.findById(row.id)
                    ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
                if (cur.status != AfterSaleStatus.PENDING) {
                    bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可审核")
                }
                val now = TimeUtils.now()
                val updated = AfterSaleTable.updateAudited({
                    (AfterSaleTable.id eq cur.id) and
                        (AfterSaleTable.status eq AfterSaleStatus.PENDING.toShort()) and
                        AfterSaleTable.notDeleted()
                }) {
                    it[AfterSaleTable.status] = AfterSaleStatus.REJECTED.toShort()
                    it[AfterSaleTable.rejectReason] = rejectReason
                    it[AfterSaleTable.auditedBy] = actor.id
                    it[AfterSaleTable.auditedAt] = now
                }
                if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
                repository.insertLog(
                    cur.id, cur.afterSaleNo, AfterSaleStatus.PENDING, AfterSaleStatus.REJECTED,
                    "拒绝售后", AfterSaleOperatorType.ADMIN, actor.id, actor.name, rejectReason,
                )
                orderApi.cancelAfterSale(cur.orderNo, cur.afterSaleNo)
                publishUpdated(cur, AfterSaleStatus.REJECTED, rejectReason)
            }
            return detailAdmin(afterSaleNo)
        }

        val approvedAmount: BigDecimal = when {
            row.type == AfterSaleType.EXCHANGE -> {
                val raw = req.approvedAmount?.trim()?.takeIf { it.isNotEmpty() }
                if (raw != null) {
                    val value = Money.of(raw)
                    if (value.signum() != 0) {
                        bizError(ErrorCodes.AFTER_SALE_AMOUNT_EXCEEDED, "换货售后审核金额必须为 0")
                    }
                }
                Money.ZERO
            }
            else -> {
                val raw = req.approvedAmount?.trim()?.takeIf { it.isNotEmpty() }
                val amount = if (raw != null) Money.of(raw) else row.applyAmount
                if (amount.signum() <= 0 || amount > row.applyAmount) {
                    bizError(ErrorCodes.AFTER_SALE_AMOUNT_EXCEEDED, "审核金额需大于 0 且不超过申请金额")
                }
                Money.of(amount)
            }
        }

        val outcome = doApprove(row.id, approvedAmount, AfterSaleOperatorType.ADMIN, actor.id, actor.name, "同意售后")
        if (!outcome.success) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
        }
        if (row.type == AfterSaleType.REFUND_ONLY) {
            executeRefund(row.id, outcome.approvedAmount, AfterSaleOperatorType.ADMIN, actor.id, actor.name)
        }
        return detailAdmin(afterSaleNo)
    }

    private suspend fun doApprove(
        afterSaleId: Long,
        approvedAmount: BigDecimal,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
        action: String,
    ): ApprovedResult = dbTx {
        val row = repository.findById(afterSaleId) ?: return@dbTx ApprovedResult(false, null)
        if (row.status != AfterSaleStatus.PENDING) return@dbTx ApprovedResult(false, row)
        val target = when (row.type) {
            AfterSaleType.REFUND_ONLY -> AfterSaleStatus.REFUNDING
            AfterSaleType.RETURN_REFUND -> AfterSaleStatus.WAITING_RETURN
            AfterSaleType.EXCHANGE -> AfterSaleStatus.WAITING_RETURN
            else -> return@dbTx ApprovedResult(false, row)
        }
        val amount = if (row.type == AfterSaleType.EXCHANGE) Money.ZERO else Money.of(approvedAmount)
        val now = TimeUtils.now()
        val updated = AfterSaleTable.updateAudited({
            (AfterSaleTable.id eq row.id) and
                (AfterSaleTable.status eq AfterSaleStatus.PENDING.toShort()) and
                AfterSaleTable.notDeleted()
        }) {
            it[AfterSaleTable.status] = target.toShort()
            it[AfterSaleTable.approvedAmount] = amount
            it[AfterSaleTable.auditedBy] = operatorId
            it[AfterSaleTable.auditedAt] = now
            it[AfterSaleTable.rejectReason] = ""
        }
        if (updated == 0) return@dbTx ApprovedResult(false, row)
        val remark = when (row.type) {
            AfterSaleType.REFUND_ONLY -> "同意退款 ¥${Money.format(amount)}"
            AfterSaleType.RETURN_REFUND -> "同意退货退款 ¥${Money.format(amount)}"
            else -> "同意换货"
        }
        repository.insertLog(
            row.id, row.afterSaleNo, AfterSaleStatus.PENDING, target,
            action, operatorType, operatorId, operatorName, remark,
        )
        publishUpdated(row, target, remark)
        ApprovedResult(true, row, target, amount)
    }

    suspend fun confirmReceiptAdmin(afterSaleNo: String, req: ConfirmReceiptRequest, actor: AdminActor): AfterSaleDetailDto {
        val row = dbQuery { repository.findByNo(afterSaleNo) }
            ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
        if (row.status != AfterSaleStatus.WAITING_RECEIVE) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可确认收货")
        }
        val remarkRaw = req.remark?.trim().orEmpty()
        if (remarkRaw.length > 255) paramError("备注不能超过 255 字", "remark")

        if (!req.received) {
            val reason = remarkRaw.ifEmpty { "商品影响二次销售，已退回" }
            dbTx {
                val cur = repository.findById(row.id)
                    ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
                if (cur.status != AfterSaleStatus.WAITING_RECEIVE) {
                    bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可确认收货")
                }
                val updated = AfterSaleTable.updateAudited({
                    (AfterSaleTable.id eq cur.id) and
                        (AfterSaleTable.status eq AfterSaleStatus.WAITING_RECEIVE.toShort()) and
                        AfterSaleTable.notDeleted()
                }) {
                    it[AfterSaleTable.status] = AfterSaleStatus.WAITING_RETURN.toShort()
                    it[AfterSaleTable.closeReason] = reason
                }
                if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
                repository.insertLog(
                    cur.id, cur.afterSaleNo, AfterSaleStatus.WAITING_RECEIVE, AfterSaleStatus.WAITING_RETURN,
                    "退回商品", AfterSaleOperatorType.ADMIN, actor.id, actor.name, reason,
                )
                publishUpdated(cur, AfterSaleStatus.WAITING_RETURN, reason)
            }
            return detailAdmin(afterSaleNo)
        }

        if (row.type == AfterSaleType.EXCHANGE) {
            val item = orderApi.getOrderItem(row.orderItemId)
                ?: bizError(ErrorCodes.AFTER_SALE_ITEM_INVALID, "订单商品不存在")
            dbTx {
                val cur = repository.findById(row.id)
                    ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
                if (cur.status != AfterSaleStatus.WAITING_RECEIVE || cur.type != AfterSaleType.EXCHANGE) {
                    bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可确认收货")
                }
                val now = TimeUtils.now()
                val updated = AfterSaleTable.updateAudited({
                    (AfterSaleTable.id eq cur.id) and
                        (AfterSaleTable.status eq AfterSaleStatus.WAITING_RECEIVE.toShort()) and
                        AfterSaleTable.notDeleted()
                }) {
                    it[AfterSaleTable.status] = AfterSaleStatus.EXCHANGE_PENDING.toShort()
                    it[AfterSaleTable.receivedAt] = now
                }
                if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
                restoreStock(item.skuId, cur.quantity, cur.orderNo, "换货退回入库", actor.id)
                repository.insertLog(
                    cur.id, cur.afterSaleNo, AfterSaleStatus.WAITING_RECEIVE, AfterSaleStatus.EXCHANGE_PENDING,
                    "确认收货", AfterSaleOperatorType.ADMIN, actor.id, actor.name,
                    remarkRaw.ifEmpty { "确认收到退回商品，待换货发货" },
                )
                publishUpdated(cur, AfterSaleStatus.EXCHANGE_PENDING, remarkRaw.ifEmpty { "待换货发货" })
            }
            return detailAdmin(afterSaleNo)
        }

        if (row.type != AfterSaleType.RETURN_REFUND) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后类型不支持确认收货")
        }
        dbTx {
            val cur = repository.findById(row.id)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            if (cur.status != AfterSaleStatus.WAITING_RECEIVE) {
                bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可确认收货")
            }
            val now = TimeUtils.now()
            val updated = AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq cur.id) and
                    (AfterSaleTable.status eq AfterSaleStatus.WAITING_RECEIVE.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                it[AfterSaleTable.status] = AfterSaleStatus.REFUNDING.toShort()
                it[AfterSaleTable.receivedAt] = now
            }
            if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
            repository.insertLog(
                cur.id, cur.afterSaleNo, AfterSaleStatus.WAITING_RECEIVE, AfterSaleStatus.REFUNDING,
                "确认收货", AfterSaleOperatorType.ADMIN, actor.id, actor.name,
                remarkRaw.ifEmpty { "确认收到退货，发起退款" },
            )
            publishUpdated(cur, AfterSaleStatus.REFUNDING, remarkRaw.ifEmpty { "确认收货，退款中" })
        }
        executeRefund(row.id, row.approvedAmount, AfterSaleOperatorType.ADMIN, actor.id, actor.name)
        return detailAdmin(afterSaleNo)
    }

    suspend fun refundAdmin(afterSaleNo: String, req: RefundAfterSaleRequest, actor: AdminActor): AfterSaleDetailDto {
        val row = dbQuery { repository.findByNo(afterSaleNo) }
            ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
        if (row.type == AfterSaleType.EXCHANGE) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "换货售后不支持退款")
        }
        if (row.status != AfterSaleStatus.REFUNDING) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "当前售后状态不可执行退款")
        }
        val rawAmount = req.amount?.trim()?.takeIf { it.isNotEmpty() }
        val amount = if (rawAmount != null) Money.of(rawAmount) else row.approvedAmount
        if (row.refundAmount.signum() <= 0) {
            if (amount.signum() <= 0 || row.approvedAmount.signum() <= 0 || amount > row.approvedAmount) {
                bizError(ErrorCodes.AFTER_SALE_AMOUNT_EXCEEDED, "退款金额需大于 0 且不超过审核金额")
            }
        }
        executeRefund(row.id, amount, AfterSaleOperatorType.ADMIN, actor.id, actor.name)
        return detailAdmin(afterSaleNo)
    }

    suspend fun exchangeDeliverAdmin(afterSaleNo: String, req: ExchangeDeliverRequest, actor: AdminActor): AfterSaleDetailDto {
        val companyName = req.companyName.trim()
        val trackingNo = req.trackingNo.trim()
        Validators.requireLength(companyName, 1, 64, "companyName")
        Validators.requireLength(trackingNo, 1, 64, "trackingNo")
        val row = dbQuery { repository.findByNo(afterSaleNo) }
            ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
        if (row.type != AfterSaleType.EXCHANGE || row.status != AfterSaleStatus.EXCHANGE_PENDING) {
            bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "仅换货待发货状态可执行换货发货")
        }
        val item = orderApi.getOrderItem(row.orderItemId)
            ?: bizError(ErrorCodes.AFTER_SALE_ITEM_INVALID, "订单商品不存在")
        val stockInfo = inventoryCommand.getStocks(listOf(item.skuId))[item.skuId]
        if (stockInfo != null && stockInfo.available < row.quantity) {
            bizError(ErrorCodes.STOCK_NOT_ENOUGH, "库存不足，无法换货发货")
        }
        dbTx {
            val cur = repository.findById(row.id)
                ?: bizError(ErrorCodes.AFTER_SALE_NOT_FOUND, "售后单不存在")
            if (cur.type != AfterSaleType.EXCHANGE || cur.status != AfterSaleStatus.EXCHANGE_PENDING) {
                bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "仅换货待发货状态可执行换货发货")
            }
            val now = TimeUtils.now()
            val updated = AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq cur.id) and
                    (AfterSaleTable.type eq AfterSaleType.EXCHANGE.toShort()) and
                    (AfterSaleTable.status eq AfterSaleStatus.EXCHANGE_PENDING.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                it[AfterSaleTable.status] = AfterSaleStatus.COMPLETED.toShort()
                it[AfterSaleTable.exchangeCompanyName] = companyName
                it[AfterSaleTable.exchangeTrackingNo] = trackingNo
                it[AfterSaleTable.exchangeDeliveredAt] = now
                it[AfterSaleTable.finishedAt] = now
            }
            if (updated == 0) bizError(ErrorCodes.AFTER_SALE_STATUS_INVALID, "售后单状态已变更，请刷新重试")
            inventoryCommand.adjust(item.skuId, 1, cur.quantity, "换货重新发货", actor.id)
            repository.insertLog(
                cur.id, cur.afterSaleNo, AfterSaleStatus.EXCHANGE_PENDING, AfterSaleStatus.COMPLETED,
                "换货发货", AfterSaleOperatorType.ADMIN, actor.id, actor.name, "$companyName $trackingNo".take(255),
            )
            val completed = orderApi.completeAfterSale(
                cur.orderNo, cur.orderItemId, cur.afterSaleNo, AfterSaleType.EXCHANGE, 0, Money.ZERO,
            )
            if (!completed) log.warn("换货完成回写订单返回 false afterSaleNo={}", cur.afterSaleNo)
            publishUpdated(cur, AfterSaleStatus.COMPLETED, "换货已重新发货")
        }
        return detailAdmin(afterSaleNo)
    }

    // ==================== 退款执行核心（同步路径） ====================

    private suspend fun executeRefund(
        afterSaleId: Long,
        requestedAmount: BigDecimal,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
    ): Boolean {
        val row = dbQuery { repository.findById(afterSaleId) } ?: return false
        if (row.status == AfterSaleStatus.COMPLETED) return true
        if (row.status != AfterSaleStatus.REFUNDING) {
            log.warn("售后单 {} 当前状态 {} 不可执行退款", row.afterSaleNo, row.status)
            return false
        }
        if (row.refundAmount.signum() > 0) {
            return try {
                completeAfterRefund(row.id, row.refundNo, row.refundAmount, operatorType, operatorId, operatorName)
            } catch (e: Throwable) {
                log.error("售后单 {} 已退款但完成回写失败: {}", row.afterSaleNo, e.message)
                runCatching {
                    dbTx { appendCompletionFailureLogTx(row, row.refundNo, e.message ?: "售后完成失败", operatorType, operatorId, operatorName) }
                }
                false
            }
        }

        val result: RefundResult = try {
            if (row.refundNo.isNotBlank()) {
                try {
                    paymentApi.retryRefund(row.refundNo)
                } catch (e: BizException) {
                    log.warn("重试退款单 {} 失败（{}），按售后单幂等查询退款结果", row.refundNo, e.message)
                    createRefundFor(row, requestedAmount, operatorType, operatorId)
                }
            } else {
                createRefundFor(row, requestedAmount, operatorType, operatorId)
            }
        } catch (e: Throwable) {
            val message = e.message?.takeIf { it.isNotBlank() } ?: "退款调用失败"
            recordRefundFailure(row, "", message, operatorType, operatorId, operatorName)
            return false
        }

        if (!result.success) {
            val snapshot = result.refund
            val message = result.message.ifBlank { snapshot.errorMsg.ifBlank { "退款失败" } }
            recordRefundFailure(row, snapshot.refundNo, message, operatorType, operatorId, operatorName)
            return false
        }

        val snapshot = result.refund
        val refundNo = snapshot.refundNo.ifBlank { row.refundNo }
        val actualAmount = Money.of(if (snapshot.amount.signum() > 0) snapshot.amount else requestedAmount)
        runCatching { recordRefundSuccess(row.id, refundNo, actualAmount) }
            .onFailure { log.warn("记录退款成功信息失败 afterSaleNo={}: {}", row.afterSaleNo, it.message) }
        return try {
            completeAfterRefund(row.id, refundNo, actualAmount, operatorType, operatorId, operatorName)
        } catch (e: Throwable) {
            log.error("售后单 {} 退款成功后完成失败: {}", row.afterSaleNo, e.message)
            runCatching {
                dbTx { appendCompletionFailureLogTx(row, refundNo, e.message ?: "售后完成失败", operatorType, operatorId, operatorName) }
            }
            false
        }
    }

    private fun createRefundFor(
        row: AfterSaleEntity,
        amount: BigDecimal,
        operatorType: Int,
        operatorId: Long,
    ): RefundResult {
        val paymentNo = paymentApi.getPaymentByOrder(row.orderNo)?.paymentNo ?: ""
        return paymentApi.createRefund(
            RefundCommand(
                orderId = row.orderId,
                orderNo = row.orderNo,
                paymentNo = paymentNo,
                afterSaleNo = row.afterSaleNo,
                amount = Money.of(amount),
                reason = row.reasonText.ifBlank { row.reasonCode }.ifBlank { "售后退款" }.take(255),
                operatorType = operatorType,
                operatorId = operatorId,
            )
        )
    }

    private suspend fun recordRefundSuccess(afterSaleId: Long, refundNo: String, amount: BigDecimal) {
        dbTx<Unit> {
            val cur = repository.findById(afterSaleId) ?: return@dbTx
            if (cur.status != AfterSaleStatus.REFUNDING) return@dbTx
            AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq cur.id) and
                    (AfterSaleTable.status eq AfterSaleStatus.REFUNDING.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                if (refundNo.isNotBlank()) it[AfterSaleTable.refundNo] = refundNo.take(32)
                it[AfterSaleTable.refundAmount] = Money.of(amount)
            }
        }
    }

    private suspend fun recordRefundFailure(
        row: AfterSaleEntity,
        refundNo: String,
        error: String,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
    ) {
        runCatching {
            dbTx { recordFailureTx(row, refundNo, error, operatorType, operatorId, operatorName) }
        }.onFailure { log.warn("记录售后退款失败日志异常 afterSaleNo={}: {}", row.afterSaleNo, it.message) }
    }

    private fun recordFailureTx(
        row: AfterSaleEntity,
        refundNo: String,
        error: String,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
    ) {
        val cur = repository.findById(row.id) ?: return
        if (cur.status != AfterSaleStatus.REFUNDING) return
        val cleanRefundNo = refundNo.trim().take(32)
        if (cleanRefundNo.isNotEmpty() && cur.refundNo != cleanRefundNo) {
            val updated = AfterSaleTable.updateAudited({
                (AfterSaleTable.id eq cur.id) and
                    (AfterSaleTable.status eq AfterSaleStatus.REFUNDING.toShort()) and
                    AfterSaleTable.notDeleted()
            }) {
                it[AfterSaleTable.refundNo] = cleanRefundNo
            }
            if (updated == 0) return
        }
        val finalRefundNo = cleanRefundNo.ifEmpty { cur.refundNo }
        val prefix = if (finalRefundNo.isNotEmpty()) "退款单 $finalRefundNo " else ""
        val remark = (prefix + error).take(255)
        val existing = repository.loadLogs(cur.id)
        val duplicate = existing.any { itemLog ->
            itemLog.action == "退款失败" &&
                (itemLog.remark == remark || (finalRefundNo.isNotEmpty() && itemLog.remark.contains(finalRefundNo)))
        }
        if (!duplicate) {
            repository.insertLog(
                cur.id, cur.afterSaleNo, AfterSaleStatus.REFUNDING, AfterSaleStatus.REFUNDING,
                "退款失败", operatorType, operatorId, operatorName, remark,
            )
        }
    }

    private fun appendCompletionFailureLogTx(
        row: AfterSaleEntity,
        refundNo: String,
        error: String,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
    ) {
        val cur = repository.findById(row.id) ?: return
        if (cur.status != AfterSaleStatus.REFUNDING) return
        val finalRefundNo = refundNo.ifBlank { cur.refundNo }.ifBlank { "-" }
        val remark = "退款单 $finalRefundNo 售后完成失败: $error".take(255)
        val existing = repository.loadLogs(cur.id)
        if (existing.any { it.action == "售后完成失败" && it.remark == remark }) return
        repository.insertLog(
            cur.id, cur.afterSaleNo, AfterSaleStatus.REFUNDING, AfterSaleStatus.REFUNDING,
            "售后完成失败", operatorType, operatorId, operatorName, remark,
        )
    }

    // 退款成功后推进售后单完成：条件更新 + 库存回补 + 订单回写 + 流水 + 事件，整块事务保证幂等。
    private suspend fun completeAfterRefund(
        afterSaleId: Long,
        refundNo: String,
        refundAmount: BigDecimal,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
    ): Boolean = dbTx {
        val row = repository.findById(afterSaleId) ?: return@dbTx false
        if (row.status == AfterSaleStatus.COMPLETED) return@dbTx true
        if (row.status != AfterSaleStatus.REFUNDING) return@dbTx false
        val finalRefundNo = refundNo.ifBlank { row.refundNo }
        val finalAmount = Money.of(if (refundAmount.signum() > 0) refundAmount else row.refundAmount)
        val now = TimeUtils.now()
        val updated = AfterSaleTable.updateAudited({
            (AfterSaleTable.id eq row.id) and
                (AfterSaleTable.status eq AfterSaleStatus.REFUNDING.toShort()) and
                AfterSaleTable.notDeleted()
        }) {
            it[AfterSaleTable.status] = AfterSaleStatus.COMPLETED.toShort()
            it[AfterSaleTable.finishedAt] = now
            if (finalRefundNo.isNotBlank()) it[AfterSaleTable.refundNo] = finalRefundNo.take(32)
            it[AfterSaleTable.refundAmount] = finalAmount
        }
        if (updated == 0) {
            val latest = repository.findById(row.id)
            return@dbTx latest?.status == AfterSaleStatus.COMPLETED
        }
        val item = orderApi.getOrderItem(row.orderItemId)
        if (row.type == AfterSaleType.REFUND_ONLY) {
            val order = orderApi.getOrder(row.orderNo)
            if (item != null && order != null && order.orderStatus == 1) {
                restoreStock(item.skuId, row.quantity, row.orderNo, "售后仅退款回补", operatorId)
            }
            val completed = orderApi.completeAfterSale(
                row.orderNo, row.orderItemId, row.afterSaleNo, AfterSaleType.REFUND_ONLY, row.quantity, finalAmount,
            )
            if (!completed) log.warn("售后仅退款完成回写订单返回 false afterSaleNo={}", row.afterSaleNo)
        } else if (row.type == AfterSaleType.RETURN_REFUND) {
            if (item != null) {
                restoreStock(item.skuId, row.quantity, row.orderNo, "退货入库", operatorId)
            }
            val completed = orderApi.completeAfterSale(
                row.orderNo, row.orderItemId, row.afterSaleNo, AfterSaleType.RETURN_REFUND, row.quantity, finalAmount,
            )
            if (!completed) log.warn("售后退货退款完成回写订单返回 false afterSaleNo={}", row.afterSaleNo)
        }
        val logRemark = "退款单 ${finalRefundNo.ifBlank { "-" }}，退款金额 ¥${Money.format(finalAmount)}"
        repository.insertLog(
            row.id, row.afterSaleNo, AfterSaleStatus.REFUNDING, AfterSaleStatus.COMPLETED,
            "售后完成", operatorType, operatorId, operatorName, logRemark,
        )
        publishUpdated(row, AfterSaleStatus.COMPLETED, "退款成功，售后已完成")
        true
    }

    // ==================== 退款事件消费（异步幂等） ====================

    suspend fun handleRefundSucceeded(event: RefundSucceededEvent) {
        if (event.afterSaleNo.isBlank()) return
        val row = dbQuery { repository.findByNo(event.afterSaleNo) } ?: return
        if (row.status == AfterSaleStatus.COMPLETED) return
        if (row.status != AfterSaleStatus.REFUNDING) {
            log.info("收到退款成功事件但售后单 {} 状态为 {}，跳过", row.afterSaleNo, row.status)
            return
        }
        val amount = Money.parseOrElse(event.amount, row.approvedAmount)
        val refundNo = event.refundNo.ifBlank { row.refundNo }
        completeAfterRefund(row.id, refundNo, amount, AfterSaleOperatorType.SYSTEM, 0, "系统")
    }

    suspend fun handleRefundFailed(event: RefundFailedEvent) {
        if (event.afterSaleNo.isBlank()) return
        val row = dbQuery { repository.findByNo(event.afterSaleNo) } ?: return
        if (row.status != AfterSaleStatus.REFUNDING) return
        val reason = event.reason.ifBlank { "退款失败" }
        dbTx { recordFailureTx(row, event.refundNo, reason, AfterSaleOperatorType.SYSTEM, 0, "系统") }
    }

    // ==================== 定时任务用例 ====================

    suspend fun autoAuditOverdue() {
        val timeoutHours = settingProvider.getInt("aftersale_audit_timeout_hours", 72).coerceAtLeast(0)
        val cutoff = TimeUtils.now().minusHours(timeoutHours.toLong())
        val rows = dbQuery { repository.findOverduePending(cutoff, 100) }
        if (rows.isEmpty()) return
        for (row in rows) {
            try {
                val amount = if (row.type == AfterSaleType.EXCHANGE) Money.ZERO else row.applyAmount
                val outcome = doApprove(row.id, amount, AfterSaleOperatorType.SYSTEM, 0, "系统", "超时自动同意")
                if (outcome.success && row.type == AfterSaleType.REFUND_ONLY) {
                    executeRefund(row.id, outcome.approvedAmount, AfterSaleOperatorType.SYSTEM, 0, "系统")
                }
            } catch (e: Throwable) {
                log.warn("自动审核售后单 {} 失败: {}", row.afterSaleNo, e.message)
            }
        }
    }

    suspend fun closeUnshippedOverdue() {
        val returnDays = settingProvider.getInt("aftersale_return_days", 7).coerceAtLeast(0)
        val cutoff = TimeUtils.now().minusDays(returnDays.toLong())
        val rows = dbQuery { repository.findOverdueUnshipped(cutoff, 100) }
        if (rows.isEmpty()) return
        for (row in rows) {
            try {
                dbTx {
                    val cur = repository.findById(row.id) ?: return@dbTx
                    if (cur.status != AfterSaleStatus.WAITING_RETURN) return@dbTx
                    val auditedAt = cur.auditedAt
                    if (auditedAt == null || auditedAt.isAfter(cutoff)) return@dbTx
                    val updated = AfterSaleTable.updateAudited({
                        (AfterSaleTable.id eq cur.id) and
                            (AfterSaleTable.status eq AfterSaleStatus.WAITING_RETURN.toShort()) and
                            AfterSaleTable.notDeleted()
                    }) {
                        it[AfterSaleTable.status] = AfterSaleStatus.CLOSED.toShort()
                        it[AfterSaleTable.closeReason] = "超时未寄回"
                    }
                    if (updated == 0) return@dbTx
                    repository.insertLog(
                        cur.id, cur.afterSaleNo, AfterSaleStatus.WAITING_RETURN, AfterSaleStatus.CLOSED,
                        "超时未寄回", AfterSaleOperatorType.SYSTEM, 0, "系统", "超时未寄回，系统自动关闭",
                    )
                    orderApi.cancelAfterSale(cur.orderNo, cur.afterSaleNo)
                    publishUpdated(cur, AfterSaleStatus.CLOSED, "超时未寄回")
                }
            } catch (e: Throwable) {
                log.warn("关闭超时未寄回售后单 {} 失败: {}", row.afterSaleNo, e.message)
            }
        }
    }

    // ==================== 内部辅助 ====================

    private fun validateStatus(status: Int) {
        if (status !in 0..7) paramError("售后状态不合法", "status")
    }

    private fun validateType(type: Int) {
        if (type !in 0..2) paramError("售后类型不合法", "type")
    }

    private fun restoreStock(skuId: Long, quantity: Int, bizNo: String, reason: String, operatorId: Long) {
        val ok = inventoryCommand.restore(skuId, quantity, bizNo, reason, operatorId)
        if (!ok) {
            log.warn("库存回补返回 false skuId={} quantity={} bizNo={} reason={}", skuId, quantity, bizNo, reason)
        }
    }

    private fun publishUpdated(row: AfterSaleEntity, newStatus: Int, reason: String = "") {
        eventPublisher.publish(
            Topics.AFTER_SALE_UPDATED,
            EventPayloads.encode(
                AfterSaleUpdatedEvent(
                    afterSaleNo = row.afterSaleNo,
                    orderNo = row.orderNo,
                    userId = row.userId,
                    type = row.type,
                    status = newStatus,
                    statusText = AfterSaleStatus.text(newStatus),
                    reason = reason,
                )
            ),
        )
    }

    private fun computeRemaining(row: AfterSaleEntity, now: LocalDateTime, timeoutHours: Int): Pair<Double, Boolean> {
        if (row.status != AfterSaleStatus.PENDING) return 0.0 to false
        val deadline = row.createdAt.plusHours(timeoutHours.toLong())
        val millis = Duration.between(now, deadline).toMillis()
        val hours = BigDecimal(millis)
            .divide(BigDecimal(3_600_000L), 2, RoundingMode.HALF_UP)
            .toDouble()
        return hours to (hours <= 0.0)
    }

    private fun enrichProductInfo(item: OrderItemSnapshot): Triple<String, String, String> {
        var productName = item.productName
        var skuName = item.skuName
        var imageUrl = item.imageUrl
        if (productName.isBlank() || skuName.isBlank() || imageUrl.isBlank()) {
            runCatching { productQuery.getSkuSnapshots(listOf(item.skuId))[item.skuId] }.getOrNull()?.let { snap ->
                if (productName.isBlank()) productName = snap.productName
                if (skuName.isBlank()) skuName = snap.skuName
                if (imageUrl.isBlank()) imageUrl = snap.imageUrl
            }
        }
        return Triple(productName, skuName, imageUrl)
    }

    private fun loadOrderItemMap(rows: List<AfterSaleEntity>): Map<Long, OrderItemSnapshot> {
        val map = HashMap<Long, OrderItemSnapshot>()
        rows.map { it.orderNo }.distinct().forEach { no ->
            runCatching { orderApi.getOrderItems(no) }.getOrDefault(emptyList()).forEach { map[it.id] = it }
        }
        rows.forEach { row ->
            if (map[row.orderItemId] == null) {
                runCatching { orderApi.getOrderItem(row.orderItemId) }.getOrNull()?.let { map[it.id] = it }
            }
        }
        return map
    }

    private fun buildDetail(row: AfterSaleEntity, logs: List<AfterSaleLogDto>): AfterSaleDetailDto {
        val timeoutHours = settingProvider.getInt("aftersale_audit_timeout_hours", 72)
        val (remaining, overdue) = computeRemaining(row, TimeUtils.now(), timeoutHours)
        val order = orderApi.getOrder(row.orderNo)
        val item = orderApi.getOrderItem(row.orderItemId)
        val orderBrief = if (order != null) {
            AfterSaleOrderBriefDto(
                orderNo = order.orderNo.ifBlank { row.orderNo },
                orderStatus = order.orderStatus,
                payAmount = Money.format(order.payAmount),
            )
        } else {
            AfterSaleOrderBriefDto(orderNo = row.orderNo, orderStatus = 0, payAmount = Money.format(Money.ZERO))
        }
        val itemBrief = if (item != null) {
            val info = enrichProductInfo(item)
            AfterSaleItemBriefDto(
                productId = item.productId,
                skuId = item.skuId,
                productName = info.first,
                skuName = info.second,
                imageUrl = info.third,
                price = Money.format(item.price),
                quantity = item.quantity,
                payAmount = Money.format(item.payAmount),
            )
        } else {
            AfterSaleItemBriefDto(
                productId = 0,
                skuId = 0,
                productName = "",
                skuName = "",
                imageUrl = "",
                price = Money.format(Money.ZERO),
                quantity = row.quantity,
                payAmount = Money.format(Money.ZERO),
            )
        }
        return AfterSaleDetailDto(
            id = row.id,
            afterSaleNo = row.afterSaleNo,
            orderId = row.orderId,
            orderNo = row.orderNo,
            orderItemId = row.orderItemId,
            userId = row.userId,
            type = row.type,
            reasonCode = row.reasonCode,
            reasonText = row.reasonText,
            description = row.description,
            images = row.images(),
            quantity = row.quantity,
            applyAmount = Money.format(row.applyAmount),
            approvedAmount = Money.format(row.approvedAmount),
            refundNo = row.refundNo,
            refundAmount = Money.format(row.refundAmount),
            returnCompanyName = row.returnCompanyName,
            returnTrackingNo = row.returnTrackingNo,
            returnShippedAt = TimeUtils.formatIso(row.returnShippedAt),
            status = row.status,
            rejectReason = row.rejectReason,
            auditedBy = row.auditedBy,
            auditedAt = TimeUtils.formatIso(row.auditedAt),
            receivedAt = TimeUtils.formatIso(row.receivedAt),
            exchangeCompanyName = row.exchangeCompanyName,
            exchangeTrackingNo = row.exchangeTrackingNo,
            exchangeDeliveredAt = TimeUtils.formatIso(row.exchangeDeliveredAt),
            finishedAt = TimeUtils.formatIso(row.finishedAt),
            closeReason = row.closeReason,
            appealStatus = row.appealStatus,
            appealText = row.appealText,
            appealAt = TimeUtils.formatIso(row.appealAt),
            createdAt = TimeUtils.formatIso(row.createdAt) ?: "",
            updatedAt = TimeUtils.formatIso(row.updatedAt) ?: "",
            remainingHours = remaining,
            overdue = overdue,
            order = orderBrief,
            item = itemBrief,
            logs = logs,
        )
    }
}
