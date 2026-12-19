package com.sylvie.shop.csc.application

import com.sylvie.shop.csc.infrastructure.CscCannedReplyTable
import com.sylvie.shop.csc.infrastructure.CscTicketLogTable
import com.sylvie.shop.csc.infrastructure.CscTicketTable
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.system.api.AdminDirectory
import com.sylvie.shop.system.api.NotificationCommand
import com.sylvie.shop.system.api.NotificationService
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

class CscAdminService(
    private val memberQuery: MemberQuery,
    private val notificationService: NotificationService,
    private val adminDirectory: AdminDirectory,
    private val settingProvider: SettingProvider,
) {

    private fun firstResponseHours(): Int = settingProvider.getInt("csc_first_response_hours", 4)
    private fun resolveHours(): Int = settingProvider.getInt("csc_resolve_hours", 24)

    suspend fun listAssignees(): List<AssigneeDto> =
        adminDirectory.listActiveAdmins().map {
            AssigneeDto(id = it.id, username = it.username, nickname = it.nickname, isSuper = it.isSuper)
        }

    suspend fun listTickets(
        status: Int?,
        type: Int?,
        priority: Int?,
        keyword: String?,
        overdueOnly: Boolean,
        assigneeId: Long?,
        query: PageQuery,
    ): PageResult<AdminTicketDto> {
        if (status != null && status !in 0..3) paramError("status 取值不合法", "status")
        if (type != null && type !in 0..3) paramError("type 取值不合法", "type")
        val now = TimeUtils.now()
        val firstHours = firstResponseHours()
        val resolveH = resolveHours()
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        return dbQuery {
            var cond: Op<Boolean> = CscTicketTable.notDeleted()
            status?.let { cond = cond and (CscTicketTable.status eq it.toShort()) }
            type?.let { cond = cond and (CscTicketTable.type eq it.toShort()) }
            priority?.let { cond = cond and (CscTicketTable.priority eq it.toShort()) }
            assigneeId?.let { cond = cond and (CscTicketTable.assigneeId eq it) }
            kw?.let { raw ->
                val pattern = "%$raw%"
                cond = cond and (
                    (CscTicketTable.ticketNo like pattern) or
                        (CscTicketTable.orderNo like pattern) or
                        (CscTicketTable.contact like pattern) or
                        (CscTicketTable.description like pattern) or
                        (CscTicketTable.assigneeName like pattern)
                    )
            }
            val all = CscTicketTable.selectAll().where { cond }
                .orderBy(CscTicketTable.createdAt to SortOrder.DESC, CscTicketTable.id to SortOrder.DESC)
                .toList()
            val filtered = if (overdueOnly) {
                all.filter { isFirstOverdue(it, now, firstHours) || isResolveOverdue(it, now, resolveH) }
            } else {
                all
            }
            val pageRows = filtered.drop(query.offset.toInt()).take(query.safeSize)
            val list = mapAdminTickets(pageRows, now, firstHours, resolveH)
            PageResult.of(list, filtered.size.toLong(), query)
        }
    }

    suspend fun getTicket(ticketNo: String): AdminTicketDetailDto {
        val now = TimeUtils.now()
        val firstHours = firstResponseHours()
        val resolveH = resolveHours()
        return dbQuery {
            val row = findTicket(ticketNo)
            val ticket = mapAdminTickets(listOf(row), now, firstHours, resolveH).first()
            val logs = CscTicketLogTable.selectAll()
                .where { (CscTicketLogTable.ticketId eq row[CscTicketTable.id]) and CscTicketLogTable.notDeleted() }
                .orderBy(CscTicketLogTable.createdAt to SortOrder.ASC, CscTicketLogTable.id to SortOrder.ASC)
                .map { it.toTicketLogDto() }
            AdminTicketDetailDto(ticket = ticket, logs = logs)
        }
    }

    suspend fun stats(): TicketStatsDto {
        val now = TimeUtils.now()
        val firstHours = firstResponseHours()
        val resolveH = resolveHours()
        return dbQuery {
            val rows = CscTicketTable.selectAll().where { CscTicketTable.notDeleted() }.toList()
            TicketStatsDto(
                waiting = rows.count { it[CscTicketTable.status].toInt() == TicketStatuses.WAITING },
                processing = rows.count { it[CscTicketTable.status].toInt() == TicketStatuses.PROCESSING },
                replied = rows.count { it[CscTicketTable.status].toInt() == TicketStatuses.REPLIED },
                closed = rows.count { it[CscTicketTable.status].toInt() == TicketStatuses.CLOSED },
                overdue = rows.count { isFirstOverdue(it, now, firstHours) || isResolveOverdue(it, now, resolveH) },
            )
        }
    }

    suspend fun assign(ticketNo: String, req: TicketAssignRequest): AdminTicketDetailDto {
        val assigneeId = req.assigneeId
        if (assigneeId <= 0) paramError("请选择处理人", "assigneeId")
        val admin = adminDirectory.listActiveAdmins().firstOrNull { it.id == assigneeId }
            ?: paramError("处理人不存在或已停用", "assigneeId")
        val assigneeName = (admin.nickname.ifBlank { admin.username }).take(32)
        dbTx {
            val row = findTicket(ticketNo)
            val id = row[CscTicketTable.id]
            if (row[CscTicketTable.status].toInt() == TicketStatuses.CLOSED) {
                bizError(ErrorCodes.CONFLICT, "工单已关闭，请先重新打开")
            }
            CscTicketTable.updateAudited({ CscTicketTable.id eq id }) {
                it[CscTicketTable.assigneeId] = admin.id
                it[CscTicketTable.assigneeName] = assigneeName
                if (row[CscTicketTable.status].toInt() == TicketStatuses.WAITING) {
                    it[CscTicketTable.status] = TicketStatuses.PROCESSING.toShort()
                }
            }
            insertLog(id, 1, admin.id, assigneeName, TicketActions.ASSIGN, "分配给 $assigneeName", internal = true)
        }
        return getTicket(ticketNo)
    }

    suspend fun reply(ticketNo: String, req: TicketReplyRequest, adminId: Long, adminName: String): AdminTicketDetailDto {
        val content = req.content.trim()
        if (content.isEmpty()) paramError("回复内容不能为空", "content")
        if (content.length > 1000) paramError("回复内容不能超过 1000 字", "content")
        var notifyUserId = 0L
        var notifyTitle = ""
        dbTx {
            val row = findTicket(ticketNo)
            val id = row[CscTicketTable.id]
            if (row[CscTicketTable.status].toInt() == TicketStatuses.CLOSED) {
                bizError(ErrorCodes.CONFLICT, "工单已关闭，请先重新打开")
            }
            val now = TimeUtils.now()
            if (req.internal) {
                insertLog(id, 1, adminId, adminName.take(32), TicketActions.NOTE, content, internal = true)
                return@dbTx
            }
            insertLog(id, 1, adminId, adminName.take(32), TicketActions.REPLY, content, internal = false)
            val closeNow = req.closeAfter
            CscTicketTable.updateAudited({ CscTicketTable.id eq id }) {
                if (row[CscTicketTable.firstReplyAt] == null) {
                    it[CscTicketTable.firstReplyAt] = now
                }
                it[CscTicketTable.lastReplyAt] = now
                it[CscTicketTable.status] = (if (closeNow) TicketStatuses.CLOSED else TicketStatuses.REPLIED).toShort()
                if (closeNow) {
                    it[CscTicketTable.closedAt] = now
                }
                if (row[CscTicketTable.assigneeId] == 0L) {
                    it[CscTicketTable.assigneeId] = adminId
                    it[CscTicketTable.assigneeName] = adminName.take(32)
                }
            }
            notifyUserId = row[CscTicketTable.userId]
            notifyTitle = "客服回复了您的工单 ${row[CscTicketTable.ticketNo]}"
        }
        if (notifyUserId > 0) {
            runCatching {
                notificationService.send(
                    NotificationCommand(
                        userId = notifyUserId,
                        type = 0,
                        title = notifyTitle,
                        content = content.take(500),
                        bizType = "ticket",
                        bizNo = ticketNo,
                    ),
                )
            }
        }
        return getTicket(ticketNo)
    }

    suspend fun updateStatus(ticketNo: String, req: TicketStatusRequest, adminId: Long, adminName: String): AdminTicketDetailDto {
        if (req.status != TicketStatuses.PROCESSING && req.status != TicketStatuses.CLOSED) {
            paramError("仅支持将工单置为处理中或已关闭", "status")
        }
        val reason = req.reason.trim().take(255)
        dbTx {
            val row = findTicket(ticketNo)
            val id = row[CscTicketTable.id]
            val target = req.status
            val now = TimeUtils.now()
            CscTicketTable.updateAudited({ CscTicketTable.id eq id }) {
                it[CscTicketTable.status] = target.toShort()
                if (target == TicketStatuses.CLOSED) {
                    it[CscTicketTable.closedAt] = now
                } else {
                    it[CscTicketTable.closedAt] = null
                }
            }
            val action = if (target == TicketStatuses.CLOSED) TicketActions.CLOSE else TicketActions.REOPEN
            val text = when {
                target == TicketStatuses.CLOSED -> if (reason.isEmpty()) "客服关闭了工单" else "客服关闭了工单：$reason"
                else -> if (reason.isEmpty()) "管理员重新打开了工单" else "管理员重新打开了工单：$reason"
            }
            insertLog(id, 1, adminId, adminName.take(32), action, text, internal = false)
        }
        return getTicket(ticketNo)
    }

    // ==================== 话术库 ====================

    suspend fun listCannedReplies(keyword: String?, category: String?, query: PageQuery): PageResult<CannedReplyDto> = dbQuery {
        var cond: Op<Boolean> = CscCannedReplyTable.notDeleted()
        keyword?.trim()?.takeIf { it.isNotEmpty() }?.let { raw ->
            val pattern = "%$raw%"
            cond = cond and ((CscCannedReplyTable.title like pattern) or (CscCannedReplyTable.content like pattern))
        }
        category?.trim()?.takeIf { it.isNotEmpty() }?.let { cond = cond and (CscCannedReplyTable.category eq it) }
        val total = CscCannedReplyTable.selectAll().where { cond }.count()
        val rows = CscCannedReplyTable.selectAll().where { cond }
            .orderBy(CscCannedReplyTable.sort to SortOrder.ASC, CscCannedReplyTable.id to SortOrder.ASC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { it.toCannedDto() }
        PageResult.of(rows, total, query)
    }

    suspend fun createCannedReply(req: CannedReplySaveRequest): CannedReplyDto {
        val input = validateCanned(req)
        val id = dbTx {
            CscCannedReplyTable.insertAudited {
                it[category] = input.category
                it[title] = input.title
                it[content] = input.content
                it[variables] = input.variables
                it[sort] = input.sort
                it[status] = input.status.toShort()
            } get CscCannedReplyTable.id
        }
        return dbQuery { findCanned(id).toCannedDto() }
    }

    suspend fun updateCannedReply(id: Long, req: CannedReplySaveRequest): CannedReplyDto {
        val input = validateCanned(req)
        dbTx {
            val rows = CscCannedReplyTable.updateAudited({ (CscCannedReplyTable.id eq id) and CscCannedReplyTable.notDeleted() }) {
                it[category] = input.category
                it[title] = input.title
                it[content] = input.content
                it[variables] = input.variables
                it[sort] = input.sort
                it[status] = input.status.toShort()
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "话术不存在")
        }
        return dbQuery { findCanned(id).toCannedDto() }
    }

    suspend fun deleteCannedReply(id: Long) {
        val rows = dbTx { CscCannedReplyTable.softDeleteById(id) }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "话术不存在")
    }

    // ==================== 内部辅助 ====================

    private data class CannedInput(
        val category: String,
        val title: String,
        val content: String,
        val variables: String,
        val sort: Int,
        val status: Int,
    )

    private fun validateCanned(req: CannedReplySaveRequest): CannedInput {
        val category = req.category.trim().ifEmpty { "通用" }
        if (category.length > 32) paramError("分类不能超过 32 个字符", "category")
        val title = req.title.trim()
        if (title.isEmpty()) paramError("话术标题不能为空", "title")
        if (title.length > 64) paramError("话术标题不能超过 64 个字符", "title")
        val content = req.content.trim()
        if (content.isEmpty()) paramError("话术内容不能为空", "content")
        if (content.length > 1000) paramError("话术内容不能超过 1000 个字符", "content")
        if (req.sort < 0) paramError("排序值不能为负数", "sort")
        if (req.status !in 0..1) paramError("状态取值只能为 0 或 1", "status")
        val vars = Regex("\\{(\\w+)}").findAll(content).map { it.groupValues[1] }.distinct().toList()
        return CannedInput(category, title, content, vars.joinToString(",").take(255), req.sort, req.status)
    }

    private fun insertLog(
        ticketId: Long,
        operatorType: Int,
        operatorId: Long,
        operatorName: String,
        action: Int,
        content: String,
        internal: Boolean,
    ) {
        CscTicketLogTable.insertAudited {
            it[CscTicketLogTable.ticketId] = ticketId
            it[CscTicketLogTable.operatorType] = operatorType.toShort()
            it[CscTicketLogTable.operatorId] = operatorId
            it[CscTicketLogTable.operatorName] = operatorName.take(32)
            it[CscTicketLogTable.action] = action.toShort()
            it[CscTicketLogTable.content] = content.take(1024)
            it[CscTicketLogTable.isInternal] = (if (internal) 1 else 0).toShort()
        }
    }

    private fun findTicket(ticketNo: String): ResultRow {
        val no = ticketNo.trim()
        return CscTicketTable.selectAll()
            .where { (CscTicketTable.ticketNo eq no) and CscTicketTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "工单不存在")
    }

    private fun findCanned(id: Long): ResultRow =
        CscCannedReplyTable.selectAll()
            .where { (CscCannedReplyTable.id eq id) and CscCannedReplyTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "话术不存在")

    private fun mapAdminTickets(
        rows: List<ResultRow>,
        now: java.time.LocalDateTime,
        firstHours: Int,
        resolveH: Int,
    ): List<AdminTicketDto> {
        if (rows.isEmpty()) return emptyList()
        val userIds = rows.map { it[CscTicketTable.userId] }.distinct()
        val members = userIds.associateWith { memberQuery.getMember(it) }
        return rows.map { row ->
            val member = members[row[CscTicketTable.userId]]
            row.toAdminTicketDto(
                now = now,
                firstResponseHours = firstHours,
                resolveHours = resolveH,
                nickname = member?.nickname.orEmpty(),
                mobile = member?.mobile.orEmpty(),
            )
        }
    }

    private fun ResultRow.toCannedDto(): CannedReplyDto = CannedReplyDto(
        id = this[CscCannedReplyTable.id],
        category = this[CscCannedReplyTable.category],
        title = this[CscCannedReplyTable.title],
        content = this[CscCannedReplyTable.content],
        variables = this[CscCannedReplyTable.variables],
        sort = this[CscCannedReplyTable.sort],
        status = this[CscCannedReplyTable.status].toInt(),
        createdAt = TimeUtils.formatIso(this[CscCannedReplyTable.createdAt]) ?: "",
    )
}
