package com.sylvie.shop.member.application

import com.sylvie.shop.member.api.spi.MemberTagRulePort
import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.member.infrastructure.UsrMemberTagRelTable
import com.sylvie.shop.member.infrastructure.UsrMemberTagTable
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

internal fun activeMemberIdsBlocking(): List<Long> = dbTxBlocking {
    UsrMemberTable.selectAll()
        .where { UsrMemberTable.notDeleted() and UsrMemberTable.deletedAt.isNull() }
        .map { it[UsrMemberTable.id] }
}

internal fun resolveTagMemberIdsBlocking(
    tagIds: Collection<Long>,
    rulePort: MemberTagRulePort?,
): List<Long> {
    val ids = tagIds.filter { it > 0 }.distinct()
    if (ids.isEmpty()) return emptyList()
    val candidates = activeMemberIdsBlocking()
    if (candidates.isEmpty()) return emptyList()
    val candidateSet = candidates.toSet()
    return dbTxBlocking {
        val tags = UsrMemberTagTable.selectAll()
            .where {
                (UsrMemberTagTable.id inList ids) and
                    (UsrMemberTagTable.status eq 1.toShort()) and
                    UsrMemberTagTable.notDeleted()
            }
            .toList()
        val result = LinkedHashSet<Long>()
        val manualTagIds = tags.filter { it[UsrMemberTagTable.ruleType].toInt() == 0 }.map { it[UsrMemberTagTable.id] }
        if (manualTagIds.isNotEmpty()) {
            UsrMemberTagRelTable.selectAll()
                .where {
                    (UsrMemberTagRelTable.tagId inList manualTagIds) and UsrMemberTagRelTable.notDeleted()
                }
                .forEach { row ->
                    val memberId = row[UsrMemberTagRelTable.memberId]
                    if (memberId in candidateSet) result.add(memberId)
                }
        }
        tags.filter { it[UsrMemberTagTable.ruleType].toInt() != 0 }.forEach { tag ->
            val matched = rulePort?.filterMemberIdsByRule(
                tag[UsrMemberTagTable.ruleType].toInt(),
                tag[UsrMemberTagTable.ruleDays],
                candidates,
            ).orEmpty()
            result.addAll(matched.filter { it in candidateSet })
        }
        result.toList()
    }
}

internal fun loadTagsForMembersBlocking(memberIds: Collection<Long>): Map<Long, List<MemberTagBriefDto>> {
    val ids = memberIds.filter { it > 0 }.distinct()
    if (ids.isEmpty()) return emptyMap()
    return dbTxBlocking {
        val rels = UsrMemberTagRelTable.selectAll()
            .where { (UsrMemberTagRelTable.memberId inList ids) and UsrMemberTagRelTable.notDeleted() }
            .toList()
        if (rels.isEmpty()) return@dbTxBlocking emptyMap<Long, List<MemberTagBriefDto>>()
        val tagIds = rels.map { it[UsrMemberTagRelTable.tagId] }.distinct()
        val tags = UsrMemberTagTable.selectAll()
            .where { (UsrMemberTagTable.id inList tagIds) and UsrMemberTagTable.notDeleted() }
            .orderBy(UsrMemberTagTable.sort to SortOrder.ASC, UsrMemberTagTable.id to SortOrder.ASC)
            .associate { row ->
                row[UsrMemberTagTable.id] to MemberTagBriefDto(
                    id = row[UsrMemberTagTable.id],
                    name = row[UsrMemberTagTable.name],
                    color = row[UsrMemberTagTable.color],
                    ruleType = row[UsrMemberTagTable.ruleType].toInt(),
                )
            }
        rels.groupBy({ it[UsrMemberTagRelTable.memberId] }, { it[UsrMemberTagRelTable.tagId] })
            .mapValues { (_, tids) -> tids.mapNotNull { tags[it] }.distinctBy { it.id } }
    }
}

