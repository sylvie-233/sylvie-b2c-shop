package com.sylvie.shop.marketing.application

import com.sylvie.shop.marketing.infrastructure.MktActivityItemTable
import com.sylvie.shop.marketing.infrastructure.MktActivityOrderTable
import com.sylvie.shop.marketing.infrastructure.MktActivityTable
import com.sylvie.shop.marketing.infrastructure.MktCouponRecordTable
import com.sylvie.shop.marketing.infrastructure.MktCouponScopeTable
import com.sylvie.shop.marketing.infrastructure.MktCouponTable
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.logger.MaskUtils
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.SkuSnapshot
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.math.BigDecimal
import java.time.LocalDateTime

private data class ValidatedCoupon(
    val name: String,
    val type: Int,
    val amount: BigDecimal,
    val discountRate: BigDecimal,
    val maxDiscountAmount: BigDecimal,
    val minAmount: BigDecimal,
    val scopeType: Int,
    val scopeIds: List<Long>,
    val validType: Int,
    val startAt: LocalDateTime?,
    val endAt: LocalDateTime?,
    val validDays: Int,
    val receiveStartAt: LocalDateTime?,
    val receiveEndAt: LocalDateTime?,
    val totalCount: Int,
    val perUserLimit: Int,
    val isPublic: Boolean,
    val status: Int,
    val description: String,
)

private data class ParsedItemInput(
    val productId: Long,
    val skuId: Long,
    val activityPrice: BigDecimal,
    val activityStock: Int,
    val limitPerUser: Int,
    val sort: Int,
)

private data class ValidatedActivityItem(
    val productId: Long,
    val skuId: Long,
    val activityPrice: BigDecimal,
    val activityStock: Int,
    val limitPerUser: Int,
    val sort: Int,
)

private data class ValidatedActivity(
    val name: String,
    val type: Int,
    val startAt: LocalDateTime,
    val endAt: LocalDateTime,
    val description: String,
    val ruleJson: String?,
    val limitPerUser: Int,
    val scopeType: Int,
    val coverUrl: String,
    val sort: Int,
    val status: Int,
    val items: List<ValidatedActivityItem>,
)

private data class GrantTarget(
    val label: String,
    val userId: Long?,
)

private data class CouponRecordRaw(
    val id: Long,
    val recordNo: String,
    val couponId: Long,
    val userId: Long,
    val status: Int,
    val receiveSource: Int,
    val validStartAt: String,
    val validEndAt: String,
    val usedAt: String?,
    val orderNo: String,
    val issuedBy: Long,
    val createdAt: String,
)

