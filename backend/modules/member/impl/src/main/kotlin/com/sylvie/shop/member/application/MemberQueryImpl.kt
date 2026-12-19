package com.sylvie.shop.member.application

import com.sylvie.shop.member.api.AddressSnapshot
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.member.api.spi.MemberTagRulePort
import com.sylvie.shop.member.api.MemberSnapshot
import com.sylvie.shop.member.api.PointsDeductResult
import com.sylvie.shop.member.infrastructure.UsrAddressTable
import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.member.infrastructure.UsrPointLogTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

internal fun ResultRow.toMemberSnapshot(): MemberSnapshot = MemberSnapshot(
    id = this[UsrMemberTable.id],
    mobile = this[UsrMemberTable.mobile],
    nickname = this[UsrMemberTable.nickname],
    avatarUrl = this[UsrMemberTable.avatarUrl],
    status = this[UsrMemberTable.status].toInt(),
    level = this[UsrMemberTable.level].toInt(),
    pointsBalance = this[UsrMemberTable.pointsBalance],
    registeredAt = this[UsrMemberTable.createdAt],
)

internal fun ResultRow.toAddressSnapshot(): AddressSnapshot = AddressSnapshot(
    id = this[UsrAddressTable.id],
    userId = this[UsrAddressTable.userId],
    receiverName = this[UsrAddressTable.receiverName],
    receiverPhone = this[UsrAddressTable.receiverPhone],
    province = this[UsrAddressTable.province],
    city = this[UsrAddressTable.city],
    district = this[UsrAddressTable.district],
    detailAddress = this[UsrAddressTable.detailAddress],
    postalCode = this[UsrAddressTable.postalCode],
    tag = this[UsrAddressTable.tag],
)

