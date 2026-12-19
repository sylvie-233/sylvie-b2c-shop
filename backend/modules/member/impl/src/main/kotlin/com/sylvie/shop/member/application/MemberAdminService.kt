package com.sylvie.shop.member.application

import com.sylvie.shop.member.infrastructure.UsrAddressTable
import com.sylvie.shop.member.infrastructure.UsrLoginLogTable
import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.member.infrastructure.UsrPointLogTable
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.security.SubjectType
import com.sylvie.shop.platform.security.TokenService
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime
import kotlin.math.abs

class MemberAdminService(
    private val tokenService: TokenService,
    private val bizNoGenerator: BizNoGenerator? = null,
    private val tagService: MemberTagService? = null,
) {

    suspend fun listMembers(
        keyword: String?,
        status: Int?,
        startDate: String?,
        endDate: String?,
        tagId: Long? = null,
        query: PageQuery,
    ): PageResult<MemberAdminDto> {
        if (status != null && status !in 0..1) {
            paramError("status 取值不合法", "status")
        }
        val tagMemberIds = if (tagId != null && tagId > 0) {
            tagService?.resolveTagMemberIds(listOf(tagId)) ?: emptyList()
        } else {
            null
        }
        if (tagMemberIds != null && tagMemberIds.isEmpty()) {
            return PageResult.of(emptyList(), 0, query)
        }
        return dbQuery {
            val startAt: LocalDateTime? = startDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateStart(it) }
            val endAt: LocalDateTime? = endDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateEnd(it) }
            if (startAt != null && endAt != null && startAt.isAfter(endAt)) {
                paramError("开始日期不能晚于结束日期", "startDate")
            }
            if (tagMemberIds != null) {
                if (tagMemberIds.isEmpty()) return@dbQuery PageResult.of(emptyList(), 0, query)
            }
            var cond: Op<Boolean> = UsrMemberTable.notDeleted() and UsrMemberTable.deletedAt.isNull()
            keyword?.trim()?.takeIf { it.isNotEmpty() }?.let { raw ->
                val pattern = "%$raw%"
                cond = cond and ((UsrMemberTable.mobile like pattern) or (UsrMemberTable.nickname like pattern))
            }
            status?.let { cond = cond and (UsrMemberTable.status eq it.toShort()) }
            startAt?.let { cond = cond and (UsrMemberTable.createdAt greaterEq it) }
            endAt?.let { cond = cond and (UsrMemberTable.createdAt lessEq it) }
            tagMemberIds?.let { cond = cond and (UsrMemberTable.id inList it) }

            val total = UsrMemberTable.selectAll().where { cond }.count()
            val memberRows = UsrMemberTable.selectAll().where { cond }
                .orderBy(UsrMemberTable.createdAt to SortOrder.DESC, UsrMemberTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .toList()
            val tagsMap = loadTagsForMembersBlocking(memberRows.map { it[UsrMemberTable.id] })
            val rows = memberRows.map { it.toAdminDto(tagsMap[it[UsrMemberTable.id]].orEmpty()) }
            PageResult.of(rows, total, query)
        }
    }

    suspend fun getMemberDetail(memberId: Long): MemberDetailDto = dbQuery {
        val memberRow = findActiveRowById(memberId)
            ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")

        val addresses = UsrAddressTable.selectAll()
            .where { (UsrAddressTable.userId eq memberId) and UsrAddressTable.notDeleted() }
            .orderBy(
                UsrAddressTable.isDefault to SortOrder.DESC,
                UsrAddressTable.updatedAt to SortOrder.DESC,
                UsrAddressTable.id to SortOrder.DESC,
            )
            .map { it.toAddressDto() }

        val pointLogs = UsrPointLogTable.selectAll()
            .where { (UsrPointLogTable.userId eq memberId) and UsrPointLogTable.notDeleted() }
            .orderBy(UsrPointLogTable.createdAt to SortOrder.DESC, UsrPointLogTable.id to SortOrder.DESC)
            .limit(20)
            .map { it.toPointLogDto() }

        val loginLogs = UsrLoginLogTable.selectAll()
            .where { (UsrLoginLogTable.userId eq memberId) and UsrLoginLogTable.notDeleted() }
            .orderBy(UsrLoginLogTable.createdAt to SortOrder.DESC, UsrLoginLogTable.id to SortOrder.DESC)
            .limit(10)
            .map { it.toLoginLogDto() }

        val tagsMap = loadTagsForMembersBlocking(listOf(memberId))
        MemberDetailDto(
            profile = memberRow.toAdminDto(tagsMap[memberId].orEmpty()),
            addresses = addresses,
            pointLogs = pointLogs,
            loginLogs = loginLogs,
        )
    }

    suspend fun updateStatus(memberId: Long, status: Int, reason: String?): MemberAdminDto {
        if (status != 0 && status != 1) paramError("status 取值不合法", "status")
        val newStatus = status
        val reasonText = reason?.trim().orEmpty().take(255)
        val updated = dbTx {
            findActiveRowById(memberId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            UsrMemberTable.updateAudited({ UsrMemberTable.id eq memberId }) {
                it[UsrMemberTable.status] = newStatus.toShort()
                it[UsrMemberTable.blacklistReason] = if (newStatus == 1) reasonText else ""
            }
            findActiveRowById(memberId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        }
        if (newStatus == 1) {
            tokenService.revokeAll(SubjectType.MEMBER, memberId)
        }
        return updated.toAdminDto(loadTagsForMembersBlocking(listOf(memberId))[memberId].orEmpty())
    }

    suspend fun adjustPoints(memberId: Long, req: MemberPointsRequest): MemberAdminDto {
        val delta = req.changeQty
        if (delta == 0) paramError("积分变动值不能为 0", "changeQty")
        if (abs(delta.toLong()) > POINTS_ADJUST_LIMIT) {
            throw BizException(ErrorCodes.POINTS_LIMIT_EXCEEDED, "单次调整积分不能超过 10000")
        }
        val reasonText = req.reason.trim()
        if (reasonText.isEmpty()) paramError("调整原因不能为空", "reason")
        if (reasonText.length > 255) paramError("调整原因长度不能超过 255", "reason")

        val bizNo = (bizNoGenerator?.next("PT") ?: ("PT" + System.currentTimeMillis())).take(64)

        return dbTx {
            val row = UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.id eq memberId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .forUpdate(ForUpdateOption.ForUpdate)
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")

            val currentBalance = row[UsrMemberTable.pointsBalance]
            if (delta < 0 && currentBalance.toLong() + delta.toLong() < 0L) {
                bizError(ErrorCodes.POINTS_NOT_ENOUGH, "积分余额不足")
            }

            val updatedRows = if (delta < 0) {
                val need = -delta
                UsrMemberTable.updateAudited({
                    (UsrMemberTable.id eq memberId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull() and
                        (UsrMemberTable.pointsBalance greaterEq need)
                }) {
                    it[UsrMemberTable.pointsBalance] = UsrMemberTable.pointsBalance + delta
                }
            } else {
                UsrMemberTable.updateAudited({
                    (UsrMemberTable.id eq memberId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }) {
                    it[UsrMemberTable.pointsBalance] = UsrMemberTable.pointsBalance + delta
                }
            }
            if (updatedRows == 0) {
                if (delta < 0) bizError(ErrorCodes.POINTS_NOT_ENOUGH, "积分余额不足")
                bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            }

            val afterRow = UsrMemberTable.selectAll()
                .where { UsrMemberTable.id eq memberId }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            val afterBalance = afterRow[UsrMemberTable.pointsBalance]
            insertPointLog(
                memberId = memberId,
                qtyDelta = delta,
                afterBalance = afterBalance,
                typeCode = 3,
                bizCode = bizNo,
                remarkText = reasonText,
            )
            afterRow.toAdminDto(loadTagsForMembersBlocking(listOf(memberId))[memberId].orEmpty())
        }
    }

    suspend fun listPointLogs(memberId: Long, query: PageQuery): PageResult<PointLogDto> = dbQuery {
        findActiveRowById(memberId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        val cond: Op<Boolean> = (UsrPointLogTable.userId eq memberId) and UsrPointLogTable.notDeleted()
        val total = UsrPointLogTable.selectAll().where { cond }.count()
        val rows = UsrPointLogTable.selectAll().where { cond }
            .orderBy(UsrPointLogTable.createdAt to SortOrder.DESC, UsrPointLogTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { it.toPointLogDto() }
        PageResult.of(rows, total, query)
    }

    private fun findActiveRowById(memberId: Long): ResultRow? =
        UsrMemberTable.selectAll()
            .where {
                (UsrMemberTable.id eq memberId) and
                    UsrMemberTable.notDeleted() and
                    UsrMemberTable.deletedAt.isNull()
            }
            .limit(1)
            .firstOrNull()

    companion object {
        private const val POINTS_ADJUST_LIMIT = 10_000L
    }
}
