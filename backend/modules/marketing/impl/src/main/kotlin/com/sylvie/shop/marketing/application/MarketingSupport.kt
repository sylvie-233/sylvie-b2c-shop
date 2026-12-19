package com.sylvie.shop.marketing.application

import com.sylvie.shop.marketing.api.CouponAllocation
import com.sylvie.shop.marketing.api.CouponRecordSnapshot
import com.sylvie.shop.marketing.api.CheckoutLine
import com.sylvie.shop.marketing.infrastructure.MktCouponRecordTable
import com.sylvie.shop.marketing.infrastructure.MktCouponScopeTable
import com.sylvie.shop.marketing.infrastructure.MktCouponTable
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.notDeleted
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

internal data class CouponRule(
    val couponId: Long,
    val name: String,
    val type: Int,
    val amount: BigDecimal,
    val discountRate: BigDecimal,
    val maxDiscountAmount: BigDecimal,
    val minAmount: BigDecimal,
    val scopeType: Int,
    val scopeIds: List<Long>,
)

internal data class CouponCalcResult(
    val applicable: Boolean,
    val reason: String = "",
    val allocation: CouponAllocation? = null,
) {
    val discount: BigDecimal get() = allocation?.discountAmount ?: Money.ZERO
}

internal object CouponPolicy {
    fun scopeText(scopeType: Int): String = when (scopeType) {
        0 -> "全场"
        1 -> "指定类目"
        2 -> "指定商品"
        else -> ""
    }

    fun formatRate(rate: BigDecimal): String = rate.setScale(6, RoundingMode.HALF_UP).toPlainString()

    fun parseRate(raw: String, field: String = "discountRate"): BigDecimal {
        val trimmed = raw.trim()
        val value = try {
            BigDecimal(trimmed)
        } catch (e: NumberFormatException) {
            paramError("折扣率格式不正确", field)
        }
        return value.setScale(6, RoundingMode.HALF_UP)
    }

    fun parseOptionalTime(raw: String?, field: String): LocalDateTime? {
        if (raw.isNullOrBlank()) return null
        return TimeUtils.parseIso(raw)
    }

    fun requireTime(raw: String?, field: String, label: String): LocalDateTime {
        if (raw.isNullOrBlank()) paramError("$label 不能为空", field)
        return TimeUtils.parseIso(raw)
    }

    fun validWindow(
        validType: Int,
        startAt: LocalDateTime?,
        endAt: LocalDateTime?,
        validDays: Int,
        now: LocalDateTime,
    ): Pair<LocalDateTime, LocalDateTime> {
        if (validType == 1) {
            val days = validDays.coerceAtLeast(1).toLong()
            return now to now.plusDays(days)
        }
        val start = startAt ?: now
        val end = endAt ?: start.plusDays(validDays.coerceAtLeast(1).toLong())
        return start to end
    }

    fun calculate(rule: CouponRule, lines: List<CheckoutLine>): CouponCalcResult {
        val eligibleLines = when (rule.scopeType) {
            0 -> lines
            1 -> lines.filter { line -> line.categoryId in rule.scopeIds }
            2 -> lines.filter { line -> line.productId in rule.scopeIds }
            else -> emptyList()
        }
        if (eligibleLines.isEmpty()) {
            return CouponCalcResult(false, "不满足使用范围")
        }
        val eligibleAmount = Money.sum(eligibleLines.map { it.lineAmount })
        if (eligibleAmount.signum() <= 0) {
            return CouponCalcResult(false, "不满足使用范围")
        }
        if (eligibleAmount < rule.minAmount) {
            return CouponCalcResult(false, "未满使用门槛")
        }
        val rawDiscount: BigDecimal = when (rule.type) {
            0, 2 -> rule.amount
            1 -> {
                val rate = rule.discountRate
                val diffRate = BigDecimal.ONE.subtract(rate)
                var discount = Money.of(eligibleAmount.multiply(diffRate))
                if (rule.maxDiscountAmount.signum() > 0 && discount > rule.maxDiscountAmount) {
                    discount = Money.of(rule.maxDiscountAmount)
                }
                if (discount > eligibleAmount) eligibleAmount else discount
            }
            else -> return CouponCalcResult(false, "优惠券类型不支持")
        }
        var discount = Money.of(rawDiscount)
        if (discount > eligibleAmount) discount = eligibleAmount
        if (discount.signum() <= 0) {
            return CouponCalcResult(false, "优惠金额为0")
        }
        val weights = LinkedHashMap<String, BigDecimal>()
        eligibleLines.forEach { line -> weights[line.lineKey] = line.lineAmount }
        val allocated = Money.allocate(discount, weights)
        return CouponCalcResult(true, "", CouponAllocation(discount, allocated))
    }
}