class MemberQueryImpl(
    private val tagRulePort: MemberTagRulePort? = null,
) : MemberQuery {
    private val log = LoggerFactory.getLogger(MemberQueryImpl::class.java)

    override fun getMember(userId: Long): MemberSnapshot? = dbTxBlocking {
        UsrMemberTable.selectAll()
            .where {
                (UsrMemberTable.id eq userId) and
                    UsrMemberTable.notDeleted() and
                    UsrMemberTable.deletedAt.isNull()
            }
            .limit(1)
            .firstOrNull()
            ?.toMemberSnapshot()
    }

    override fun findByMobile(mobile: String): MemberSnapshot? {
        val mobileNo = mobile.trim()
        if (mobileNo.isEmpty()) return null
        return dbTxBlocking {
            UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.mobile eq mobileNo) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .orderBy(UsrMemberTable.id to SortOrder.DESC)
                .limit(1)
                .firstOrNull()
                ?.toMemberSnapshot()
        }
    }

    override fun allMemberIds(): List<Long> = dbTxBlocking {
        UsrMemberTable.selectAll()
            .where { UsrMemberTable.notDeleted() and UsrMemberTable.deletedAt.isNull() }
            .orderBy(UsrMemberTable.id to SortOrder.ASC)
            .map { it[UsrMemberTable.id] }
    }

    override fun getAddress(userId: Long, addressId: Long): AddressSnapshot? = dbTxBlocking {
        UsrAddressTable.selectAll()
            .where {
                (UsrAddressTable.id eq addressId) and
                    (UsrAddressTable.userId eq userId) and
                    UsrAddressTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
            ?.toAddressSnapshot()
    }

    override fun listAddresses(userId: Long): List<AddressSnapshot> = dbTxBlocking {
        UsrAddressTable.selectAll()
            .where { (UsrAddressTable.userId eq userId) and UsrAddressTable.notDeleted() }
            .orderBy(
                UsrAddressTable.isDefault to SortOrder.DESC,
                UsrAddressTable.updatedAt to SortOrder.DESC,
                UsrAddressTable.id to SortOrder.DESC,
            )
            .map { it.toAddressSnapshot() }
    }

    override fun deductPoints(userId: Long, points: Int, bizNo: String, remark: String): PointsDeductResult {
        if (points < 0) {
            val current = getMember(userId)?.pointsBalance ?: 0
            return PointsDeductResult(false, 0, current, "扣减积分数量不合法")
        }
        var attempts = 0
        while (attempts < 3) {
            val outcome = dbTxBlocking {
                val row = UsrMemberTable.selectAll()
                    .where {
                        (UsrMemberTable.id eq userId) and
                            UsrMemberTable.notDeleted() and
                            UsrMemberTable.deletedAt.isNull()
                    }
                    .forUpdate(ForUpdateOption.ForUpdate)
                    .limit(1)
                    .firstOrNull()
                if (row == null) {
                    DeductOutcome(PointsDeductResult(false, 0, 0, "会员不存在"))
                } else {
                    val balance = row[UsrMemberTable.pointsBalance]
                    if (balance < points) {
                        DeductOutcome(PointsDeductResult(false, 0, balance, "积分余额不足"))
                    } else if (points == 0) {
                        DeductOutcome(PointsDeductResult(true, 0, balance, ""))
                    } else {
                        val updated = UsrMemberTable.updateAudited({
                            (UsrMemberTable.id eq userId) and
                                UsrMemberTable.notDeleted() and
                                UsrMemberTable.deletedAt.isNull() and
                                (UsrMemberTable.pointsBalance eq balance)
                        }) {
                            it[UsrMemberTable.pointsBalance] = balance - points
                        }
                        if (updated == 0) {
                            DeductOutcome(
                                PointsDeductResult(false, 0, balance, "积分余额已变更，请重试"),
                                retry = true,
                            )
                        } else {
                            val after = balance - points
                            insertPointLog(
                                memberId = userId,
                                qtyDelta = -points,
                                afterBalance = after,
                                typeCode = 1,
                                bizCode = bizNo,
                                remarkText = remark,
                            )
                            DeductOutcome(PointsDeductResult(true, points, after, ""))
                        }
                    }
                }
            }
            if (!outcome.retry) return outcome.result
            attempts++
        }
        val latestBalance = getMember(userId)?.pointsBalance ?: 0
        return PointsDeductResult(false, 0, latestBalance, "积分余额已变更，请重试")
    }

    override fun restorePoints(userId: Long, points: Int, bizNo: String, remark: String) {
        if (points <= 0) return
        val safeBizNo = bizNo.trim()
        val note = remark.trim().ifEmpty { "订单取消退回" }
        val applied = dbTxBlocking {
            val member = UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.id eq userId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .forUpdate(ForUpdateOption.ForUpdate)
                .limit(1)
                .firstOrNull()
            if (member == null) {
                log.warn("退回积分失败：会员 {} 不存在或已注销", userId)
                return@dbTxBlocking false
            }
            if (safeBizNo.isNotEmpty()) {
                val duplicated = UsrPointLogTable.selectAll()
                    .where {
                        (UsrPointLogTable.bizNo eq safeBizNo) and
                            (UsrPointLogTable.type eq 2.toShort()) and
                            UsrPointLogTable.notDeleted()
                    }
                    .forUpdate(ForUpdateOption.ForUpdate)
                    .limit(1)
                    .firstOrNull() != null
                if (duplicated) {
                    log.debug("退回积分幂等忽略：bizNo={} userId={}", safeBizNo, userId)
                    return@dbTxBlocking false
                }
            }
            UsrMemberTable.updateAudited({
                (UsrMemberTable.id eq userId) and
                    UsrMemberTable.notDeleted() and
                    UsrMemberTable.deletedAt.isNull()
            }) {
                it[UsrMemberTable.pointsBalance] = UsrMemberTable.pointsBalance + points
            }
            val after = UsrMemberTable.selectAll()
                .where { UsrMemberTable.id eq userId }
                .limit(1)
                .first()[UsrMemberTable.pointsBalance]
            insertPointLog(
                memberId = userId,
                qtyDelta = points,
                afterBalance = after,
                typeCode = 2,
                bizCode = safeBizNo,
                remarkText = note,
            )
            true
        }
        if (applied) {
            log.info("退回积分成功：userId={} points={} bizNo={}", userId, points, safeBizNo)
        }
    }

    override fun grantPoints(userId: Long, points: Int, bizNo: String, remark: String) {
        if (points <= 0) return
        val safeBizNo = bizNo.trim()
        val note = remark.trim().ifEmpty { "确认收货赠送" }
        val applied = dbTxBlocking {
            val member = UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.id eq userId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .forUpdate(ForUpdateOption.ForUpdate)
                .limit(1)
                .firstOrNull()
            if (member == null) {
                log.warn("发放积分失败：会员 {} 不存在或已注销", userId)
                return@dbTxBlocking false
            }
            if (safeBizNo.isNotEmpty()) {
                val duplicated = UsrPointLogTable.selectAll()
                    .where {
                        (UsrPointLogTable.bizNo eq safeBizNo) and
                            (UsrPointLogTable.type eq 0.toShort()) and
                            UsrPointLogTable.notDeleted()
                    }
                    .forUpdate(ForUpdateOption.ForUpdate)
                    .limit(1)
                    .firstOrNull() != null
                if (duplicated) {
                    log.debug("发放积分幂等忽略：bizNo={} userId={}", safeBizNo, userId)
                    return@dbTxBlocking false
                }
            }
            UsrMemberTable.updateAudited({
                (UsrMemberTable.id eq userId) and
                    UsrMemberTable.notDeleted() and
                    UsrMemberTable.deletedAt.isNull()
            }) {
                it[UsrMemberTable.pointsBalance] = UsrMemberTable.pointsBalance + points
            }
            val after = UsrMemberTable.selectAll()
                .where { UsrMemberTable.id eq userId }
                .limit(1)
                .first()[UsrMemberTable.pointsBalance]
            insertPointLog(
                memberId = userId,
                qtyDelta = points,
                afterBalance = after,
                typeCode = 0,
                bizCode = safeBizNo,
                remarkText = note,
            )
            true
        }
        if (applied) {
            log.info("发放积分成功：userId={} points={} bizNo={}", userId, points, safeBizNo)
        }
    }

    override fun isNewUserWithinDays(userId: Long, days: Int): Boolean = dbTxBlocking {
        val threshold = TimeUtils.now().minusDays(days.toLong())
        UsrMemberTable.selectAll()
            .where {
                (UsrMemberTable.id eq userId) and
                    UsrMemberTable.notDeleted() and
                    UsrMemberTable.deletedAt.isNull() and
                    (UsrMemberTable.createdAt greaterEq threshold)
            }
            .limit(1)
            .count() > 0
    }

    private data class DeductOutcome(
        val result: PointsDeductResult,
        val retry: Boolean = false,
    )

    override fun memberIdsByTagIds(tagIds: Collection<Long>): List<Long> =
        resolveTagMemberIdsBlocking(tagIds, tagRulePort)
}