class MemberTagService(
    private val rulePort: MemberTagRulePort? = null,
) {

    suspend fun listTags(): List<MemberTagDto> = dbQuery {
        val tags = UsrMemberTagTable.selectAll()
            .where { UsrMemberTagTable.notDeleted() }
            .orderBy(UsrMemberTagTable.sort to SortOrder.ASC, UsrMemberTagTable.id to SortOrder.ASC)
            .toList()
        val candidates = activeMemberIdsBlocking()
        val candidateSet = candidates.toSet()
        val manualCounts = UsrMemberTagRelTable.selectAll()
            .where { UsrMemberTagRelTable.notDeleted() }
            .toList()
            .filter { it[UsrMemberTagRelTable.memberId] in candidateSet }
            .groupBy { it[UsrMemberTagRelTable.tagId] }
            .mapValues { (_, rows) -> rows.map { it[UsrMemberTagRelTable.memberId] }.distinct().size }
        tags.map { row ->
            val ruleType = row[UsrMemberTagTable.ruleType].toInt()
            val count = if (ruleType == 0) {
                manualCounts[row[UsrMemberTagTable.id]] ?: 0
            } else if (row[UsrMemberTagTable.status] == 1.toShort()) {
                rulePort?.filterMemberIdsByRule(ruleType, row[UsrMemberTagTable.ruleDays], candidates)?.count { it in candidateSet } ?: 0
            } else {
                0
            }
            row.toTagDto(count)
        }
    }

    suspend fun createTag(req: MemberTagSaveRequest): MemberTagDto {
        val input = validateTag(req, excludeId = null)
        val id = dbTx {
            UsrMemberTagTable.insertAudited {
                it[name] = input.name
                it[color] = input.color
                it[ruleType] = input.ruleType.toShort()
                it[ruleDays] = input.ruleDays
                it[sort] = input.sort
                it[status] = input.status.toShort()
                it[remark] = input.remark
            } get UsrMemberTagTable.id
        }
        return listTags().first { it.id == id }
    }

    suspend fun updateTag(id: Long, req: MemberTagSaveRequest): MemberTagDto {
        val input = validateTag(req, excludeId = id)
        dbTx {
            val rows = UsrMemberTagTable.updateAudited({ (UsrMemberTagTable.id eq id) and UsrMemberTagTable.notDeleted() }) {
                it[name] = input.name
                it[color] = input.color
                it[ruleType] = input.ruleType.toShort()
                it[ruleDays] = input.ruleDays
                it[sort] = input.sort
                it[status] = input.status.toShort()
                it[remark] = input.remark
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "标签不存在")
        }
        return listTags().first { it.id == id }
    }

    suspend fun deleteTag(id: Long) {
        dbTx {
            val rows = UsrMemberTagTable.softDeleteById(id)
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "标签不存在")
            UsrMemberTagRelTable.deleteWhere { UsrMemberTagRelTable.tagId eq id }
        }
    }

    suspend fun assignMemberTags(memberId: Long, tagIds: List<Long>): List<MemberTagBriefDto> {
        val ids = tagIds.filter { it > 0 }.distinct()
        val result = dbTx {
            val exists = UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.id eq memberId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .count() > 0
            if (!exists) bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            if (ids.isNotEmpty()) {
                val tags = UsrMemberTagTable.selectAll()
                    .where { (UsrMemberTagTable.id inList ids) and UsrMemberTagTable.notDeleted() }
                    .toList()
                if (tags.size != ids.size) paramError("存在无效的标签", "tagIds")
                if (tags.any { it[UsrMemberTagTable.ruleType].toInt() != 0 }) {
                    paramError("规则标签由系统自动计算，不能手动分配", "tagIds")
                }
            }
            UsrMemberTagRelTable.deleteWhere { UsrMemberTagRelTable.memberId eq memberId }
            ids.forEach { tagId ->
                UsrMemberTagRelTable.insertAudited {
                    it[UsrMemberTagRelTable.memberId] = memberId
                    it[UsrMemberTagRelTable.tagId] = tagId
                }
            }
            loadTagsForMembersBlocking(listOf(memberId))[memberId].orEmpty()
        }
        return result
    }

    suspend fun resolveTagMemberIds(tagIds: Collection<Long>): List<Long> =
        resolveTagMemberIdsBlocking(tagIds, rulePort)

    suspend fun loadTagsForMembers(memberIds: Collection<Long>): Map<Long, List<MemberTagBriefDto>> =
        loadTagsForMembersBlocking(memberIds)

    private data class TagInput(
        val name: String,
        val color: String,
        val ruleType: Int,
        val ruleDays: Int,
        val sort: Int,
        val status: Int,
        val remark: String,
    )

    private fun validateTag(req: MemberTagSaveRequest, excludeId: Long?): TagInput {
        val name = req.name.trim()
        if (name.length < 1|| name.length > 16) paramError("标签名称长度需为 1-16 个字符", "name")
        if (req.ruleType !in 0..1) paramError("规则类型不合法", "ruleType")
        val ruleDays = if (req.ruleType == 1) {
            if (req.ruleDays !in 1..365) paramError("未下单天数需在 1-365 之间", "ruleDays")
            req.ruleDays
        } else {
            0
        }
        if (req.sort < 0) paramError("排序值不能为负数", "sort")
        if (req.status !in 0..1) paramError("状态取值只能为 0 或 1", "status")
        val color = req.color.trim()
        if (color.length > 16) paramError("颜色值过长", "color")
        val remark = req.remark.trim().take(255)
        val duplicated = dbTxBlocking {
            var cond: org.jetbrains.exposed.v1.core.Op<Boolean> =
                (UsrMemberTagTable.name eq name) and UsrMemberTagTable.notDeleted()
            if (excludeId != null) cond = cond and (UsrMemberTagTable.id neq excludeId)
            UsrMemberTagTable.selectAll().where { cond }.count() > 0
        }
        if (duplicated) bizError(ErrorCodes.CONFLICT, "标签名称已存在")
        return TagInput(name, color, req.ruleType, ruleDays, req.sort, req.status, remark)
    }

    private fun ResultRow.toTagDto(memberCount: Int): MemberTagDto = MemberTagDto(
        id = this[UsrMemberTagTable.id],
        name = this[UsrMemberTagTable.name],
        color = this[UsrMemberTagTable.color],
        ruleType = this[UsrMemberTagTable.ruleType].toInt(),
        ruleTypeText = if (this[UsrMemberTagTable.ruleType].toInt() == 0) "手动标签" else "N天未下单",
        ruleDays = this[UsrMemberTagTable.ruleDays],
        sort = this[UsrMemberTagTable.sort],
        status = this[UsrMemberTagTable.status].toInt(),
        remark = this[UsrMemberTagTable.remark],
        memberCount = memberCount,
        createdAt = TimeUtils.formatIso(this[UsrMemberTagTable.createdAt]) ?: "",
    )
}