@Serializable
internal data class ActivityReserveEntry(
    val activityId: Long,
    val skuId: Long,
    val quantity: Int,
)

internal fun decodeReserveEntries(raw: String): List<ActivityReserveEntry> =
    runCatching { ShopJson.decodeFromString<List<ActivityReserveEntry>>(raw) }.getOrDefault(emptyList())

internal object MarketingStatKeys {
    const val TTL_SECONDS: Long = 7L * 24 * 3600
    private val DATE_FMT: DateTimeFormatter = DateTimeFormatter.BASIC_ISO_DATE

    fun key(activityId: Long, date: LocalDate, action: String): String =
        "sylvie:mkt:stat:$activityId:${date.format(DATE_FMT)}:$action"

    fun key(activityId: Long, time: LocalDateTime, action: String): String =
        key(activityId, time.toLocalDate(), action)
}

internal fun loadScopeIds(couponIds: Collection<Long>): Map<Long, List<Long>> {
    if (couponIds.isEmpty()) return emptyMap()
    val distinctIds = couponIds.distinct()
    return MktCouponScopeTable.selectAll()
        .where {
            (MktCouponScopeTable.couponId inList distinctIds) and
                MktCouponScopeTable.notDeleted()
        }
        .orderBy(MktCouponScopeTable.refId to SortOrder.ASC, MktCouponScopeTable.id to SortOrder.ASC)
        .toList()
        .groupBy({ it[MktCouponScopeTable.couponId] }, { it[MktCouponScopeTable.refId] })
}

internal fun toCouponRule(row: ResultRow, scopeIds: List<Long>): CouponRule = CouponRule(
    couponId = row[MktCouponTable.id],
    name = row[MktCouponTable.name],
    type = row[MktCouponTable.type].toInt(),
    amount = row[MktCouponTable.amount],
    discountRate = row[MktCouponTable.discountRate],
    maxDiscountAmount = row[MktCouponTable.maxDiscountAmount],
    minAmount = row[MktCouponTable.minAmount],
    scopeType = row[MktCouponTable.scopeType].toInt(),
    scopeIds = scopeIds,
)

internal fun toCouponRecordSnapshot(
    record: ResultRow,
    coupon: ResultRow,
    scopeIds: List<Long>,
): CouponRecordSnapshot = CouponRecordSnapshot(
    id = record[MktCouponRecordTable.id],
    recordNo = record[MktCouponRecordTable.recordNo],
    couponId = record[MktCouponRecordTable.couponId],
    userId = record[MktCouponRecordTable.userId],
    couponName = coupon[MktCouponTable.name],
    couponType = coupon[MktCouponTable.type].toInt(),
    amount = coupon[MktCouponTable.amount],
    discountRate = coupon[MktCouponTable.discountRate],
    maxDiscountAmount = coupon[MktCouponTable.maxDiscountAmount],
    minAmount = coupon[MktCouponTable.minAmount],
    scopeType = coupon[MktCouponTable.scopeType].toInt(),
    scopeIds = scopeIds,
    status = record[MktCouponRecordTable.status].toInt(),
    validStartAt = record[MktCouponRecordTable.validStartAt],
    validEndAt = record[MktCouponRecordTable.validEndAt],
)

