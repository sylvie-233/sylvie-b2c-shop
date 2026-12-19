package com.sylvie.shop.report.application

import com.sylvie.shop.payment.api.RefundSnapshot
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.paramError
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeParseException
import java.time.temporal.ChronoUnit

internal const val DEFAULT_RANGE_DAYS = 30
internal const val REFUND_STATUS_SUCCESS = 2
internal const val PAY_STATUS_REFUNDED = 2
internal const val ORDER_STATUS_PENDING_DELIVER = 1
internal const val ORDER_STATUS_AFTER_SALE = 5

private val DATE_PATTERN = Regex("^\\d{4}-\\d{2}-\\d{2}$")

/** 统一报表查询区间：起止日期均含当天。 */
internal data class DateRange(
    val startDate: LocalDate,
    val endDate: LocalDate,
) {
    val start: LocalDateTime get() = startDate.atStartOfDay()
    val end: LocalDateTime get() = endDate.atTime(23, 59, 59, 999_000_000)

    /** 区间包含的自然日数量（含首尾）。 */
    val days: Int get() = ChronoUnit.DAYS.between(startDate, endDate).toInt() + 1

    /** 与当前区间等长的上一周期（紧邻当前区间之前）。 */
    fun previous(): DateRange {
        val prevEnd = startDate.minusDays(1)
        val prevStart = prevEnd.minusDays((days - 1).toLong())
        return DateRange(prevStart, prevEnd)
    }

    fun contains(time: LocalDateTime?): Boolean =
        time != null && !time.isBefore(start) && !time.isAfter(end)
}

/** 退款归属时间：优先退款成功时间 finishedAt，缺失时回退 createdAt。 */
internal fun refundTime(refund: RefundSnapshot): LocalDateTime = refund.finishedAt ?: refund.createdAt

/**
 * 解析 startDate/endDate；两者均缺省时取截止今天、包含 defaultDays 天的区间。
 * 只传其中一个视为参数错误，避免区间含义不明确。
 */
internal fun resolveRange(
    startDateRaw: String?,
    endDateRaw: String?,
    defaultDays: Int = DEFAULT_RANGE_DAYS,
    maxDays: Int? = null,
): DateRange {
    if (startDateRaw == null && endDateRaw == null) {
        val end = TimeUtils.today()
        val range = DateRange(end.minusDays((defaultDays - 1).toLong()), end)
        validateMaxDays(range, maxDays)
        return range
    }
    val startRaw = startDateRaw ?: paramError("startDate 与 endDate 必须同时提供", "startDate")
    val endRaw = endDateRaw ?: paramError("startDate 与 endDate 必须同时提供", "endDate")
    val start = parseDate(startRaw, "startDate")
    val end = parseDate(endRaw, "endDate")
    if (start.isAfter(end)) paramError("startDate 不能晚于 endDate", "startDate")
    val range = DateRange(start, end)
    validateMaxDays(range, maxDays)
    return range
}

/** 核心看板区间：startDate+endDate 优先，否则 days（默认 7，1..90）。 */
internal fun resolveDashboardRange(daysRaw: String?, startDateRaw: String?, endDateRaw: String?): DateRange {
    if (startDateRaw != null || endDateRaw != null) {
        return resolveRange(startDateRaw, endDateRaw, defaultDays = 7, maxDays = 90)
    }
    val days = if (daysRaw == null) {
        7
    } else {
        daysRaw.toIntOrNull() ?: paramError("days 必须为整数", "days")
    }
    if (days < 1 || days > 90) paramError("days 需在 1-90 之间", "days")
    val end = TimeUtils.today()
    return DateRange(end.minusDays((days - 1).toLong()), end)
}

private fun validateMaxDays(range: DateRange, maxDays: Int?) {
    if (maxDays != null && range.days > maxDays) {
        paramError("日期区间不能超过 $maxDays 天", "endDate")
    }
}

internal fun parseDate(raw: String, field: String): LocalDate {
    val text = raw.trim()
    if (!DATE_PATTERN.matches(text)) paramError("$field 格式不正确，应为 yyyy-MM-dd", field)
    return try {
        LocalDate.parse(text)
    } catch (e: DateTimeParseException) {
        paramError("$field 不是有效日期", field)
    }
}

internal fun parseSort(raw: String?): String {
    val value = raw?.trim()?.lowercase()?.takeIf { it.isNotEmpty() } ?: "amount"
    if (value != "sales" && value != "amount") {
        paramError("sort 取值不合法，应为 sales 或 amount", "sort")
    }
    return value
}

internal fun parseGranularity(raw: String?): String {
    val value = raw?.trim()?.lowercase()?.takeIf { it.isNotEmpty() } ?: "day"
    if (value != "day" && value != "month") {
        paramError("granularity 取值不合法，应为 day 或 month", "granularity")
    }
    return value
}

internal fun parseLimit(raw: String?, default: Int = 50, max: Int = 100): Int {
    if (raw == null) return default
    val value = raw.trim().toIntOrNull() ?: paramError("limit 必须为整数", "limit")
    if (value < 1) paramError("limit 必须大于 0", "limit")
    return if (value > max) max else value
}

internal fun parseOptionalLong(raw: String?, field: String): Long? {
    if (raw == null) return null
    return raw.trim().toLongOrNull() ?: paramError("$field 格式不正确", field)
}

/** 环比增长率（百分比数值，保留两位，上期为 0 返回 0.00）。 */
internal fun percentRate(current: BigDecimal, previous: BigDecimal): String {
    if (previous.signum() == 0) return "0.00"
    return current.subtract(previous)
        .multiply(BigDecimal(100))
        .divide(previous, 2, RoundingMode.HALF_UP)
        .toPlainString()
}

/** 转化率类占比：上限 100.00%，避免埋点样本不足时出现超过 100% 的数值。 */
internal fun percentCapped(numerator: BigDecimal, denominator: BigDecimal): String {
    if (denominator.signum() == 0) return "0.00"
    val value = numerator.multiply(BigDecimal(100))
        .divide(denominator, 2, RoundingMode.HALF_UP)
        .min(BigDecimal(100))
    return value.toPlainString()
}

/** 占比（百分比数值，保留两位，分母为 0 返回 0.00）。 */
internal fun percentOf(numerator: BigDecimal, denominator: BigDecimal): String {
    if (denominator.signum() == 0) return "0.00"
    return numerator.multiply(BigDecimal(100))
        .divide(denominator, 2, RoundingMode.HALF_UP)
        .toPlainString()
}

internal fun averageAmount(total: BigDecimal, count: Int): BigDecimal {
    if (count <= 0) return Money.ZERO
    return total.divide(BigDecimal(count), 2, RoundingMode.HALF_UP)
}

/** 两数相除并保留两位小数；分母 <= 0 返回 zero 文本。 */
internal fun ratioText(numerator: BigDecimal, denominator: BigDecimal, zero: String = "0.00"): String {
    if (denominator.signum() <= 0) return zero
    return numerator.divide(denominator, 2, RoundingMode.HALF_UP).toPlainString()
}
