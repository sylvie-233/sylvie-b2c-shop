package com.sylvie.shop.marketing.application

import com.sylvie.shop.marketing.api.ActivityBrief
import com.sylvie.shop.marketing.api.ActivityReserveItem
import com.sylvie.shop.marketing.api.ActivityStatSnapshot
import com.sylvie.shop.marketing.api.CheckoutLine
import com.sylvie.shop.marketing.api.CouponAllocation
import com.sylvie.shop.marketing.api.CouponRecordSnapshot
import com.sylvie.shop.marketing.api.MarketingAdminQuery
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.marketing.api.MarketingStatQuery
import com.sylvie.shop.marketing.infrastructure.MktActivityItemTable
import com.sylvie.shop.marketing.infrastructure.MktActivityOrderTable
import com.sylvie.shop.marketing.infrastructure.MktActivityTable
import com.sylvie.shop.marketing.infrastructure.MktCouponRecordTable
import com.sylvie.shop.marketing.infrastructure.MktCouponTable
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.AuditContext
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.spi.ActivityOfferPort
import com.sylvie.shop.product.api.SkuActivityOffer
import kotlinx.serialization.encodeToString
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.minus
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.math.BigDecimal
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit

class MarketingQueryImpl(
    private val cache: CacheClient,
) : MarketingQuery, ActivityOfferPort, MarketingAdminQuery, MarketingStatQuery {

    // ==================== 优惠券 ====================

    override fun getUsableCoupons(
        userId: Long,
        goodsAmount: BigDecimal,
        lines: List<CheckoutLine>,
    ): List<CouponRecordSnapshot> {
        if (userId <= 0) return emptyList()
        val now = TimeUtils.now()
        return dbTxBlocking {
            val records = MktCouponRecordTable.selectAll()
                .where {
                    (MktCouponRecordTable.userId eq userId) and
                        (MktCouponRecordTable.status eq 0.toShort()) and
                        (MktCouponRecordTable.validStartAt lessEq now) and
                        (MktCouponRecordTable.validEndAt greaterEq now) and
                        MktCouponRecordTable.notDeleted()
                }
                .orderBy(MktCouponRecordTable.id to SortOrder.ASC)
                .toList()
            if (records.isEmpty()) return@dbTxBlocking emptyList<CouponRecordSnapshot>()
            val couponIds = records.map { it[MktCouponRecordTable.couponId] }.distinct()
            val coupons = MktCouponTable.selectAll()
                .where {
                    (MktCouponTable.id inList couponIds) and
                        (MktCouponTable.status eq 1.toShort()) and
                        MktCouponTable.notDeleted()
                }
                .associateBy { it[MktCouponTable.id] }
            val scopes = loadScopeIds(couponIds)
            val candidates = mutableListOf<Pair<BigDecimal, CouponRecordSnapshot>>()
            for (record in records) {
                val couponId = record[MktCouponRecordTable.couponId]
                val coupon = coupons[couponId] ?: continue
                val scopeIds = scopes[couponId].orEmpty()
                val calc = CouponPolicy.calculate(toCouponRule(coupon, scopeIds), lines)
                if (calc.applicable) {
                    candidates += calc.discount to toCouponRecordSnapshot(record, coupon, scopeIds)
                }
            }
            candidates
                .sortedWith(
                    compareByDescending<Pair<BigDecimal, CouponRecordSnapshot>> { it.first }
                        .thenBy { it.second.id }
                )
                .map { it.second }
        }
    }

    override fun calculateCoupon(
        userId: Long,
        couponRecordId: Long,
        goodsAmount: BigDecimal,
        lines: List<CheckoutLine>,
    ): CouponAllocation {
        return dbTxBlocking {
            val record = MktCouponRecordTable.selectAll()
                .where { (MktCouponRecordTable.id eq couponRecordId) and MktCouponRecordTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_RECORD_NOT_FOUND, "优惠券记录不存在")
            if (record[MktCouponRecordTable.userId] != userId) {
                bizError(ErrorCodes.COUPON_RECORD_NOT_FOUND, "优惠券记录不存在")
            }
            val recordStatus = record[MktCouponRecordTable.status].toInt()
            when (recordStatus) {
                1 -> bizError(ErrorCodes.COUPON_USED, "优惠券已使用")
                2 -> bizError(ErrorCodes.COUPON_EXPIRED, "优惠券已过期")
                3 -> bizError(ErrorCodes.COUPON_DISABLED, "优惠券已作废")
                0 -> Unit
                else -> bizError(ErrorCodes.COUPON_USED, "优惠券不可用")
            }
            val now = TimeUtils.now()
            if (record[MktCouponRecordTable.validEndAt] < now) {
                bizError(ErrorCodes.COUPON_EXPIRED, "优惠券已过期")
            }
            if (record[MktCouponRecordTable.validStartAt] > now) {
                bizError(ErrorCodes.COUPON_NOT_APPLICABLE, "优惠券尚未到使用时间")
            }
            val couponId = record[MktCouponRecordTable.couponId]
            val coupon = MktCouponTable.selectAll()
                .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.COUPON_DISABLED, "优惠券已失效")
            if (coupon[MktCouponTable.status] != 1.toShort()) {
                bizError(ErrorCodes.COUPON_DISABLED, "优惠券已停用或作废")
            }
            val scopeIds = loadScopeIds(listOf(couponId))[couponId].orEmpty()
            val calc = CouponPolicy.calculate(toCouponRule(coupon, scopeIds), lines)
            if (!calc.applicable) {
                bizError(ErrorCodes.COUPON_NOT_APPLICABLE, calc.reason.ifBlank { "优惠券不满足使用条件" })
            }
            calc.allocation ?: bizError(ErrorCodes.COUPON_NOT_APPLICABLE, "优惠券不满足使用条件")
        }
    }

    override fun useCoupon(couponRecordId: Long, userId: Long, orderNo: String): Boolean = dbTxBlocking {
        val now = TimeUtils.now()
        val record = MktCouponRecordTable.selectAll()
            .where { (MktCouponRecordTable.id eq couponRecordId) and MktCouponRecordTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?: bizError(ErrorCodes.COUPON_RECORD_NOT_FOUND, "优惠券记录不存在")
        if (record[MktCouponRecordTable.userId] != userId) {
            bizError(ErrorCodes.COUPON_RECORD_NOT_FOUND, "优惠券记录不存在")
        }
        val state = record[MktCouponRecordTable.status].toInt()
        if (state != 0) {
            when (state) {
                2 -> bizError(ErrorCodes.COUPON_EXPIRED, "优惠券已过期")
                3 -> bizError(ErrorCodes.COUPON_DISABLED, "优惠券已作废")
                else -> bizError(ErrorCodes.COUPON_USED, "优惠券已使用")
            }
        }
        if (record[MktCouponRecordTable.validEndAt] < now) {
            bizError(ErrorCodes.COUPON_EXPIRED, "优惠券已过期")
        }
        if (record[MktCouponRecordTable.validStartAt] > now) {
            bizError(ErrorCodes.COUPON_NOT_APPLICABLE, "优惠券尚未到使用时间")
        }
        val couponId = record[MktCouponRecordTable.couponId]
        val coupon = MktCouponTable.selectAll()
            .where { (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?: bizError(ErrorCodes.COUPON_DISABLED, "优惠券已失效")
        if (coupon[MktCouponTable.status] != 1.toShort()) {
            bizError(ErrorCodes.COUPON_DISABLED, "优惠券已停用或作废")
        }
        val updated = MktCouponRecordTable.updateAudited({
            (MktCouponRecordTable.id eq couponRecordId) and
                (MktCouponRecordTable.userId eq userId) and
                (MktCouponRecordTable.status eq 0.toShort()) and
                (MktCouponRecordTable.validStartAt lessEq now) and
                (MktCouponRecordTable.validEndAt greaterEq now) and
                MktCouponRecordTable.notDeleted()
        }) {
            it[MktCouponRecordTable.status] = 1.toShort()
            it[MktCouponRecordTable.usedAt] = now
            it[MktCouponRecordTable.orderNo] = orderNo.take(32)
        }
        if (updated == 0) {
            bizError(ErrorCodes.COUPON_USED, "优惠券已被使用或已失效")
        }
        MktCouponTable.updateAudited({
            (MktCouponTable.id eq couponId) and MktCouponTable.notDeleted()
        }) {
            it[MktCouponTable.usedCount] = MktCouponTable.usedCount + 1
        }
        true
    }

    override fun restoreCoupon(couponRecordId: Long, userId: Long, orderNo: String) {
        if (couponRecordId <= 0 || orderNo.isBlank()) return
        dbTxBlocking {
            val record = MktCouponRecordTable.selectAll()
                .where { (MktCouponRecordTable.id eq couponRecordId) and MktCouponRecordTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: return@dbTxBlocking
            if (record[MktCouponRecordTable.userId] != userId) return@dbTxBlocking
            if (record[MktCouponRecordTable.status].toInt() != 1) return@dbTxBlocking
            if (record[MktCouponRecordTable.orderNo] != orderNo) return@dbTxBlocking
            val now = TimeUtils.now()
            val restoreStatus = if (record[MktCouponRecordTable.validEndAt] < now) 2 else 0
            val updated = MktCouponRecordTable.updateAudited({
                (MktCouponRecordTable.id eq couponRecordId) and
                    (MktCouponRecordTable.userId eq userId) and
                    (MktCouponRecordTable.status eq 1.toShort()) and
                    (MktCouponRecordTable.orderNo eq orderNo) and
                    MktCouponRecordTable.notDeleted()
            }) {
                it[MktCouponRecordTable.status] = restoreStatus.toShort()
                it[MktCouponRecordTable.usedAt] = null
                it[MktCouponRecordTable.orderNo] = ""
            }
            if (updated > 0) {
                MktCouponTable.updateAudited({
                    (MktCouponTable.id eq record[MktCouponRecordTable.couponId]) and
                        (MktCouponTable.usedCount greaterEq 1)
                }) {
                    it[MktCouponTable.usedCount] = MktCouponTable.usedCount - 1
                }
            }
        }
    }

    // ==================== 活动报价 ====================

    override fun getOffer(skuId: Long): SkuActivityOffer? = bestOffers(listOf(skuId))[skuId]

    override fun bestOffers(skuIds: Collection<Long>): Map<Long, SkuActivityOffer> {
        val wanted = skuIds.filter { it > 0 }.distinct()
        if (wanted.isEmpty()) return emptyMap()
        val now = TimeUtils.now()
        return dbTxBlocking {
            val activities = MktActivityTable.selectAll()
                .where {
                    (MktActivityTable.status eq 1.toShort()) and
                        (MktActivityTable.type inList listOf(0.toShort(), 3.toShort(), 4.toShort())) and
                        (MktActivityTable.startAt lessEq now) and
                        (MktActivityTable.endAt greaterEq now) and
                        MktActivityTable.notDeleted()
                }
                .orderBy(MktActivityTable.id to SortOrder.ASC)
                .toList()
            if (activities.isEmpty()) return@dbTxBlocking emptyMap<Long, SkuActivityOffer>()
            val activityMap = activities.associateBy { it[MktActivityTable.id] }
            val items = MktActivityItemTable.selectAll()
                .where {
                    (MktActivityItemTable.activityId inList activityMap.keys) and
                        (MktActivityItemTable.skuId inList wanted) and
                        MktActivityItemTable.notDeleted()
                }
                .orderBy(MktActivityItemTable.id to SortOrder.ASC)
                .toList()
            val best = LinkedHashMap<Long, Pair<BigDecimal, SkuActivityOffer>>()
            for (item in items) {
                val activityId = item[MktActivityItemTable.activityId]
                val activity = activityMap[activityId] ?: continue
                val price = item[MktActivityItemTable.activityPrice]
                if (price.signum() <= 0) continue
                val stockTotal = item[MktActivityItemTable.activityStock]
                val sold = item[MktActivityItemTable.soldCount]
                val locked = item[MktActivityItemTable.lockedCount]
                if (stockTotal > 0 && sold + locked >= stockTotal) continue
                val available = if (stockTotal == 0) 999999 else (stockTotal - sold - locked).coerceAtLeast(0)
                val itemLimit = item[MktActivityItemTable.limitPerUser]
                val activityLimit = activity[MktActivityTable.limitPerUser]
                val effectiveLimit = if (itemLimit > 0) itemLimit else activityLimit
                val offer = SkuActivityOffer(
                    activityId = activityId,
                    activityType = activity[MktActivityTable.type].toInt(),
                    activityName = activity[MktActivityTable.name],
                    activityPrice = Money.of(price),
                    stockAvailable = available,
                    limitPerUser = effectiveLimit,
                    endAt = activity[MktActivityTable.endAt],
                )
                val skuId = item[MktActivityItemTable.skuId]
                val current = best[skuId]
                if (current == null ||
                    price < current.first ||
                    (price.compareTo(current.first) == 0 && activityId < current.second.activityId)
                ) {
                    best[skuId] = price to offer
                }
            }
            best.mapValues { it.value.second }
        }
    }

    // ==================== 活动库存预占 ====================

    override fun reserveActivityStock(orderNo: String, items: List<ActivityReserveItem>): Boolean {
        if (orderNo.isBlank()) return false
        if (items.isEmpty()) return true
        val aggregated = LinkedHashMap<Pair<Long, Long>, Int>()
        for (item in items) {
            if (item.activityId <= 0 || item.skuId <= 0 || item.quantity <= 0) return false
            val key = item.activityId to item.skuId
            val previous = aggregated[key] ?: 0
            val next = previous + item.quantity
            if (next < previous) return false
            aggregated[key] = next
        }
        val entries = aggregated.map { (key, qty) -> ActivityReserveEntry(key.first, key.second, qty) }
        val itemsJson = ShopJson.encodeToString(entries)
        if (itemsJson.length > 1024) return false
        val now = TimeUtils.now()
        val expireAt = now.plusMinutes(30)
        return dbTxBlocking {
            val existing = MktActivityOrderTable.selectAll()
                .where { MktActivityOrderTable.orderNo eq orderNo }
                .limit(1)
                .firstOrNull()
            if (existing != null) {
                return@dbTxBlocking when (existing[MktActivityOrderTable.status].toInt()) {
                    0, 1 -> true
                    else -> false
                }
            }
            val lockedEntries = mutableListOf<ActivityReserveEntry>()
            for (entry in entries) {
                val updated = MktActivityItemTable.updateAudited({
                    (MktActivityItemTable.activityId eq entry.activityId) and
                        (MktActivityItemTable.skuId eq entry.skuId) and
                        MktActivityItemTable.notDeleted() and
                        (
                            (MktActivityItemTable.activityStock eq 0) or
                                ((MktActivityItemTable.soldCount + MktActivityItemTable.lockedCount + entry.quantity) lessEq MktActivityItemTable.activityStock)
                            )
                }) {
                    it[MktActivityItemTable.lockedCount] = MktActivityItemTable.lockedCount + entry.quantity
                }
                if (updated <= 0) {
                    compensateLocks(lockedEntries)
                    return@dbTxBlocking false
                }
                lockedEntries += entry
            }
            val distinctActivityIds = entries.map { it.activityId }.distinct()
            val primaryActivityId = if (distinctActivityIds.size == 1) distinctActivityIds.first() else 0L
            val operatorId = AuditContext.currentOperatorId()
            MktActivityOrderTable.insertAudited {
                it[MktActivityOrderTable.orderNo] = orderNo.take(32)
                it[MktActivityOrderTable.activityId] = primaryActivityId
                it[MktActivityOrderTable.userId] = operatorId
                it[MktActivityOrderTable.status] = 0.toShort()
                it[MktActivityOrderTable.itemsJson] = itemsJson
                it[MktActivityOrderTable.expireAt] = expireAt
            }
            true
        }
    }

    private fun compensateLocks(entries: List<ActivityReserveEntry>) {
        for (entry in entries.asReversed()) {
            MktActivityItemTable.updateAudited({
                (MktActivityItemTable.activityId eq entry.activityId) and
                    (MktActivityItemTable.skuId eq entry.skuId) and
                    (MktActivityItemTable.lockedCount greaterEq entry.quantity)
            }) {
                it[MktActivityItemTable.lockedCount] = MktActivityItemTable.lockedCount - entry.quantity
            }
        }
    }

    override fun confirmActivityStock(orderNo: String): Boolean {
        if (orderNo.isBlank()) return false
        return dbTxBlocking {
            val row = MktActivityOrderTable.selectAll()
                .where { MktActivityOrderTable.orderNo eq orderNo }
                .limit(1)
                .firstOrNull()
                ?: return@dbTxBlocking false
            when (row[MktActivityOrderTable.status].toInt()) {
                1 -> true
                2 -> false
                0 -> {
                    val entries = decodeReserveEntries(row[MktActivityOrderTable.itemsJson])
                    val orderUpdated = MktActivityOrderTable.updateAudited({
                        (MktActivityOrderTable.id eq row[MktActivityOrderTable.id]) and
                            (MktActivityOrderTable.status eq 0.toShort())
                    }) {
                        it[MktActivityOrderTable.status] = 1.toShort()
                    }
                    if (orderUpdated == 0) {
                        val current = MktActivityOrderTable.selectAll()
                            .where { MktActivityOrderTable.id eq row[MktActivityOrderTable.id] }
                            .limit(1)
                            .firstOrNull()
                        return@dbTxBlocking current != null && current[MktActivityOrderTable.status].toInt() == 1
                    }
                    val movedEntries = mutableListOf<ActivityReserveEntry>()
                    for (entry in entries) {
                        val updated = MktActivityItemTable.updateAudited({
                            (MktActivityItemTable.activityId eq entry.activityId) and
                                (MktActivityItemTable.skuId eq entry.skuId) and
                                (MktActivityItemTable.lockedCount greaterEq entry.quantity) and
                                MktActivityItemTable.notDeleted()
                        }) {
                            it[MktActivityItemTable.soldCount] = MktActivityItemTable.soldCount + entry.quantity
                            it[MktActivityItemTable.lockedCount] = MktActivityItemTable.lockedCount - entry.quantity
                        }
                        if (updated <= 0) {
                            compensateConfirm(row[MktActivityOrderTable.id], movedEntries)
                            return@dbTxBlocking false
                        }
                        movedEntries += entry
                    }
                    true
                }
                else -> false
            }
        }
    }

    private fun compensateConfirm(orderId: Long, entries: List<ActivityReserveEntry>) {
        for (entry in entries.asReversed()) {
            MktActivityItemTable.updateAudited({
                (MktActivityItemTable.activityId eq entry.activityId) and
                    (MktActivityItemTable.skuId eq entry.skuId) and
                    (MktActivityItemTable.soldCount greaterEq entry.quantity)
            }) {
                it[MktActivityItemTable.soldCount] = MktActivityItemTable.soldCount - entry.quantity
                it[MktActivityItemTable.lockedCount] = MktActivityItemTable.lockedCount + entry.quantity
            }
        }
        MktActivityOrderTable.updateAudited({
            (MktActivityOrderTable.id eq orderId) and
                (MktActivityOrderTable.status eq 1.toShort())
        }) {
            it[MktActivityOrderTable.status] = 0.toShort()
        }
    }

    override fun releaseActivityStock(orderNo: String): Boolean {
        if (orderNo.isBlank()) return true
        return dbTxBlocking {
            val row = MktActivityOrderTable.selectAll()
                .where { MktActivityOrderTable.orderNo eq orderNo }
                .limit(1)
                .firstOrNull()
                ?: return@dbTxBlocking true
            when (row[MktActivityOrderTable.status].toInt()) {
                2 -> true
                1 -> false
                0 -> {
                    val entries = decodeReserveEntries(row[MktActivityOrderTable.itemsJson])
                    val orderUpdated = MktActivityOrderTable.updateAudited({
                        (MktActivityOrderTable.id eq row[MktActivityOrderTable.id]) and
                            (MktActivityOrderTable.status eq 0.toShort())
                    }) {
                        it[MktActivityOrderTable.status] = 2.toShort()
                    }
                    if (orderUpdated == 0) {
                        val current = MktActivityOrderTable.selectAll()
                            .where { MktActivityOrderTable.id eq row[MktActivityOrderTable.id] }
                            .limit(1)
                            .firstOrNull()
                        return@dbTxBlocking current == null || current[MktActivityOrderTable.status].toInt() == 2
                    }
                    for (entry in entries) {
                        MktActivityItemTable.updateAudited({
                            (MktActivityItemTable.activityId eq entry.activityId) and
                                (MktActivityItemTable.skuId eq entry.skuId) and
                                (MktActivityItemTable.lockedCount greaterEq entry.quantity) and
                                MktActivityItemTable.notDeleted()
                        }) {
                            it[MktActivityItemTable.lockedCount] = MktActivityItemTable.lockedCount - entry.quantity
                        }
                    }
                    true
                }
                else -> false
            }
        }
    }

    // ==================== 统计与报表端口 ====================

    override fun listActivityBriefs(): List<ActivityBrief> = dbTxBlocking {
        MktActivityTable.selectAll()
            .where { MktActivityTable.notDeleted() }
            .orderBy(MktActivityTable.id to SortOrder.ASC)
            .map { row ->
                ActivityBrief(
                    id = row[MktActivityTable.id],
                    activityNo = row[MktActivityTable.activityNo],
                    name = row[MktActivityTable.name],
                    type = row[MktActivityTable.type].toInt(),
                    status = row[MktActivityTable.status].toInt(),
                    startAt = row[MktActivityTable.startAt],
                    endAt = row[MktActivityTable.endAt],
                )
            }
    }

    override fun getActivityStats(
        startDate: LocalDate,
        endDate: LocalDate,
    ): Map<Long, ActivityStatSnapshot> {
        val briefs = listActivityBriefs()
        val result = LinkedHashMap<Long, ActivityStatSnapshot>()
        if (briefs.isEmpty()) return result
        if (endDate.isBefore(startDate)) {
            briefs.forEach { brief -> result[brief.id] = ActivityStatSnapshot(brief.id, 0L, 0L) }
            return result
        }
        var effectiveEnd = endDate
        val maxDays = 3660L
        if (ChronoUnit.DAYS.between(startDate, effectiveEnd) + 1 > maxDays) {
            effectiveEnd = startDate.plusDays(maxDays - 1)
        }
        for (brief in briefs) {
            var exposure = 0L
            var click = 0L
            var day = startDate
            while (!day.isAfter(effectiveEnd)) {
                exposure += readCount(MarketingStatKeys.key(brief.id, day, "exposure"))
                click += readCount(MarketingStatKeys.key(brief.id, day, "click"))
                day = day.plusDays(1)
            }
            result[brief.id] = ActivityStatSnapshot(brief.id, exposure, click)
        }
        return result
    }

    private fun readCount(key: String): Long =
        runCatching { cache.get(key)?.trim()?.toLongOrNull() ?: 0L }.getOrDefault(0L)
}
