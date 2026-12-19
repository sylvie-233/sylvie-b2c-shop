package com.sylvie.shop.marketing.application

import com.sylvie.shop.marketing.infrastructure.MktActivityItemTable
import com.sylvie.shop.marketing.infrastructure.MktActivityTable
import com.sylvie.shop.marketing.infrastructure.MktCouponRecordTable
import com.sylvie.shop.marketing.infrastructure.MktCouponTable
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.SkuSnapshot
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

class MarketingPortalService(
    private val productQuery: ProductQuery,
    private val bizNoGenerator: BizNoGenerator,
    private val cache: CacheClient,
    private val memberQuery: MemberQuery? = null,
) {

    // ==================== 优惠券 ====================

    suspend fun availableCoupons(userId: Long?): List<CouponAvailableDto> {
        val now = TimeUtils.now()
        val effectiveUserId = userId ?: 0L
        return dbQuery {
            val rows = MktCouponTable.selectAll()
                .where {
                    (MktCouponTable.status eq 1.toShort()) and
                        (MktCouponTable.isPublic eq 1.toShort()) and
                        (MktCouponTable.receiveStartAt.isNull() or (MktCouponTable.receiveStartAt lessEq now)) and
                        (MktCouponTable.receiveEndAt.isNull() or (MktCouponTable.receiveEndAt greaterEq now)) and
                        ((MktCouponTable.totalCount eq 0) or (MktCouponTable.receivedCount less MktCouponTable.totalCount)) and
                        MktCouponTable.notDeleted()
                }
                .orderBy(MktCouponTable.amount to SortOrder.DESC, MktCouponTable.id to SortOrder.ASC)
                .toList()
            if (rows.isEmpty()) return@dbQuery emptyList<CouponAvailableDto>()
            val couponIds = rows.map { it[MktCouponTable.id] }
            val claimedMap: Map<Long, Int> = if (effectiveUserId > 0) {
                MktCouponRecordTable.selectAll()
                    .where {
                        (MktCouponRecordTable.userId eq effectiveUserId) and
                            (MktCouponRecordTable.couponId inList couponIds) and
                            MktCouponRecordTable.notDeleted()
                    }
                    .groupingBy { it[MktCouponRecordTable.couponId] }
                    .eachCount()
            } else {
                emptyMap()
            }
            rows.map { row ->
                val couponId = row[MktCouponTable.id]
                val claimed = claimedMap[couponId] ?: 0
                val perUserLimit = row[MktCouponTable.perUserLimit]
                val scopeType = row[MktCouponTable.scopeType].toInt()
                CouponAvailableDto(
                    id = couponId,
                    couponNo = row[MktCouponTable.couponNo],
                    name = row[MktCouponTable.name],
                    type = row[MktCouponTable.type].toInt(),
                    amount = Money.format(row[MktCouponTable.amount]),
                    discountRate = CouponPolicy.formatRate(row[MktCouponTable.discountRate]),
                    maxDiscountAmount = Money.format(row[MktCouponTable.maxDiscountAmount]),
                    minAmount = Money.format(row[MktCouponTable.minAmount]),
                    scopeType = scopeType,
                    scopeText = CouponPolicy.scopeText(scopeType),
                    validType = row[MktCouponTable.validType].toInt(),
                    startAt = TimeUtils.formatIso(row[MktCouponTable.startAt]),
                    endAt = TimeUtils.formatIso(row[MktCouponTable.endAt]),
                    validDays = row[MktCouponTable.validDays],
                    receiveStartAt = TimeUtils.formatIso(row[MktCouponTable.receiveStartAt]),
                    receiveEndAt = TimeUtils.formatIso(row[MktCouponTable.receiveEndAt]),
                    totalCount = row[MktCouponTable.totalCount],
                    receivedCount = row[MktCouponTable.receivedCount],
                    perUserLimit = perUserLimit,
                    description = row[MktCouponTable.description],
                    claimedCount = claimed,
                    canClaim = if (effectiveUserId > 0) claimed < perUserLimit else true,
                )
            }
        }
    }

    suspend fun claim(userId: Long, couponId: Long): CouponRecordDto {
        val member = memberQuery?.getMember(userId)
        if (member != null && member.isBlacklisted) {
            bizError(ErrorCodes.BLACKLISTED, "账号已被禁用，暂无法领取优惠券")
        }
        return dbTx {
            val now = TimeUtils.now()
            val coupon = MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_NOT_FOUND, "优惠券不存在")
            val status = coupon[MktCouponTable.status].toInt()
            if (status == 2) bizError(ErrorCodes.COUPON_DISABLED, "优惠券已作废")
            if (status != 1) bizError(ErrorCodes.COUPON_DISABLED, "优惠券已停用")
            if (coupon[MktCouponTable.isPublic] != 1.toShort()) {
                bizError(ErrorCodes.COUPON_DISABLED, "该优惠券不支持公开领取")
            }
            val receiveStart = coupon[MktCouponTable.receiveStartAt]
            val receiveEnd = coupon[MktCouponTable.receiveEndAt]
            if (receiveStart != null && now < receiveStart) bizError(ErrorCodes.COUPON_EXPIRED, "优惠券领取尚未开始")
            if (receiveEnd != null && now > receiveEnd) bizError(ErrorCodes.COUPON_EXPIRED, "优惠券领取已结束")
            val validType = coupon[MktCouponTable.validType].toInt()
            if (validType == 0) {
                val fixedEnd = coupon[MktCouponTable.endAt]
                if (fixedEnd != null && fixedEnd <= now) bizError(ErrorCodes.COUPON_EXPIRED, "优惠券已过期")
            }
            val perUserLimit = coupon[MktCouponTable.perUserLimit]
            val claimed = MktCouponRecordTable.selectAll()
                .where {
                    (MktCouponRecordTable.couponId eq couponId) and
                        (MktCouponRecordTable.userId eq userId) and
                        MktCouponRecordTable.notDeleted()
                }
                .count()
            if (claimed >= perUserLimit.toLong()) {
                bizError(ErrorCodes.COUPON_ALREADY_RECEIVED, "已达领取上限")
            }
            val totalCount = coupon[MktCouponTable.totalCount]
            if (totalCount > 0 && coupon[MktCouponTable.receivedCount] >= totalCount) {
                bizError(ErrorCodes.COUPON_SOLD_OUT, "优惠券已领完")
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
                val latest = MktCouponTable.selectAll()
                    .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
                    .limit(1)
                    .firstOrNull()
                if (latest == null || latest[MktCouponTable.status].toInt() != 1) {
                    bizError(ErrorCodes.COUPON_DISABLED, "优惠券已停用或作废")
                }
                bizError(ErrorCodes.COUPON_SOLD_OUT, "优惠券已领完")
            }
            val (validStart, validEnd) = CouponPolicy.validWindow(
                validType = validType,
                startAt = coupon[MktCouponTable.startAt],
                endAt = coupon[MktCouponTable.endAt],
                validDays = coupon[MktCouponTable.validDays],
                now = now,
            )
            val recordNo = bizNoGenerator.next("CR")
            val recordId = MktCouponRecordTable.insertAudited {
                it[MktCouponRecordTable.recordNo] = recordNo.take(32)
                it[MktCouponRecordTable.couponId] = couponId
                it[MktCouponRecordTable.userId] = userId
                it[MktCouponRecordTable.status] = 0.toShort()
                it[MktCouponRecordTable.receiveSource] = 0.toShort()
                it[MktCouponRecordTable.validStartAt] = validStart
                it[MktCouponRecordTable.validEndAt] = validEnd
                it[MktCouponRecordTable.usedAt] = null
                it[MktCouponRecordTable.orderNo] = ""
                it[MktCouponRecordTable.issuedBy] = 0L
            } get MktCouponRecordTable.id
            val recordRow = MktCouponRecordTable.selectAll()
                .where { MktCouponRecordTable.id eq recordId }
                .limit(1)
                .first()
            val scopeIds = loadScopeIds(listOf(couponId))[couponId].orEmpty()
            toCouponRecordDto(recordRow, coupon, scopeIds)
        }
    }

    suspend fun myCoupons(userId: Long, status: Int?): List<CouponRecordDto> {
        val now = TimeUtils.now()
        return dbTx {
            MktCouponRecordTable.updateAudited({
                (MktCouponRecordTable.userId eq userId) and
                    (MktCouponRecordTable.status eq 0.toShort()) and
                    (MktCouponRecordTable.validEndAt less now) and
                    MktCouponRecordTable.notDeleted()
            }) {
                it[MktCouponRecordTable.status] = 2.toShort()
            }
            var condition: Op<Boolean> = (MktCouponRecordTable.userId eq userId) and MktCouponRecordTable.notDeleted()
            if (status != null) {
                condition = condition and (MktCouponRecordTable.status eq status.toShort())
            }
            val records = MktCouponRecordTable.selectAll()
                .where { condition }
                .orderBy(MktCouponRecordTable.createdAt to SortOrder.DESC, MktCouponRecordTable.id to SortOrder.DESC)
                .toList()
            if (records.isEmpty()) return@dbTx emptyList<CouponRecordDto>()
            val couponIds = records.map { it[MktCouponRecordTable.couponId] }.distinct()
            val coupons = MktCouponTable.selectAll()
                .where { MktCouponTable.id inList couponIds }
                .associateBy { it[MktCouponTable.id] }
            val scopes = loadScopeIds(couponIds)
            records.map { row ->
                val couponId = row[MktCouponRecordTable.couponId]
                toCouponRecordDto(row, coupons[couponId], scopes[couponId].orEmpty())
            }
        }
    }

    // ==================== 活动 ====================

    suspend fun publicActivities(type: Int?, limit: Int?): List<ActivityDto> {
        if (type != null && type !in 0..4) paramError("活动类型不合法", "type")
        val safeLimit = (limit ?: 20).let { if (it <= 0) 20 else it.coerceAtMost(100) }
        val now = TimeUtils.now()
        val data = dbQuery {
            var condition: Op<Boolean> = (MktActivityTable.status eq 1.toShort()) and
                (MktActivityTable.startAt lessEq now) and
                (MktActivityTable.endAt greaterEq now) and
                MktActivityTable.notDeleted()
            if (type != null) {
                condition = condition and (MktActivityTable.type eq type.toShort())
            }
            val activityRows = MktActivityTable.selectAll()
                .where { condition }
                .orderBy(
                    MktActivityTable.endAt to SortOrder.ASC,
                    MktActivityTable.sort to SortOrder.ASC,
                    MktActivityTable.id to SortOrder.ASC,
                )
                .limit(safeLimit)
                .toList()
            if (activityRows.isEmpty()) return@dbQuery emptyList<ResultRow>() to emptyList<ResultRow>()
            val activityIds = activityRows.map { it[MktActivityTable.id] }
            val itemRows = MktActivityItemTable.selectAll()
                .where {
                    (MktActivityItemTable.activityId inList activityIds) and
                        MktActivityItemTable.notDeleted()
                }
                .orderBy(MktActivityItemTable.sort to SortOrder.ASC, MktActivityItemTable.id to SortOrder.ASC)
                .toList()
            activityRows to itemRows
        }
        val activities = data.first
        val items = data.second
        if (activities.isEmpty()) return emptyList()
        val skuIds = items.map { it[MktActivityItemTable.skuId] }.distinct()
        val snapshots = if (skuIds.isEmpty()) emptyMap() else productQuery.getSkuSnapshots(skuIds)
        val itemsByActivity = items.groupBy { it[MktActivityItemTable.activityId] }
        return activities.map { row ->
            buildPublicActivityDto(row, itemsByActivity[row[MktActivityTable.id]].orEmpty(), snapshots)
        }
    }

    suspend fun publicActivityDetail(activityId: Long): ActivityDto {
        val data = dbQuery {
            val activity = MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq activityId) and MktActivityTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
            val itemRows = MktActivityItemTable.selectAll()
                .where {
                    (MktActivityItemTable.activityId eq activityId) and
                        MktActivityItemTable.notDeleted()
                }
                .orderBy(MktActivityItemTable.sort to SortOrder.ASC, MktActivityItemTable.id to SortOrder.ASC)
                .toList()
            activity to itemRows
        }
        val activity = data.first
        val items = data.second
        val skuIds = items.map { it[MktActivityItemTable.skuId] }.distinct()
        val snapshots = if (skuIds.isEmpty()) emptyMap() else productQuery.getSkuSnapshots(skuIds)
        return buildPublicActivityDto(activity, items, snapshots)
    }

    suspend fun trackActivity(activityId: Long, action: String): TrackResultDto {
        val normalized = action.trim().lowercase()
        if (normalized != "exposure" && normalized != "click") {
            paramError("统计动作不合法", "action")
        }
        val exists = dbQuery {
            MktActivityTable.selectAll()
                .where { (MktActivityTable.id eq activityId) and MktActivityTable.notDeleted() }
                .count() > 0
        }
        if (!exists) bizError(ErrorCodes.ACTIVITY_NOT_FOUND, "活动不存在")
        val now = TimeUtils.now()
        cache.incr(MarketingStatKeys.key(activityId, now, normalized), MarketingStatKeys.TTL_SECONDS)
        return TrackResultDto(true)
    }

    private fun buildPublicActivityDto(
        activity: ResultRow,
        items: List<ResultRow>,
        snapshots: Map<Long, SkuSnapshot>,
    ): ActivityDto {
        val activityId = activity[MktActivityTable.id]
        val activityLimit = activity[MktActivityTable.limitPerUser]
        val itemDtos = items.map { item ->
            val skuId = item[MktActivityItemTable.skuId]
            val snapshot = snapshots[skuId]
            val stock = item[MktActivityItemTable.activityStock]
            val sold = item[MktActivityItemTable.soldCount]
            val locked = item[MktActivityItemTable.lockedCount]
            val stockAvailable = if (stock == 0) 999999 else (stock - sold - locked).coerceAtLeast(0)
            val itemLimit = item[MktActivityItemTable.limitPerUser]
            ActivityItemDto(
                id = item[MktActivityItemTable.id],
                activityId = activityId,
                productId = item[MktActivityItemTable.productId],
                skuId = skuId,
                productName = snapshot?.productName ?: "",
                skuName = snapshot?.skuName ?: "",
                imageUrl = snapshot?.imageUrl ?: "",
                originalPrice = Money.format(snapshot?.price ?: Money.ZERO),
                activityPrice = Money.format(item[MktActivityItemTable.activityPrice]),
                activityStock = stock,
                soldCount = sold,
                stockAvailable = stockAvailable,
                limitPerUser = if (itemLimit > 0) itemLimit else activityLimit,
                skuStatus = snapshot?.skuStatus ?: 0,
            )
        }
        return ActivityDto(
            id = activityId,
            activityNo = activity[MktActivityTable.activityNo],
            name = activity[MktActivityTable.name],
            type = activity[MktActivityTable.type].toInt(),
            startAt = TimeUtils.formatIsoRequired(activity[MktActivityTable.startAt]),
            endAt = TimeUtils.formatIsoRequired(activity[MktActivityTable.endAt]),
            description = activity[MktActivityTable.description],
            coverUrl = activity[MktActivityTable.coverUrl],
            ruleJson = activity[MktActivityTable.ruleJson] ?: "",
            limitPerUser = activityLimit,
            scopeType = activity[MktActivityTable.scopeType].toInt(),
            items = itemDtos,
        )
    }
}
