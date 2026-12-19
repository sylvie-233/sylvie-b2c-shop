package com.sylvie.shop.aftersale.application

import com.sylvie.shop.aftersale.infrastructure.AfterSaleLogTable
import com.sylvie.shop.aftersale.infrastructure.AfterSaleTable
import com.sylvie.shop.platform.common.PageQuery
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
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

// 售后模块数据访问助手：所有方法均为非挂起函数，须在 Exposed 事务块内调用。
class AfterSaleRepository {

    fun findById(id: Long): AfterSaleEntity? =
        AfterSaleTable.selectAll()
            .where { (AfterSaleTable.id eq id) and AfterSaleTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.toEntity()

    fun findByNo(afterSaleNoValue: String): AfterSaleEntity? =
        AfterSaleTable.selectAll()
            .where { (AfterSaleTable.afterSaleNo eq afterSaleNoValue) and AfterSaleTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.toEntity()

    fun countActiveByOrderItem(orderItemId: Long): Long =
        AfterSaleTable.selectAll()
            .where {
                (AfterSaleTable.orderItemId eq orderItemId) and
                    (AfterSaleTable.status inList AfterSaleStatus.ACTIVE_STATUSES) and
                    AfterSaleTable.notDeleted()
            }
            .count()

    fun countAllByOrderItem(orderItemId: Long): Long =
        AfterSaleTable.selectAll()
            .where { (AfterSaleTable.orderItemId eq orderItemId) and AfterSaleTable.notDeleted() }
            .count()

    fun listPortal(userId: Long, status: Int?, query: PageQuery): Pair<List<AfterSaleEntity>, Long> {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = (AfterSaleTable.userId eq userId) and AfterSaleTable.notDeleted()
            if (status != null) cond = cond and (AfterSaleTable.status eq status.toShort())
            return cond
        }
        val total = AfterSaleTable.selectAll().where { condition() }.count()
        val rows = AfterSaleTable.selectAll()
            .where { condition() }
            .orderBy(AfterSaleTable.createdAt to SortOrder.DESC, AfterSaleTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { it.toEntity() }
        return rows to total
    }

    fun listAdmin(
        filter: AdminAfterSaleFilter,
        start: LocalDateTime?,
        end: LocalDateTime?,
        query: PageQuery,
    ): Pair<List<AfterSaleEntity>, Long> {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = AfterSaleTable.notDeleted()
            filter.status?.let { cond = cond and (AfterSaleTable.status eq it.toShort()) }
            filter.type?.let { cond = cond and (AfterSaleTable.type eq it.toShort()) }
            filter.orderNo?.takeIf { it.isNotBlank() }?.let { cond = cond and (AfterSaleTable.orderNo eq it.trim()) }
            filter.afterSaleNo?.takeIf { it.isNotBlank() }?.let { cond = cond and (AfterSaleTable.afterSaleNo eq it.trim()) }
            filter.userId?.let { cond = cond and (AfterSaleTable.userId eq it) }
            if (start != null) cond = cond and (AfterSaleTable.createdAt greaterEq start)
            if (end != null) cond = cond and (AfterSaleTable.createdAt lessEq end)
            return cond
        }
        val total = AfterSaleTable.selectAll().where { condition() }.count()
        val rows = AfterSaleTable.selectAll()
            .where { condition() }
            .orderBy(AfterSaleTable.createdAt to SortOrder.DESC, AfterSaleTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { it.toEntity() }
        return rows to total
    }

    fun listForStats(start: LocalDateTime?, end: LocalDateTime?): List<AfterSaleEntity> {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = AfterSaleTable.notDeleted()
            if (start != null) cond = cond and (AfterSaleTable.createdAt greaterEq start)
            if (end != null) cond = cond and (AfterSaleTable.createdAt lessEq end)
            return cond
        }
        return AfterSaleTable.selectAll()
            .where { condition() }
            .orderBy(AfterSaleTable.id to SortOrder.ASC)
            .map { it.toEntity() }
    }

    fun findOverduePending(cutoff: LocalDateTime, limit: Int): List<AfterSaleEntity> =
        AfterSaleTable.selectAll()
            .where {
                (AfterSaleTable.status eq AfterSaleStatus.PENDING.toShort()) and
                    (AfterSaleTable.createdAt lessEq cutoff) and
                    AfterSaleTable.notDeleted()
            }
            .orderBy(AfterSaleTable.createdAt to SortOrder.ASC, AfterSaleTable.id to SortOrder.ASC)
            .limit(limit)
            .map { it.toEntity() }

    fun findOverdueUnshipped(cutoff: LocalDateTime, limit: Int): List<AfterSaleEntity> =
        AfterSaleTable.selectAll()
            .where {
                (AfterSaleTable.status eq AfterSaleStatus.WAITING_RETURN.toShort()) and
                    (AfterSaleTable.auditedAt lessEq cutoff) and
                    AfterSaleTable.notDeleted()
            }
            .orderBy(AfterSaleTable.auditedAt to SortOrder.ASC, AfterSaleTable.id to SortOrder.ASC)
            .limit(limit)
            .map { it.toEntity() }

    fun loadLogs(afterSaleId: Long): List<AfterSaleLogDto> =
        AfterSaleLogTable.selectAll()
            .where { (AfterSaleLogTable.afterSaleId eq afterSaleId) and AfterSaleLogTable.notDeleted() }
            .orderBy(AfterSaleLogTable.createdAt to SortOrder.ASC, AfterSaleLogTable.id to SortOrder.ASC)
            .map { row ->
                AfterSaleLogDto(
                    fromStatus = row[AfterSaleLogTable.fromStatus].toInt(),
                    toStatus = row[AfterSaleLogTable.toStatus].toInt(),
                    action = row[AfterSaleLogTable.action],
                    operatorType = row[AfterSaleLogTable.operatorType].toInt(),
                    operatorName = row[AfterSaleLogTable.operatorName],
                    remark = row[AfterSaleLogTable.remark],
                    createdAt = TimeUtils.formatIso(row[AfterSaleLogTable.createdAt]) ?: "",
                )
            }

    fun insertLog(
        afterSaleId: Long,
        afterSaleNoValue: String,
        fromStatus: Int,
        toStatus: Int,
        action: String,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
        remark: String,
    ) {
        AfterSaleLogTable.insertAudited {
            it[AfterSaleLogTable.afterSaleId] = afterSaleId
            it[AfterSaleLogTable.afterSaleNo] = afterSaleNoValue.take(32)
            it[AfterSaleLogTable.fromStatus] = fromStatus.toShort()
            it[AfterSaleLogTable.toStatus] = toStatus.toShort()
            it[AfterSaleLogTable.action] = action.take(32)
            it[AfterSaleLogTable.operatorType] = operatorType.toShort()
            it[AfterSaleLogTable.operatorId] = operatorId
            it[AfterSaleLogTable.operatorName] = operatorName.ifBlank { "系统" }.take(32)
            it[AfterSaleLogTable.remark] = remark.take(255)
        }
    }

    private fun ResultRow.toEntity(): AfterSaleEntity = AfterSaleEntity(
        id = this[AfterSaleTable.id],
        afterSaleNo = this[AfterSaleTable.afterSaleNo],
        orderId = this[AfterSaleTable.orderId],
        orderNo = this[AfterSaleTable.orderNo],
        orderItemId = this[AfterSaleTable.orderItemId],
        userId = this[AfterSaleTable.userId],
        type = this[AfterSaleTable.type].toInt(),
        reasonCode = this[AfterSaleTable.reasonCode],
        reasonText = this[AfterSaleTable.reasonText],
        description = this[AfterSaleTable.description],
        imagesJson = this[AfterSaleTable.imagesJson],
        quantity = this[AfterSaleTable.quantity],
        applyAmount = this[AfterSaleTable.applyAmount],
        approvedAmount = this[AfterSaleTable.approvedAmount],
        refundNo = this[AfterSaleTable.refundNo],
        refundAmount = this[AfterSaleTable.refundAmount],
        returnCompanyName = this[AfterSaleTable.returnCompanyName],
        returnTrackingNo = this[AfterSaleTable.returnTrackingNo],
        returnShippedAt = this[AfterSaleTable.returnShippedAt],
        status = this[AfterSaleTable.status].toInt(),
        rejectReason = this[AfterSaleTable.rejectReason],
        auditedBy = this[AfterSaleTable.auditedBy],
        auditedAt = this[AfterSaleTable.auditedAt],
        receivedAt = this[AfterSaleTable.receivedAt],
        exchangeCompanyName = this[AfterSaleTable.exchangeCompanyName],
        exchangeTrackingNo = this[AfterSaleTable.exchangeTrackingNo],
        exchangeDeliveredAt = this[AfterSaleTable.exchangeDeliveredAt],
        finishedAt = this[AfterSaleTable.finishedAt],
        closeReason = this[AfterSaleTable.closeReason],
        appealStatus = this[AfterSaleTable.appealStatus].toInt(),
        appealText = this[AfterSaleTable.appealText],
        appealAt = this[AfterSaleTable.appealAt],
        createdAt = this[AfterSaleTable.createdAt],
        updatedAt = this[AfterSaleTable.updatedAt],
    )
}
