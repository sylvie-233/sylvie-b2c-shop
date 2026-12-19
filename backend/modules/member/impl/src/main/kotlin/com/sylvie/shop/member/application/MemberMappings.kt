package com.sylvie.shop.member.application

import com.sylvie.shop.member.infrastructure.UsrAddressTable
import com.sylvie.shop.member.infrastructure.UsrLoginLogTable
import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.member.infrastructure.UsrPointLogTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.logger.MaskUtils
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

internal data class MemberRecord(
    val id: Long,
    val mobile: String,
    val passwordHash: String,
    val nickname: String,
    val avatarUrl: String,
    val gender: Int,
    val status: Int,
    val blacklistReason: String,
    val level: Int,
    val pointsBalance: Int,
    val registerSource: Int,
    val lastLoginAt: java.time.LocalDateTime?,
    val lastLoginIp: String,
    val cancelStatus: Int,
    val cancelApplyAt: java.time.LocalDateTime?,
    val createdAt: java.time.LocalDateTime,
)

internal fun ResultRow.toMemberRecord(): MemberRecord = MemberRecord(
    id = this[UsrMemberTable.id],
    mobile = this[UsrMemberTable.mobile],
    passwordHash = this[UsrMemberTable.passwordHash],
    nickname = this[UsrMemberTable.nickname],
    avatarUrl = this[UsrMemberTable.avatarUrl],
    gender = this[UsrMemberTable.gender].toInt(),
    status = this[UsrMemberTable.status].toInt(),
    blacklistReason = this[UsrMemberTable.blacklistReason],
    level = this[UsrMemberTable.level].toInt(),
    pointsBalance = this[UsrMemberTable.pointsBalance],
    registerSource = this[UsrMemberTable.registerSource].toInt(),
    lastLoginAt = this[UsrMemberTable.lastLoginAt],
    lastLoginIp = this[UsrMemberTable.lastLoginIp],
    cancelStatus = this[UsrMemberTable.cancelStatus].toInt(),
    cancelApplyAt = this[UsrMemberTable.cancelApplyAt],
    createdAt = this[UsrMemberTable.createdAt],
)

// 以下两个查询必须在事务内调用
internal fun findActiveMemberById(memberId: Long): MemberRecord? =
    UsrMemberTable.selectAll()
        .where {
            (UsrMemberTable.id eq memberId) and
                UsrMemberTable.notDeleted() and
                UsrMemberTable.deletedAt.isNull()
        }
        .limit(1)
        .firstOrNull()
        ?.toMemberRecord()

internal fun findActiveMemberByMobile(mobileNo: String): MemberRecord? =
    UsrMemberTable.selectAll()
        .where {
            (UsrMemberTable.mobile eq mobileNo) and
                UsrMemberTable.notDeleted() and
                UsrMemberTable.deletedAt.isNull()
        }
        .orderBy(UsrMemberTable.id to SortOrder.DESC)
        .limit(1)
        .firstOrNull()
        ?.toMemberRecord()

internal fun MemberRecord.toProfileDto(): MemberProfileDto = MemberProfileDto(
    id = id,
    mobile = mobile,
    maskedMobile = MaskUtils.maskMobile(mobile),
    nickname = nickname,
    avatarUrl = avatarUrl,
    gender = gender,
    status = status,
    level = level,
    pointsBalance = pointsBalance,
    registerSource = registerSource,
    createdAt = TimeUtils.formatIsoRequired(createdAt),
)

internal fun ResultRow.toAdminDto(tags: List<MemberTagBriefDto> = emptyList()): MemberAdminDto = MemberAdminDto(
    id = this[UsrMemberTable.id],
    mobile = this[UsrMemberTable.mobile],
    nickname = this[UsrMemberTable.nickname],
    avatarUrl = this[UsrMemberTable.avatarUrl],
    gender = this[UsrMemberTable.gender].toInt(),
    status = this[UsrMemberTable.status].toInt(),
    blacklistReason = this[UsrMemberTable.blacklistReason],
    level = this[UsrMemberTable.level].toInt(),
    pointsBalance = this[UsrMemberTable.pointsBalance],
    registerSource = this[UsrMemberTable.registerSource].toInt(),
    lastLoginAt = TimeUtils.formatIso(this[UsrMemberTable.lastLoginAt]),
    createdAt = TimeUtils.formatIsoRequired(this[UsrMemberTable.createdAt]),
    tags = tags,
)

