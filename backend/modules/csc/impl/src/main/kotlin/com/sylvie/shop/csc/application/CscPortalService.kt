package com.sylvie.shop.csc.application

import com.sylvie.shop.csc.infrastructure.CscTicketLogTable
import com.sylvie.shop.csc.infrastructure.CscTicketTable
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.platform.common.BizNoGenerator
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
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

class CscPortalService(
    private val memberQuery: MemberQuery,
    private val bizNoGenerator: BizNoGenerator,
    private val settingProvider: SettingProvider,
) {

    suspend fun config(): CscConfigDto = CscConfigDto(
        onlineServiceUrl = settingProvider.getString("csc_online_service_url", ""),
        serviceHours = settingProvider.getString("csc_online_service_hours", "每日 9:00-22:00"),
        servicePhone = settingProvider.getString("csc_service_phone", ""),
    )

    suspend fun createTicket(userId: Long, req: TicketCreateRequest): PortalTicketDto {
        if (req.type !in 0..3) paramError("工单类型不合法", "type")
        val description = req.description.trim()
        if (description.length < 5) paramError("问题描述至少 5 个字", "description")
        if (description.length > 1000) paramError("问题描述不能超过 1000 字", "description")
        val orderNo = req.orderNo.trim()
        if (orderNo.length > 32) paramError("订单号不合法", "orderNo")
        val images = req.images.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (images.size > 5) paramError("凭证图片最多上传 5 张", "images")
        if (images.any { it.length > 255 }) paramError("图片地址过长", "images")
        val member = memberQuery.getMember(userId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        val contact = req.contact.trim().ifEmpty { member.mobile }
        if (contact.isEmpty()) paramError("请填写联系方式", "contact")
        if (contact.length > 64) paramError("联系方式不能超过 64 个字符", "contact")

        val ticketNo = ("TK" + bizNoGenerator.next("")).take(32)
        val imagesJson = encodeImages(images)
        val nickname = member.nickname.ifBlank { member.mobile }
        val createdId = dbTx {
            val newId = CscTicketTable.insertAudited {
                it[CscTicketTable.ticketNo] = ticketNo
                it[CscTicketTable.userId] = userId
                it[CscTicketTable.type] = req.type.toShort()
                it[CscTicketTable.priority] = 0
                it[CscTicketTable.orderNo] = orderNo
                it[CscTicketTable.description] = description
                it[CscTicketTable.contact] = contact
                it[CscTicketTable.imagesJson] = imagesJson
                it[CscTicketTable.status] = TicketStatuses.WAITING.toShort()
                it[CscTicketTable.assigneeId] = 0L
                it[CscTicketTable.assigneeName] = ""
                it[CscTicketTable.firstReplyAt] = null
                it[CscTicketTable.lastReplyAt] = null
                it[CscTicketTable.closedAt] = null
            } get CscTicketTable.id
            CscTicketLogTable.insertAudited {
                it[CscTicketLogTable.ticketId] = newId
                it[CscTicketLogTable.operatorType] = 0
                it[CscTicketLogTable.operatorId] = userId
                it[CscTicketLogTable.operatorName] = nickname.take(32)
                it[CscTicketLogTable.action] = TicketActions.SUBMIT.toShort()
                it[CscTicketLogTable.content] = description.take(1024)
                it[CscTicketLogTable.isInternal] = 0
            }
            newId
        }
        return dbQuery { requireTicketRow(createdId).toPortalTicketDto() }
    }

    suspend fun listMyTickets(userId: Long, query: PageQuery): PageResult<PortalTicketDto> = dbQuery {
        fun cond() = (CscTicketTable.userId eq userId) and CscTicketTable.notDeleted()
        val total = CscTicketTable.selectAll().where { cond() }.count()
        val rows = CscTicketTable.selectAll().where { cond() }
            .orderBy(CscTicketTable.createdAt to SortOrder.DESC, CscTicketTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { it.toPortalTicketDto() }
        PageResult.of(rows, total, query)
    }

    suspend fun getMyTicket(userId: Long, ticketNo: String): PortalTicketDetailDto = dbQuery {
        val row = findOwnedTicket(userId, ticketNo)
        val logs = CscTicketLogTable.selectAll()
            .where {
                (CscTicketLogTable.ticketId eq row[CscTicketTable.id]) and
                    (CscTicketLogTable.isInternal eq 0.toShort()) and
                    CscTicketLogTable.notDeleted()
            }
            .orderBy(CscTicketLogTable.createdAt to SortOrder.ASC, CscTicketLogTable.id to SortOrder.ASC)
            .map { it.toTicketLogDto() }
        PortalTicketDetailDto(ticket = row.toPortalTicketDto(), logs = logs)
    }

    suspend fun replyMyTicket(userId: Long, ticketNo: String, req: TicketReplyRequest): PortalTicketDetailDto {
        val content = req.content.trim()
        if (content.isEmpty()) paramError("追问内容不能为空", "content")
        if (content.length > 500) paramError("追问内容不能超过 500 字", "content")
        val member = memberQuery.getMember(userId)
        val nickname = (member?.nickname?.ifBlank { member.mobile } ?: "会员").take(32)
        dbTx {
            val row = findOwnedTicket(userId, ticketNo)
            val id = row[CscTicketTable.id]
            if (row[CscTicketTable.status].toInt() == TicketStatuses.CLOSED) {
                bizError(ErrorCodes.CONFLICT, "工单已关闭，请新建工单")
            }
            val now = TimeUtils.now()
            CscTicketLogTable.insertAudited {
                it[CscTicketLogTable.ticketId] = id
                it[CscTicketLogTable.operatorType] = 0
                it[CscTicketLogTable.operatorId] = userId
                it[CscTicketLogTable.operatorName] = nickname
                it[CscTicketLogTable.action] = TicketActions.USER_REPLY.toShort()
                it[CscTicketLogTable.content] = content
                it[CscTicketLogTable.isInternal] = 0
            }
            CscTicketTable.updateAudited({ CscTicketTable.id eq id }) {
                it[CscTicketTable.lastReplyAt] = now
                if (row[CscTicketTable.status].toInt() == TicketStatuses.REPLIED) {
                    it[CscTicketTable.status] = TicketStatuses.PROCESSING.toShort()
                }
            }
        }
        return dbQuery {
            val row = findOwnedTicket(userId, ticketNo)
            val logs = CscTicketLogTable.selectAll()
                .where {
                    (CscTicketLogTable.ticketId eq row[CscTicketTable.id]) and
                        (CscTicketLogTable.isInternal eq 0.toShort()) and
                        CscTicketLogTable.notDeleted()
                }
                .orderBy(CscTicketLogTable.createdAt to SortOrder.ASC, CscTicketLogTable.id to SortOrder.ASC)
                .map { it.toTicketLogDto() }
            PortalTicketDetailDto(ticket = row.toPortalTicketDto(), logs = logs)
        }
    }

    suspend fun closeMyTicket(userId: Long, ticketNo: String): PortalTicketDetailDto {
        val member = memberQuery.getMember(userId)
        val nickname = (member?.nickname?.ifBlank { member.mobile } ?: "会员").take(32)
        dbTx {
            val row = findOwnedTicket(userId, ticketNo)
            val id = row[CscTicketTable.id]
            if (row[CscTicketTable.status].toInt() == TicketStatuses.CLOSED) {
                bizError(ErrorCodes.CONFLICT, "工单已关闭")
            }
            val now = TimeUtils.now()
            CscTicketTable.updateAudited({ CscTicketTable.id eq id }) {
                it[CscTicketTable.status] = TicketStatuses.CLOSED.toShort()
                it[CscTicketTable.closedAt] = now
            }
            CscTicketLogTable.insertAudited {
                it[CscTicketLogTable.ticketId] = id
                it[CscTicketLogTable.operatorType] = 0
                it[CscTicketLogTable.operatorId] = userId
                it[CscTicketLogTable.operatorName] = nickname
                it[CscTicketLogTable.action] = TicketActions.CLOSE.toShort()
                it[CscTicketLogTable.content] = "会员关闭了工单"
                it[CscTicketLogTable.isInternal] = 0
            }
        }
        return dbQuery {
            val row = findOwnedTicket(userId, ticketNo)
            val logs = CscTicketLogTable.selectAll()
                .where {
                    (CscTicketLogTable.ticketId eq row[CscTicketTable.id]) and
                        (CscTicketLogTable.isInternal eq 0.toShort()) and
                        CscTicketLogTable.notDeleted()
                }
                .orderBy(CscTicketLogTable.createdAt to SortOrder.ASC, CscTicketLogTable.id to SortOrder.ASC)
                .map { it.toTicketLogDto() }
            PortalTicketDetailDto(ticket = row.toPortalTicketDto(), logs = logs)
        }
    }

    private fun findOwnedTicket(userId: Long, ticketNo: String): ResultRow {
        val no = ticketNo.trim()
        val row = CscTicketTable.selectAll()
            .where { (CscTicketTable.ticketNo eq no) and CscTicketTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "工单不存在")
        if (row[CscTicketTable.userId] != userId) {
            bizError(ErrorCodes.FORBIDDEN, "无权查看该工单")
        }
        return row
    }

    private fun requireTicketRow(id: Long): ResultRow =
        CscTicketTable.selectAll()
            .where { (CscTicketTable.id eq id) and CscTicketTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "工单不存在")
}