class MarketingAdminService(
    private val productQuery: ProductQuery,
    private val memberQuery: MemberQuery,
    private val bizNoGenerator: BizNoGenerator,
) {

    // ==================== 优惠券管理 ====================

    suspend fun listCoupons(keyword: String?, status: Int?, query: PageQuery): PageResult<CouponAdminDto> = dbQuery {
        var condition: Op<Boolean> = MktCouponTable.notDeleted()
        if (!keyword.isNullOrBlank()) {
            val pattern = "%${keyword.trim()}%"
            condition = condition and ((MktCouponTable.name like pattern) or (MktCouponTable.couponNo like pattern))
        }
        if (status != null) {
            condition = condition and (MktCouponTable.status eq status.toShort())
        }
        val total = MktCouponTable.selectAll().where { condition }.count()
        val rows = MktCouponTable.selectAll().where { condition }
            .orderBy(MktCouponTable.createdAt to SortOrder.DESC, MktCouponTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .toList()
        val scopes = loadScopeIds(rows.map { it[MktCouponTable.id] })
        val list = rows.map { row ->
            val couponId = row[MktCouponTable.id]
            toCouponAdminDto(row, scopes[couponId].orEmpty())
        }
        PageResult.of(list, total, query)
    }

    suspend fun getCoupon(id: Long): CouponAdminDto = dbQuery {
        val row = MktCouponTable.selectAll()
            .where { (MktCouponTable.id eq id) and MktCouponTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?: bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
        toCouponAdminDto(row, loadScopeIds(listOf(id))[id].orEmpty())
    }

    suspend fun createCoupon(req: CouponSaveRequest): CouponAdminDto {
        val validated = validateCoupon(req)
        val couponNo = bizNoGenerator.next("CPN")
        val id = dbTx {
            val newId = MktCouponTable.insertAudited {
                it[MktCouponTable.couponNo] = couponNo.take(32)
                it[MktCouponTable.name] = validated.name
                it[MktCouponTable.type] = validated.type.toShort()
                it[MktCouponTable.amount] = validated.amount
                it[MktCouponTable.discountRate] = validated.discountRate
                it[MktCouponTable.maxDiscountAmount] = validated.maxDiscountAmount
                it[MktCouponTable.minAmount] = validated.minAmount
                it[MktCouponTable.scopeType] = validated.scopeType.toShort()
                it[MktCouponTable.validType] = validated.validType.toShort()
                it[MktCouponTable.startAt] = validated.startAt
                it[MktCouponTable.endAt] = validated.endAt
                it[MktCouponTable.validDays] = validated.validDays
                it[MktCouponTable.receiveStartAt] = validated.receiveStartAt
                it[MktCouponTable.receiveEndAt] = validated.receiveEndAt
                it[MktCouponTable.totalCount] = validated.totalCount
                it[MktCouponTable.receivedCount] = 0
                it[MktCouponTable.usedCount] = 0
                it[MktCouponTable.perUserLimit] = validated.perUserLimit
                it[MktCouponTable.isPublic] = (if (validated.isPublic) 1 else 0).toShort()
                it[MktCouponTable.status] = validated.status.toShort()
                it[MktCouponTable.description] = validated.description
            } get MktCouponTable.id
            replaceScopes(newId, validated.scopeType, validated.scopeIds)
            newId
        }
        return getCoupon(id)
    }

    suspend fun updateCoupon(id: Long, req: CouponSaveRequest): CouponAdminDto {
        val existingStatus = dbQuery {
            val row = MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq id) and MktCouponTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
            row[MktCouponTable.status].toInt()
        }
        if (existingStatus == 2) bizError(ErrorCodes.COUPON_DISABLED, "已作废的优惠券不可修改")
        val validated = validateCoupon(req)
        dbTx {
            val row = MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq id) and MktCouponTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
            if (row[MktCouponTable.status].toInt() == 2) {
                bizError(ErrorCodes.COUPON_DISABLED, "已作废的优惠券不可修改")
            }
            val received = row[MktCouponTable.receivedCount]
            if (validated.totalCount > 0 && validated.totalCount < received) {
                paramError("发行总量不能小于已领取数量", "totalCount")
            }
            MktCouponTable.updateAudited({
                (MktCouponTable.id eq id) and MktCouponTable.notDeleted()
            }) {
                it[MktCouponTable.name] = validated.name
                it[MktCouponTable.type] = validated.type.toShort()
                it[MktCouponTable.amount] = validated.amount
                it[MktCouponTable.discountRate] = validated.discountRate
                it[MktCouponTable.maxDiscountAmount] = validated.maxDiscountAmount
                it[MktCouponTable.minAmount] = validated.minAmount
                it[MktCouponTable.scopeType] = validated.scopeType.toShort()
                it[MktCouponTable.validType] = validated.validType.toShort()
                it[MktCouponTable.startAt] = validated.startAt
                it[MktCouponTable.endAt] = validated.endAt
                it[MktCouponTable.validDays] = validated.validDays
                it[MktCouponTable.receiveStartAt] = validated.receiveStartAt
                it[MktCouponTable.receiveEndAt] = validated.receiveEndAt
                it[MktCouponTable.totalCount] = validated.totalCount
                it[MktCouponTable.perUserLimit] = validated.perUserLimit
                it[MktCouponTable.isPublic] = (if (validated.isPublic) 1 else 0).toShort()
                it[MktCouponTable.status] = validated.status.toShort()
                it[MktCouponTable.description] = validated.description
            }
            replaceScopes(id, validated.scopeType, validated.scopeIds)
        }
        return getCoupon(id)
    }

    suspend fun invalidateCoupon(id: Long): CouponAdminDto {
        dbTx {
            MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq id) and MktCouponTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
            MktCouponTable.updateAudited({
                (MktCouponTable.id eq id) and MktCouponTable.notDeleted()
            }) {
                it[MktCouponTable.status] = 2.toShort()
            }
            MktCouponRecordTable.updateAudited({
                (MktCouponRecordTable.couponId eq id) and
                    (MktCouponRecordTable.status eq 0.toShort()) and
                    MktCouponRecordTable.notDeleted()
            }) {
                it[MktCouponRecordTable.status] = 3.toShort()
            }
        }
        return getCoupon(id)
    }

    suspend fun listCouponRecords(
        couponId: Long,
        status: Int?,
        query: PageQuery,
    ): PageResult<CouponRecordAdminDto> {
        val data = dbQuery {
            val exists = MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
            var condition: Op<Boolean> = (MktCouponRecordTable.couponId eq couponId) and
                MktCouponRecordTable.notDeleted()
            if (status != null) {
                condition = condition and (MktCouponRecordTable.status eq status.toShort())
            }
            val total = MktCouponRecordTable.selectAll().where { condition }.count()
            val raws = MktCouponRecordTable.selectAll().where { condition }
                .orderBy(MktCouponRecordTable.createdAt to SortOrder.DESC, MktCouponRecordTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { row ->
                    CouponRecordRaw(
                        id = row[MktCouponRecordTable.id],
                        recordNo = row[MktCouponRecordTable.recordNo],
                        couponId = row[MktCouponRecordTable.couponId],
                        userId = row[MktCouponRecordTable.userId],
                        status = row[MktCouponRecordTable.status].toInt(),
                        receiveSource = row[MktCouponRecordTable.receiveSource].toInt(),
                        validStartAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.validStartAt]),
                        validEndAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.validEndAt]),
                        usedAt = TimeUtils.formatIso(row[MktCouponRecordTable.usedAt]),
                        orderNo = row[MktCouponRecordTable.orderNo],
                        issuedBy = row[MktCouponRecordTable.issuedBy],
                        createdAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.createdAt]),
                    )
                }
            raws to total
        }
        val raws = data.first
        val total = data.second
        val userIds = raws.map { it.userId }.distinct()
        val members = userIds.associateWith { uid -> memberQuery.getMember(uid) }
        val list = raws.map { raw ->
            val member = members[raw.userId]
            CouponRecordAdminDto(
                id = raw.id,
                recordNo = raw.recordNo,
                couponId = raw.couponId,
                userId = raw.userId,
                userMobile = MaskUtils.maskMobile(member?.mobile),
                userNickname = member?.nickname ?: "",
                status = raw.status,
                receiveSource = raw.receiveSource,
                validStartAt = raw.validStartAt,
                validEndAt = raw.validEndAt,
                usedAt = raw.usedAt,
                orderNo = raw.orderNo,
                issuedBy = raw.issuedBy,
                createdAt = raw.createdAt,
            )
        }
        return PageResult.of(list, total, query)
    }

    suspend fun listMemberCoupons(
        userId: Long,
        status: Int?,
        query: PageQuery,
    ): PageResult<MemberCouponItemDto> {
        if (userId <= 0) paramError("会员 ID 不合法", "userId")
        if (status != null && status !in 0..2) paramError("status 取值不合法", "status")
        return dbQuery {
            var condition: Op<Boolean> = (MktCouponRecordTable.userId eq userId) and
                MktCouponRecordTable.notDeleted()
            if (status != null) condition = condition and (MktCouponRecordTable.status eq status.toShort())
            val total = MktCouponRecordTable.selectAll().where { condition }.count()
            val rows = MktCouponRecordTable.selectAll().where { condition }
                .orderBy(MktCouponRecordTable.createdAt to SortOrder.DESC, MktCouponRecordTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .toList()
            val couponIds = rows.map { it[MktCouponRecordTable.couponId] }.distinct()
            val coupons = if (couponIds.isEmpty()) emptyMap() else {
                MktCouponTable.selectAll()
                    .where { MktCouponTable.id inList couponIds }
                    .associate { it[MktCouponTable.id] to it }
            }
            val list = rows.map { row ->
                val coupon = coupons[row[MktCouponRecordTable.couponId]]
                MemberCouponItemDto(
                    id = row[MktCouponRecordTable.id],
                    recordNo = row[MktCouponRecordTable.recordNo],
                    couponId = row[MktCouponRecordTable.couponId],
                    couponName = coupon?.get(MktCouponTable.name) ?: "",
                    couponType = coupon?.get(MktCouponTable.type)?.toInt() ?: 0,
                    amount = Money.format(coupon?.get(MktCouponTable.amount) ?: BigDecimal.ZERO),
                    minAmount = Money.format(coupon?.get(MktCouponTable.minAmount) ?: BigDecimal.ZERO),
                    status = row[MktCouponRecordTable.status].toInt(),
                    validStartAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.validStartAt]),
                    validEndAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.validEndAt]),
                    usedAt = TimeUtils.formatIso(row[MktCouponRecordTable.usedAt]),
                    orderNo = row[MktCouponRecordTable.orderNo],
                    createdAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.createdAt]),
                )
            }
            PageResult.of(list, total, query)
        }
    }

    suspend fun grantCoupon(
        couponId: Long,
        req: CouponGrantRequest,
        adminId: Long,
    ): CouponGrantResultDto {
        val exists = dbQuery {
            MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
                .count() > 0
        }
        if (!exists) bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")

        val rawUserIds = req.userIds.orEmpty().filter { it > 0 }.distinct()
        val rawMobiles = req.mobiles.orEmpty().map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val rawTagIds = req.tagIds.orEmpty().filter { it > 0 }.distinct()
        if (!req.allUsers && rawUserIds.isEmpty() && rawMobiles.isEmpty() && rawTagIds.isEmpty()) {
            paramError("请指定发放对象", "userIds")
        }
        val tagUserIds = if (rawTagIds.isNotEmpty()) memberQuery.memberIdsByTagIds(rawTagIds) else emptyList()
        val targets = mutableListOf<GrantTarget>()
        val seenUserIds = mutableSetOf<Long>()
        if (req.allUsers) {
            memberQuery.allMemberIds().forEach { uid ->
                if (uid > 0 && seenUserIds.add(uid)) {
                    targets += GrantTarget(uid.toString(), uid)
                }
            }
        }
        rawUserIds.forEach { uid ->
            if (seenUserIds.add(uid)) {
                targets += GrantTarget(uid.toString(), uid)
            }
        }
        tagUserIds.forEach { uid ->
            if (uid > 0 && seenUserIds.add(uid)) {
                targets += GrantTarget("标签会员#$uid", uid)
            }
        }
        rawMobiles.forEach { mobile ->
            val member = memberQuery.findByMobile(mobile)
            if (member == null) {
                targets += GrantTarget(mobile, null)
            } else if (seenUserIds.add(member.id)) {
                targets += GrantTarget(mobile, member.id)
            }
        }
        if (targets.size > 2000) {
            bizError(ErrorCodes.CONFLICT, "单次发放人数不能超过 2000")
        }

        val skipped = mutableListOf<CouponGrantSkippedDto>()
        var grantedCount = 0
        dbTx {
            val coupon = MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
            val now = TimeUtils.now()
            val targetUserIds = targets.mapNotNull { it.userId }.distinct()
            val claimedCounts: MutableMap<Long, Int> = if (targetUserIds.isEmpty()) {
                mutableMapOf()
            } else {
                MktCouponRecordTable.selectAll()
                    .where {
                        (MktCouponRecordTable.couponId eq couponId) and
                            (MktCouponRecordTable.userId inList targetUserIds) and
                            MktCouponRecordTable.notDeleted()
                    }
                    .groupingBy { it[MktCouponRecordTable.userId] }
                    .eachCount()
                    .toMutableMap()
            }
            val couponEnabled = coupon[MktCouponTable.status].toInt() == 1
            val perUserLimit = coupon[MktCouponTable.perUserLimit]
            val (validStart, validEnd) = CouponPolicy.validWindow(
                validType = coupon[MktCouponTable.validType].toInt(),
                startAt = coupon[MktCouponTable.startAt],
                endAt = coupon[MktCouponTable.endAt],
                validDays = coupon[MktCouponTable.validDays],
                now = now,
            )
            for (target in targets) {
                val uid = target.userId
                if (uid == null) {
                    skipped += CouponGrantSkippedDto(target.label, "会员不存在")
                    continue
                }
                if (!couponEnabled) {
                    skipped += CouponGrantSkippedDto(target.label, "优惠券已停用或作废")
                    continue
                }
                val claimed = claimedCounts[uid] ?: 0
                if (claimed >= perUserLimit) {
                    skipped += CouponGrantSkippedDto(target.label, "已达领取上限")
                    continue
                }
                val updated = MktCouponTable.updateAudited({
                    (MktCouponTable.id eq couponId) and
                        (MktCouponTable.status eq 1.toShort()) and
                        ((MktCouponTable.totalCount eq 0) or (MktCouponTable.receivedCount less MktCouponTable.totalCount)) and
                        MktCouponTable.notDeleted()
                }) {
                    it[MktCouponTable.receivedCount] = MktCouponTable.receivedCount + 1
                }
                if (updated == 0) {
                    skipped += CouponGrantSkippedDto(target.label, "优惠券已领完")
                    continue
                }
                val recordNo = bizNoGenerator.next("CR")
                MktCouponRecordTable.insertAudited {
                    it[MktCouponRecordTable.recordNo] = recordNo.take(32)
                    it[MktCouponRecordTable.couponId] = couponId
                    it[MktCouponRecordTable.userId] = uid
                    it[MktCouponRecordTable.status] = 0.toShort()
                    it[MktCouponRecordTable.receiveSource] = 1.toShort()
                    it[MktCouponRecordTable.validStartAt] = validStart
                    it[MktCouponRecordTable.validEndAt] = validEnd
                    it[MktCouponRecordTable.usedAt] = null
                    it[MktCouponRecordTable.orderNo] = ""
                    it[MktCouponRecordTable.issuedBy] = adminId
                }
                claimedCounts[uid] = claimed + 1
                grantedCount++
            }
        }
        return CouponGrantResultDto(
            grantedCount = grantedCount,
            skippedCount = skipped.size,
            skipped = skipped,
        )
    }

    // ==================== 活动管理 ====================

    suspend fun listActivities(
        type: Int?,
        status: Int?,
        keyword: String?,
        query: PageQuery,
    ): PageResult<ActivityAdminDto> = dbQuery {
        var condition: Op<Boolean> = MktActivityTable.notDeleted()
        if (type != null) {
            condition = condition and (MktActivityTable.type eq type.toShort())
        }
        if (status != null) {
            condition = condition and (MktActivityTable.status eq status.toShort())
        }
        if (!keyword.isNullOrBlank()) {
            val pattern = "%${keyword.trim()}%"
            condition = condition and ((MktActivityTable.name like pattern) or (MktActivityTable.activityNo like pattern))
        }
        val total = MktActivityTable.selectAll().where { condition }.count()
        val rows = MktActivityTable.selectAll().where { condition }
            .orderBy(MktActivityTable.createdAt to SortOrder.DESC, MktActivityTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .toList()
        if (rows.isEmpty()) return@dbQuery PageResult.of(emptyList<ActivityAdminDto>(), total, query)
        val activityIds = rows.map { it[MktActivityTable.id] }
        val items = MktActivityItemTable.selectAll()
            .where {
                (MktActivityItemTable.activityId inList activityIds) and
                    MktActivityItemTable.notDeleted()
            }
            .toList()
        val itemsByActivity = items.groupBy { it[MktActivityItemTable.activityId] }
        val list = rows.map { row ->
            val activityId = row[MktActivityTable.id]
            toActivityAdminDto(row, itemsByActivity[activityId].orEmpty())
        }
        PageResult.of(list, total, query)
    }

    suspend fun getActivity(id: Long): ActivityAdminDetailDto {
        val data = dbQuery {
            val activity = MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq id) and MktActivityTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
            val items = MktActivityItemTable.selectAll()
                .where {
                    (MktActivityItemTable.activityId eq id) and
                        MktActivityItemTable.notDeleted()
                }
                .orderBy(MktActivityItemTable.sort to SortOrder.ASC, MktActivityItemTable.id to SortOrder.ASC)
                .toList()
            activity to items
        }
        val activity = data.first
        val items = data.second
        val skuIds = items.map { it[MktActivityItemTable.skuId] }.distinct()
        val snapshots = if (skuIds.isEmpty()) emptyMap() else productQuery.getSkuSnapshots(skuIds)
        return toActivityAdminDetailDto(activity, items, snapshots)
    }

    suspend fun createActivity(req: ActivitySaveRequest): ActivityAdminDetailDto {
        val validated = validateActivity(req)
        val activityNo = bizNoGenerator.next("ACT")
        val id = dbTx {
            checkActivityConflict(validated.items.map { it.skuId }, validated.startAt, validated.endAt, null)
            val newId = MktActivityTable.insertAudited {
                it[MktActivityTable.activityNo] = activityNo.take(32)
                it[MktActivityTable.name] = validated.name
                it[MktActivityTable.type] = validated.type.toShort()
                it[MktActivityTable.startAt] = validated.startAt
                it[MktActivityTable.endAt] = validated.endAt
                it[MktActivityTable.status] = validated.status.toShort()
                it[MktActivityTable.description] = validated.description
                it[MktActivityTable.ruleJson] = validated.ruleJson
                it[MktActivityTable.limitPerUser] = validated.limitPerUser
                it[MktActivityTable.scopeType] = validated.scopeType.toShort()
                it[MktActivityTable.coverUrl] = validated.coverUrl
                it[MktActivityTable.sort] = validated.sort
            } get MktActivityTable.id
            validated.items.forEach { item ->
                MktActivityItemTable.insertAudited {
                    it[MktActivityItemTable.activityId] = newId
                    it[MktActivityItemTable.productId] = item.productId
                    it[MktActivityItemTable.skuId] = item.skuId
                    it[MktActivityItemTable.activityPrice] = item.activityPrice
                    it[MktActivityItemTable.activityStock] = item.activityStock
                    it[MktActivityItemTable.lockedCount] = 0
                    it[MktActivityItemTable.soldCount] = 0
                    it[MktActivityItemTable.limitPerUser] = item.limitPerUser
                    it[MktActivityItemTable.sort] = item.sort
                }
            }
            newId
        }
        return getActivity(id)
    }

    suspend fun updateActivity(id: Long, req: ActivitySaveRequest): ActivityAdminDetailDto {
        val currentStatus = dbQuery {
            val row = MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq id) and MktActivityTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
            row[MktActivityTable.status].toInt()
        }
        if (currentStatus != 0 && currentStatus != 1) {
            bizError(ErrorCodes.CONFLICT, "当前状态下不可修改活动")
        }
        val validated = validateActivity(req)
        dbTx {
            val row = MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq id) and MktActivityTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
            val statusNow = row[MktActivityTable.status].toInt()
            if (statusNow != 0 && statusNow != 1) {
                bizError(ErrorCodes.CONFLICT, "当前状态下不可修改活动")
            }
            checkActivityConflict(validated.items.map { it.skuId }, validated.startAt, validated.endAt, id)
            MktActivityTable.updateAudited({
                (MktActivityTable.id eq id) and MktActivityTable.notDeleted()
            }) {
                it[MktActivityTable.name] = validated.name
                it[MktActivityTable.type] = validated.type.toShort()
                it[MktActivityTable.startAt] = validated.startAt
                it[MktActivityTable.endAt] = validated.endAt
                it[MktActivityTable.status] = validated.status.toShort()
                it[MktActivityTable.description] = validated.description
                it[MktActivityTable.ruleJson] = validated.ruleJson
                it[MktActivityTable.limitPerUser] = validated.limitPerUser
                it[MktActivityTable.scopeType] = validated.scopeType.toShort()
                it[MktActivityTable.coverUrl] = validated.coverUrl
                it[MktActivityTable.sort] = validated.sort
            }
            syncActivityItems(id, validated.items)
        }
        return getActivity(id)
    }

    suspend fun updateActivityStatus(id: Long, status: Int): ActivityAdminDetailDto {
        if (status !in listOf(1, 2, 3)) paramError("活动状态取值不合法", "status")
        dbTx {
            val row = MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq id) and MktActivityTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
            val activityType = row[MktActivityTable.type].toInt()
            if (status == 1 && (activityType == 0 || activityType == 3 || activityType == 4)) {
                val itemCount = MktActivityItemTable.selectAll()
                    .where {
                        (MktActivityItemTable.activityId eq id) and
                            MktActivityItemTable.notDeleted()
                    }
                    .count()
                if (itemCount == 0L) paramError("单品活动至少需要一个活动商品", "items")
            }
            MktActivityTable.updateAudited({
                (MktActivityTable.id eq id) and MktActivityTable.notDeleted()
            }) {
                it[MktActivityTable.status] = status.toShort()
            }
        }
        return getActivity(id)
    }

    suspend fun deleteActivity(id: Long) {
        dbTx {
            val row = MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq id) and MktActivityTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
            if (row[MktActivityTable.status].toInt() == 1) {
                bizError(ErrorCodes.CONFLICT, "启用中的活动不可删除")
            }
            val activeOrders = MktActivityOrderTable.selectAll()
                .where {
                    (MktActivityOrderTable.status inList listOf(0.toShort(), 1.toShort())) and
                        MktActivityOrderTable.notDeleted()
                }
                .toList()
            val hasActiveOrder = activeOrders.any { order ->
                order[MktActivityOrderTable.activityId] == id ||
                    decodeReserveEntries(order[MktActivityOrderTable.itemsJson]).any { it.activityId == id }
            }
            if (hasActiveOrder) {
                bizError(ErrorCodes.CONFLICT, "活动存在未完成的订单预占，无法删除")
            }
            MktActivityItemTable.updateAudited({
                (MktActivityItemTable.activityId eq id) and MktActivityItemTable.notDeleted()
            }) {
                it[MktActivityItemTable.isDeleted] = 1.toShort()
            }
            MktActivityTable.softDeleteById(id)
        }
    }

    // ==================== 内部校验与映射 ====================

    private fun validateCoupon(req: CouponSaveRequest): ValidatedCoupon {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        if (req.type !in listOf(0, 1, 2)) paramError("优惠券类型不合法", "type")
        val amount = Money.of(req.amount)
        val discountRate = CouponPolicy.parseRate(req.discountRate)
        val maxDiscountAmount = Money.of(req.maxDiscountAmount)
        val minAmount = Money.of(req.minAmount)
        if (amount.signum() < 0) paramError("面额不能小于0", "amount")
        if (maxDiscountAmount.signum() < 0) paramError("最高优惠不能小于0", "maxDiscountAmount")
        if (minAmount.signum() < 0) paramError("使用门槛不能小于0", "minAmount")
        if (req.type == 0 || req.type == 2) {
            if (amount.signum() <= 0) paramError("面额必须大于0", "amount")
        } else {
            if (discountRate.compareTo(BigDecimal.ZERO) <= 0 || discountRate.compareTo(BigDecimal.ONE) >= 0) {
                paramError("折扣率必须在 0 与 1 之间", "discountRate")
            }
        }
        if (req.scopeType !in listOf(0, 1, 2)) paramError("适用范围不合法", "scopeType")
        val distinctScopeIds = req.scopeIds.distinct()
        val effectiveScopeIds: List<Long> = if (req.scopeType == 0) {
            emptyList()
        } else {
            if (distinctScopeIds.isEmpty()) paramError("请选择适用范围", "scopeIds")
            if (distinctScopeIds.any { it <= 0 }) paramError("适用范围ID不合法", "scopeIds")
            distinctScopeIds
        }
        if (req.validType !in listOf(0, 1)) paramError("有效期类型不合法", "validType")
        if (req.validDays < 0) paramError("有效天数不能小于0", "validDays")
        val receiveStartAt = CouponPolicy.parseOptionalTime(req.receiveStartAt, "receiveStartAt")
        val receiveEndAt = CouponPolicy.parseOptionalTime(req.receiveEndAt, "receiveEndAt")
        if (receiveStartAt != null && receiveEndAt != null && !receiveStartAt.isBefore(receiveEndAt)) {
            paramError("领取结束时间必须晚于开始时间", "receiveEndAt")
        }
        var startAt: LocalDateTime? = null
        var endAt: LocalDateTime? = null
        if (req.validType == 0) {
            val parsedStart = CouponPolicy.requireTime(req.startAt, "startAt", "有效期开始时间")
            val parsedEnd = CouponPolicy.requireTime(req.endAt, "endAt", "有效期结束时间")
            if (!parsedStart.isBefore(parsedEnd)) {
                paramError("有效期结束时间必须晚于开始时间", "endAt")
            }
            startAt = parsedStart
            endAt = parsedEnd
        } else {
            if (req.validDays <= 0) paramError("领取后有效天数必须大于0", "validDays")
        }
        if (req.totalCount < 0) paramError("发行总量不能小于0", "totalCount")
        if (req.perUserLimit < 1) paramError("每人限领数量必须大于0", "perUserLimit")
        if (req.status !in listOf(0, 1)) paramError("状态取值不合法", "status")
        return ValidatedCoupon(
            name = name,
            type = req.type,
            amount = amount,
            discountRate = discountRate,
            maxDiscountAmount = maxDiscountAmount,
            minAmount = minAmount,
            scopeType = req.scopeType,
            scopeIds = effectiveScopeIds,
            validType = req.validType,
            startAt = startAt,
            endAt = endAt,
            validDays = req.validDays,
            receiveStartAt = receiveStartAt,
            receiveEndAt = receiveEndAt,
            totalCount = req.totalCount,
            perUserLimit = req.perUserLimit,
            isPublic = req.isPublic,
            status = req.status,
            description = req.description.trim().take(255),
        )
    }

    private fun replaceScopes(couponId: Long, scopeType: Int, scopeIds: List<Long>) {
        MktCouponScopeTable.deleteWhere { MktCouponScopeTable.couponId eq couponId }
        if (scopeType == 1 || scopeType == 2) {
            scopeIds.forEach { refId ->
                MktCouponScopeTable.insertAudited {
                    it[MktCouponScopeTable.couponId] = couponId
                    it[MktCouponScopeTable.refType] = scopeType.toShort()
                    it[MktCouponScopeTable.refId] = refId
                }
            }
        }
    }

    private fun validateRuleJson(type: Int, raw: String): String? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            if (type == 1 || type == 2) paramError("规则配置不能为空", "ruleJson")
            return null
        }
        val element = try {
            Json.parseToJsonElement(trimmed)
        } catch (e: Exception) {
            paramError("规则配置不是合法 JSON", "ruleJson")
        }
        if (type == 1) {
            val array = element as? JsonArray ?: paramError("满减规则必须为 JSON 数组", "ruleJson")
            if (array.isEmpty()) paramError("满减规则不能为空", "ruleJson")
            array.forEach { item ->
                val obj = item as? JsonObject ?: paramError("满减规则项格式不正确", "ruleJson")
                val threshold = parseRuleDecimal(obj["threshold"])
                val discount = parseRuleDecimal(obj["discount"])
                if (threshold == null || threshold.signum() <= 0) {
                    paramError("满减规则门槛必须大于0", "ruleJson")
                }
                if (discount == null || discount.signum() <= 0) {
                    paramError("满减规则优惠必须大于0", "ruleJson")
                }
            }
        } else if (type == 2) {
            if (element !is JsonArray && element !is JsonObject) {
                paramError("满赠规则必须为 JSON 数组或对象", "ruleJson")
            }
        }
        return trimmed
    }

    private fun parseRuleDecimal(element: JsonElement?): BigDecimal? {
        if (element == null || element === JsonNull) return null
        val primitive = element as? JsonPrimitive ?: return null
        return primitive.content.trim().toBigDecimalOrNull()
    }

    private fun validateActivity(req: ActivitySaveRequest): ValidatedActivity {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        if (req.type !in 0..4) paramError("活动类型不合法", "type")
        val startAt = CouponPolicy.requireTime(req.startAt, "startAt", "活动开始时间")
        val endAt = CouponPolicy.requireTime(req.endAt, "endAt", "活动结束时间")
        if (!startAt.isBefore(endAt)) paramError("活动结束时间必须晚于开始时间", "endAt")
        if (req.limitPerUser < 0) paramError("每人限购不能小于0", "limitPerUser")
        if (req.scopeType !in listOf(0, 1, 2)) paramError("适用范围不合法", "scopeType")
        if (req.sort < 0) paramError("排序值不能小于0", "sort")
        if (req.status !in listOf(0, 1)) paramError("状态取值不合法", "status")
        val ruleJson = validateRuleJson(req.type, req.ruleJson)
        val items = if (req.type == 0 || req.type == 3 || req.type == 4) {
            validateActivityItems(req.items)
        } else {
            emptyList()
        }
        return ValidatedActivity(
            name = name,
            type = req.type,
            startAt = startAt,
            endAt = endAt,
            description = req.description.trim().take(255),
            ruleJson = ruleJson,
            limitPerUser = req.limitPerUser,
            scopeType = req.scopeType,
            coverUrl = req.coverUrl.trim().take(512),
            sort = req.sort,
            status = req.status,
            items = items,
        )
    }

    private fun validateActivityItems(inputs: List<ActivityItemSaveInput>): List<ValidatedActivityItem> {
        if (inputs.isEmpty()) paramError("单品活动至少需要一个活动商品", "items")
        val seen = LinkedHashSet<Long>()
        val parsed = inputs.map { input ->
            if (input.skuId <= 0) paramError("SKU ID 不合法", "skuId")
            if (!seen.add(input.skuId)) paramError("活动商品SKU重复", "items")
            val price = Money.of(input.activityPrice)
            if (price.signum() <= 0) paramError("活动价必须大于0", "activityPrice")
            if (input.activityStock < 0) paramError("活动库存不能小于0", "activityStock")
            if (input.limitPerUser < 0) paramError("每人限购不能小于0", "limitPerUser")
            if (input.sort < 0) paramError("排序值不能小于0", "sort")
            if (input.productId < 0) paramError("商品ID不合法", "productId")
            ParsedItemInput(
                productId = input.productId,
                skuId = input.skuId,
                activityPrice = price,
                activityStock = input.activityStock,
                limitPerUser = input.limitPerUser,
                sort = input.sort,
            )
        }
        val snapshots = productQuery.getSkuSnapshots(seen)
        return parsed.map { item ->
            val snapshot = snapshots[item.skuId]
                ?: bizError(ErrorCodes.SKU_NOT_FOUND, "SKU不存在: ${item.skuId}")
            if (!snapshot.onSale) {
                bizError(ErrorCodes.PRODUCT_OFF_SHELF, "商品已下架或SKU已禁用: ${snapshot.productName}")
            }
            if (item.productId > 0 && item.productId != snapshot.productId) {
                paramError("商品ID与SKU不匹配", "items")
            }
            if (item.activityPrice.compareTo(snapshot.price) >= 0) {
                paramError("活动价必须低于商品原价", "activityPrice")
            }
            ValidatedActivityItem(
                productId = snapshot.productId,
                skuId = item.skuId,
                activityPrice = item.activityPrice,
                activityStock = item.activityStock,
                limitPerUser = item.limitPerUser,
                sort = item.sort,
            )
        }
    }

    private fun checkActivityConflict(
        skuIds: Collection<Long>,
        startAt: LocalDateTime,
        endAt: LocalDateTime,
        excludeId: Long?,
    ) {
        if (skuIds.isEmpty()) return
        var condition: Op<Boolean> = MktActivityTable.notDeleted() and
            (MktActivityTable.type inList listOf(0.toShort(), 3.toShort(), 4.toShort())) and
            (MktActivityTable.status inList listOf(0.toShort(), 1.toShort())) and
            (MktActivityTable.startAt less endAt) and
            (MktActivityTable.endAt greater startAt)
        if (excludeId != null) {
            condition = condition and (MktActivityTable.id neq excludeId)
        }
        val conflictingActivities = MktActivityTable.selectAll().where { condition }.toList()
        if (conflictingActivities.isEmpty()) return
        val names = conflictingActivities.associate { it[MktActivityTable.id] to it[MktActivityTable.name] }
        val conflictingItems = MktActivityItemTable.selectAll()
            .where {
                (MktActivityItemTable.activityId inList names.keys) and
                    (MktActivityItemTable.skuId inList skuIds) and
                    MktActivityItemTable.notDeleted()
            }
            .orderBy(MktActivityItemTable.activityId to SortOrder.ASC, MktActivityItemTable.id to SortOrder.ASC)
            .toList()
        val first = conflictingItems.firstOrNull() ?: return
        val conflictName = names[first[MktActivityItemTable.activityId]] ?: "未知活动"
        bizError(ErrorCodes.ACTIVITY_CONFLICT, "SKU 已参与活动「$conflictName」")
    }

    private fun syncActivityItems(activityId: Long, items: List<ValidatedActivityItem>) {
        val existingRows = MktActivityItemTable.selectAll()
            .where { MktActivityItemTable.activityId eq activityId }
            .toList()
        val existingBySku = existingRows.associateBy { it[MktActivityItemTable.skuId] }
        val requestedSkuIds = items.map { it.skuId }.toSet()
        for (item in items) {
            val row = existingBySku[item.skuId]
            if (row != null) {
                if (row[MktActivityItemTable.isDeleted] == 0.toShort()) {
                    val sold = row[MktActivityItemTable.soldCount]
                    val locked = row[MktActivityItemTable.lockedCount]
                    if (item.activityStock > 0 && item.activityStock < sold + locked) {
                        paramError("活动库存不能低于已售与锁定数量之和", "activityStock")
                    }
                }
                MktActivityItemTable.updateAudited({
                    MktActivityItemTable.id eq row[MktActivityItemTable.id]
                }) {
                    it[MktActivityItemTable.productId] = item.productId
                    it[MktActivityItemTable.activityPrice] = item.activityPrice
                    it[MktActivityItemTable.activityStock] = item.activityStock
                    it[MktActivityItemTable.limitPerUser] = item.limitPerUser
                    it[MktActivityItemTable.sort] = item.sort
                    it[MktActivityItemTable.isDeleted] = 0.toShort()
                }
            } else {
                MktActivityItemTable.insertAudited {
                    it[MktActivityItemTable.activityId] = activityId
                    it[MktActivityItemTable.productId] = item.productId
                    it[MktActivityItemTable.skuId] = item.skuId
                    it[MktActivityItemTable.activityPrice] = item.activityPrice
                    it[MktActivityItemTable.activityStock] = item.activityStock
                    it[MktActivityItemTable.lockedCount] = 0
                    it[MktActivityItemTable.soldCount] = 0
                    it[MktActivityItemTable.limitPerUser] = item.limitPerUser
                    it[MktActivityItemTable.sort] = item.sort
                }
            }
        }
        val removed = existingRows.filter { row ->
            row[MktActivityItemTable.isDeleted] == 0.toShort() &&
                row[MktActivityItemTable.skuId] !in requestedSkuIds
        }
        for (row in removed) {
            val sold = row[MktActivityItemTable.soldCount]
            val locked = row[MktActivityItemTable.lockedCount]
            if (sold + locked > 0) {
                bizError(ErrorCodes.CONFLICT, "活动商品已有销售或锁定记录，无法移除")
            }
            MktActivityItemTable.updateAudited({
                MktActivityItemTable.id eq row[MktActivityItemTable.id]
            }) {
                it[MktActivityItemTable.isDeleted] = 1.toShort()
            }
        }
    }

    private fun toActivityAdminDto(row: ResultRow, items: List<ResultRow>): ActivityAdminDto {
        return ActivityAdminDto(
            id = row[MktActivityTable.id],
            activityNo = row[MktActivityTable.activityNo],
            name = row[MktActivityTable.name],
            type = row[MktActivityTable.type].toInt(),
            status = row[MktActivityTable.status].toInt(),
            startAt = TimeUtils.formatIsoRequired(row[MktActivityTable.startAt]),
            endAt = TimeUtils.formatIsoRequired(row[MktActivityTable.endAt]),
            description = row[MktActivityTable.description],
            ruleJson = row[MktActivityTable.ruleJson] ?: "",
            limitPerUser = row[MktActivityTable.limitPerUser],
            scopeType = row[MktActivityTable.scopeType].toInt(),
            coverUrl = row[MktActivityTable.coverUrl],
            sort = row[MktActivityTable.sort],
            itemCount = items.size,
            totalStock = items.sumOf { it[MktActivityItemTable.activityStock] },
            soldCount = items.sumOf { it[MktActivityItemTable.soldCount] },
            createdAt = TimeUtils.formatIsoRequired(row[MktActivityTable.createdAt]),
        )
    }

    private fun toActivityAdminDetailDto(
        row: ResultRow,
        items: List<ResultRow>,
        snapshots: Map<Long, SkuSnapshot>,
    ): ActivityAdminDetailDto {
        val itemDtos = items.map { item ->
            val skuId = item[MktActivityItemTable.skuId]
            val snapshot = snapshots[skuId]
            ActivityItemAdminDto(
                id = item[MktActivityItemTable.id],
                productId = item[MktActivityItemTable.productId],
                productName = snapshot?.productName ?: "",
                skuId = skuId,
                skuName = snapshot?.skuName ?: "",
                skuCode = snapshot?.skuCode ?: "",
                originalPrice = Money.format(snapshot?.price ?: Money.ZERO),
                activityPrice = Money.format(item[MktActivityItemTable.activityPrice]),
                activityStock = item[MktActivityItemTable.activityStock],
                lockedCount = item[MktActivityItemTable.lockedCount],
                soldCount = item[MktActivityItemTable.soldCount],
                limitPerUser = item[MktActivityItemTable.limitPerUser],
                sort = item[MktActivityItemTable.sort],
            )
        }
        return ActivityAdminDetailDto(
            id = row[MktActivityTable.id],
            activityNo = row[MktActivityTable.activityNo],
            name = row[MktActivityTable.name],
            type = row[MktActivityTable.type].toInt(),
            status = row[MktActivityTable.status].toInt(),
            startAt = TimeUtils.formatIsoRequired(row[MktActivityTable.startAt]),
            endAt = TimeUtils.formatIsoRequired(row[MktActivityTable.endAt]),
            description = row[MktActivityTable.description],
            ruleJson = row[MktActivityTable.ruleJson] ?: "",
            limitPerUser = row[MktActivityTable.limitPerUser],
            scopeType = row[MktActivityTable.scopeType].toInt(),
            coverUrl = row[MktActivityTable.coverUrl],
            sort = row[MktActivityTable.sort],
            itemCount = items.size,
            totalStock = items.sumOf { it[MktActivityItemTable.activityStock] },
            soldCount = items.sumOf { it[MktActivityItemTable.soldCount] },
            createdAt = TimeUtils.formatIsoRequired(row[MktActivityTable.createdAt]),
            items = itemDtos,
        )
    }
}
