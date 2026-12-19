package com.sylvie.shop.csc.application

import com.sylvie.shop.csc.infrastructure.CscTicketLogTable
import com.sylvie.shop.csc.infrastructure.CscTicketTable
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import org.jetbrains.exposed.v1.core.ResultRow
import java.time.LocalDateTime

internal object TicketTypes {
    fun text(type: Int): String = when (type) {
        0 -> "投诉"
        1 -> "咨询"
        2 -> "建议"
        3 -> "售后协助"
        else -> "其他"
    }
}

internal object TicketStatuses {
    const val WAITING = 0
    const val PROCESSING = 1
    const val REPLIED = 2
    const val CLOSED = 3

    fun text(status: Int): String = when (status) {
        WAITING -> "待分配"
        PROCESSING -> "处理中"
        REPLIED -> "已回复"
        CLOSED -> "已关闭"
        else -> "未知"
    }
}

internal object TicketPriorities {
    fun text(priority: Int): String = when (priority) {
        0 -> "普通"
        1 -> "紧急"
        2 -> "高"
        else -> "普通"
    }
}

internal object TicketActions {
    const val SUBMIT = 0
    const val ASSIGN = 1
    const val NOTE = 2
    const val REPLY = 3
    const val CLOSE = 4
    const val REOPEN = 5
    const val USER_REPLY = 6

    fun text(action: Int): String = when (action) {
        SUBMIT -> "提交工单"
        ASSIGN -> "分配工单"
        NOTE -> "内部备注"
        REPLY -> "客服回复"
        CLOSE -> "关闭工单"
        REOPEN -> "重开工单"
        USER_REPLY -> "会员追问"
        else -> "操作"
    }
}

internal fun parseImages(raw: String): List<String> =
    runCatching { ShopJson.decodeFromString<List<String>>(raw) }.getOrElse { emptyList() }

internal fun encodeImages(images: List<String>): String = ShopJson.encodeToString(images)

internal fun isFirstOverdue(row: ResultRow, now: LocalDateTime, firstResponseHours: Int): Boolean {
    if (row[CscTicketTable.status].toInt() == TicketStatuses.CLOSED) return false
    if (row[CscTicketTable.firstReplyAt] != null) return false
    return row[CscTicketTable.createdAt].plusHours(firstResponseHours.toLong()).isBefore(now)
}

internal fun isResolveOverdue(row: ResultRow, now: LocalDateTime, resolveHours: Int): Boolean {
    if (row[CscTicketTable.status].toInt() == TicketStatuses.CLOSED) return false
    return row[CscTicketTable.createdAt].plusHours(resolveHours.toLong()).isBefore(now)
}

internal fun ResultRow.toPortalTicketDto(): PortalTicketDto = PortalTicketDto(
    ticketNo = this[CscTicketTable.ticketNo],
    type = this[CscTicketTable.type].toInt(),
    typeText = TicketTypes.text(this[CscTicketTable.type].toInt()),
    orderNo = this[CscTicketTable.orderNo],
    description = this[CscTicketTable.description],
    contact = this[CscTicketTable.contact],
    images = parseImages(this[CscTicketTable.imagesJson]),
    status = this[CscTicketTable.status].toInt(),
    statusText = TicketStatuses.text(this[CscTicketTable.status].toInt()),
    createdAt = TimeUtils.formatIso(this[CscTicketTable.createdAt]) ?: "",
    lastReplyAt = TimeUtils.formatIso(this[CscTicketTable.lastReplyAt]),
    closedAt = TimeUtils.formatIso(this[CscTicketTable.closedAt]),
)

internal fun ResultRow.toTicketLogDto(): TicketLogDto = TicketLogDto(
    id = this[CscTicketLogTable.id],
    operatorType = this[CscTicketLogTable.operatorType].toInt(),
    operatorName = this[CscTicketLogTable.operatorName],
    action = this[CscTicketLogTable.action].toInt(),
    actionText = TicketActions.text(this[CscTicketLogTable.action].toInt()),
    content = this[CscTicketLogTable.content],
    isInternal = this[CscTicketLogTable.isInternal] == 1.toShort(),
    createdAt = TimeUtils.formatIso(this[CscTicketLogTable.createdAt]) ?: "",
)

internal fun ResultRow.toAdminTicketDto(
    now: LocalDateTime,
    firstResponseHours: Int,
    resolveHours: Int,
    nickname: String,
    mobile: String,
): AdminTicketDto = AdminTicketDto(
    id = this[CscTicketTable.id],
    ticketNo = this[CscTicketTable.ticketNo],
    userId = this[CscTicketTable.userId],
    userNickname = nickname,
    userMobile = mobile,
    type = this[CscTicketTable.type].toInt(),
    typeText = TicketTypes.text(this[CscTicketTable.type].toInt()),
    priority = this[CscTicketTable.priority].toInt(),
    priorityText = TicketPriorities.text(this[CscTicketTable.priority].toInt()),
    orderNo = this[CscTicketTable.orderNo],
    description = this[CscTicketTable.description],
    contact = this[CscTicketTable.contact],
    images = parseImages(this[CscTicketTable.imagesJson]),
    status = this[CscTicketTable.status].toInt(),
    statusText = TicketStatuses.text(this[CscTicketTable.status].toInt()),
    assigneeId = this[CscTicketTable.assigneeId],
    assigneeName = this[CscTicketTable.assigneeName],
    firstReplyAt = TimeUtils.formatIso(this[CscTicketTable.firstReplyAt]),
    lastReplyAt = TimeUtils.formatIso(this[CscTicketTable.lastReplyAt]),
    closedAt = TimeUtils.formatIso(this[CscTicketTable.closedAt]),
    createdAt = TimeUtils.formatIso(this[CscTicketTable.createdAt]) ?: "",
    firstOverdue = isFirstOverdue(this, now, firstResponseHours),
    resolveOverdue = isResolveOverdue(this, now, resolveHours),
)