internal fun ResultRow.toAddressDto(): AddressDto = AddressDto(
    id = this[UsrAddressTable.id],
    receiverName = this[UsrAddressTable.receiverName],
    receiverPhone = this[UsrAddressTable.receiverPhone],
    province = this[UsrAddressTable.province],
    city = this[UsrAddressTable.city],
    district = this[UsrAddressTable.district],
    detailAddress = this[UsrAddressTable.detailAddress],
    postalCode = this[UsrAddressTable.postalCode],
    tag = this[UsrAddressTable.tag],
    isDefault = this[UsrAddressTable.isDefault] == 1.toShort(),
)

internal fun pointTypeText(typeCode: Int): String = when (typeCode) {
    0 -> "下单赠送"
    1 -> "消费抵扣"
    2 -> "退款扣回"
    3 -> "后台调整"
    4 -> "过期"
    else -> "其他"
}

internal fun ResultRow.toPointLogDto(): PointLogDto {
    val logType = this[UsrPointLogTable.type].toInt()
    return PointLogDto(
        id = this[UsrPointLogTable.id],
        changeQty = this[UsrPointLogTable.changeQty],
        balanceAfter = this[UsrPointLogTable.balanceAfter],
        type = logType,
        typeText = pointTypeText(logType),
        bizNo = this[UsrPointLogTable.bizNo],
        remark = this[UsrPointLogTable.remark],
        createdAt = TimeUtils.formatIsoRequired(this[UsrPointLogTable.createdAt]),
    )
}

internal fun ResultRow.toLoginLogDto(): LoginLogDto = LoginLogDto(
    id = this[UsrLoginLogTable.id],
    ip = this[UsrLoginLogTable.ip],
    userAgent = this[UsrLoginLogTable.userAgent],
    loginType = this[UsrLoginLogTable.loginType].toInt(),
    success = this[UsrLoginLogTable.success] == 1.toShort(),
    createdAt = TimeUtils.formatIsoRequired(this[UsrLoginLogTable.createdAt]),
)

// 必须在事务内调用
internal fun insertPointLog(
    memberId: Long,
    qtyDelta: Int,
    afterBalance: Int,
    typeCode: Int,
    bizCode: String,
    remarkText: String,
) {
    val safeBizCode = bizCode.take(64)
    val safeRemark = remarkText.take(255)
    UsrPointLogTable.insertAudited {
        it[UsrPointLogTable.userId] = memberId
        it[UsrPointLogTable.changeQty] = qtyDelta
        it[UsrPointLogTable.balanceAfter] = afterBalance
        it[UsrPointLogTable.type] = typeCode.toShort()
        it[UsrPointLogTable.bizNo] = safeBizCode
        it[UsrPointLogTable.remark] = safeRemark
    }
}

// 必须在事务内调用
internal fun insertLoginLog(
    memberId: Long,
    ipText: String,
    agentText: String,
    typeCode: Int,
    isSuccess: Boolean,
) {
    val safeIp = ipText.take(45)
    val safeAgent = agentText.take(255)
    val successFlag = if (isSuccess) 1.toShort() else 0.toShort()
    UsrLoginLogTable.insertAudited {
        it[UsrLoginLogTable.userId] = memberId
        it[UsrLoginLogTable.ip] = safeIp
        it[UsrLoginLogTable.userAgent] = safeAgent
        it[UsrLoginLogTable.loginType] = typeCode.toShort()
        it[UsrLoginLogTable.success] = successFlag
    }
}