internal fun toCouponAdminDto(row: ResultRow, scopeIds: List<Long>): CouponAdminDto {
    val scopeType = row[MktCouponTable.scopeType].toInt()
    return CouponAdminDto(
        id = row[MktCouponTable.id],
        couponNo = row[MktCouponTable.couponNo],
        name = row[MktCouponTable.name],
        type = row[MktCouponTable.type].toInt(),
        amount = Money.format(row[MktCouponTable.amount]),
        discountRate = CouponPolicy.formatRate(row[MktCouponTable.discountRate]),
        maxDiscountAmount = Money.format(row[MktCouponTable.maxDiscountAmount]),
        minAmount = Money.format(row[MktCouponTable.minAmount]),
        scopeType = scopeType,
        scopeIds = scopeIds,
        scopeText = CouponPolicy.scopeText(scopeType),
        validType = row[MktCouponTable.validType].toInt(),
        startAt = TimeUtils.formatIso(row[MktCouponTable.startAt]),
        endAt = TimeUtils.formatIso(row[MktCouponTable.endAt]),
        validDays = row[MktCouponTable.validDays],
        receiveStartAt = TimeUtils.formatIso(row[MktCouponTable.receiveStartAt]),
        receiveEndAt = TimeUtils.formatIso(row[MktCouponTable.receiveEndAt]),
        totalCount = row[MktCouponTable.totalCount],
        receivedCount = row[MktCouponTable.receivedCount],
        usedCount = row[MktCouponTable.usedCount],
        perUserLimit = row[MktCouponTable.perUserLimit],
        isPublic = row[MktCouponTable.isPublic] == 1.toShort(),
        status = row[MktCouponTable.status].toInt(),
        description = row[MktCouponTable.description],
        createdAt = TimeUtils.formatIsoRequired(row[MktCouponTable.createdAt]),
    )
}

internal fun toCouponRecordDto(
    row: ResultRow,
    coupon: ResultRow?,
    scopeIds: List<Long>,
): CouponRecordDto {
    val couponName = coupon?.get(MktCouponTable.name) ?: ""
    val couponType = coupon?.get(MktCouponTable.type)?.toInt() ?: 0
    val amount = coupon?.get(MktCouponTable.amount) ?: Money.ZERO
    val discountRate = coupon?.get(MktCouponTable.discountRate) ?: BigDecimal("1.000000")
    val maxDiscountAmount = coupon?.get(MktCouponTable.maxDiscountAmount) ?: Money.ZERO
    val minAmount = coupon?.get(MktCouponTable.minAmount) ?: Money.ZERO
    val scopeType = coupon?.get(MktCouponTable.scopeType)?.toInt() ?: 0
    return CouponRecordDto(
        id = row[MktCouponRecordTable.id],
        recordNo = row[MktCouponRecordTable.recordNo],
        couponId = row[MktCouponRecordTable.couponId],
        couponName = couponName,
        couponType = couponType,
        amount = Money.format(amount),
        discountRate = CouponPolicy.formatRate(discountRate),
        maxDiscountAmount = Money.format(maxDiscountAmount),
        minAmount = Money.format(minAmount),
        scopeType = scopeType,
        scopeIds = scopeIds,
        scopeText = CouponPolicy.scopeText(scopeType),
        status = row[MktCouponRecordTable.status].toInt(),
        validStartAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.validStartAt]),
        validEndAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.validEndAt]),
        usedAt = TimeUtils.formatIso(row[MktCouponRecordTable.usedAt]),
        orderNo = row[MktCouponRecordTable.orderNo],
        createdAt = TimeUtils.formatIsoRequired(row[MktCouponRecordTable.createdAt]),
    )
}
