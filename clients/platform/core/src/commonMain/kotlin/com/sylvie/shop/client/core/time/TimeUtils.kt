package com.sylvie.shop.client.core.time

import kotlinx.datetime.Clock
import kotlinx.datetime.Instant
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime

/**
 * 时间工具：契约时间为 ISO-8601 带 `+08:00` 偏移，展示统一按 Asia/Shanghai。
 * 所有格式化均为纯函数，便于单测与双端一致。
 */
object TimeUtils {
    val SHANGHAI: TimeZone = TimeZone.of("Asia/Shanghai")

    fun now(): Instant = Clock.System.now()

    fun parse(iso: String?): Instant? {
        val text = iso?.trim().orEmpty()
        if (text.isEmpty()) return null
        return runCatching { Instant.parse(text) }.getOrNull()
    }

    /** yyyy-MM-dd HH:mm */
    fun formatDateTime(iso: String?, fallback: String = "--"): String {
        val instant = parse(iso) ?: return fallback
        val local = instant.toLocalDateTime(SHANGHAI)
        return "${local.year}-${pad(local.monthNumber)}-${pad(local.dayOfMonth)} ${pad(local.hour)}:${pad(local.minute)}"
    }

    /** yyyy-MM-dd */
    fun formatDate(iso: String?, fallback: String = "--"): String {
        val instant = parse(iso) ?: return fallback
        val local = instant.toLocalDateTime(SHANGHAI)
        return "${local.year}-${pad(local.monthNumber)}-${pad(local.dayOfMonth)}"
    }

    /** MM-dd HH:mm */
    fun formatShort(iso: String?, fallback: String = "--"): String {
        val instant = parse(iso) ?: return fallback
        val local = instant.toLocalDateTime(SHANGHAI)
        return "${pad(local.monthNumber)}-${pad(local.dayOfMonth)} ${pad(local.hour)}:${pad(local.minute)}"
    }

    /** HH:mm */
    fun formatTime(iso: String?, fallback: String = "--"): String {
        val instant = parse(iso) ?: return fallback
        val local = instant.toLocalDateTime(SHANGHAI)
        return "${pad(local.hour)}:${pad(local.minute)}"
    }

    fun remainingMillis(deadlineIso: String?, now: Instant = Clock.System.now()): Long {
        val deadline = parse(deadlineIso) ?: return 0L
        return (deadline - now).inWholeMilliseconds.coerceAtLeast(0L)
    }

    fun isExpired(deadlineIso: String?, now: Instant = Clock.System.now()): Boolean {
        val deadline = parse(deadlineIso) ?: return true
        return deadline <= now
    }

    /** 倒计时文本：大于 1 天显示 `X天 HH:mm:ss`，否则 `HH:mm:ss`；秒数向上取整。 */
    fun formatCountdown(remainingMs: Long): String {
        val totalSeconds = (remainingMs.coerceAtLeast(0L) + 999L) / 1000L
        val days = totalSeconds / 86_400L
        val hours = (totalSeconds % 86_400L) / 3_600L
        val minutes = (totalSeconds % 3_600L) / 60L
        val seconds = totalSeconds % 60L
        val clock = "${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}"
        return if (days > 0) "${days}天 $clock" else clock
    }

    /** 足迹/消息分组：今天 / 昨天 / yyyy-MM-dd。 */
    fun dayGroupLabel(iso: String?, now: Instant = Clock.System.now()): String {
        val instant = parse(iso) ?: return "更早"
        val targetEpochDay = instant.toLocalDateTime(SHANGHAI).date.toEpochDays()
        val todayEpochDay = now.toLocalDateTime(SHANGHAI).date.toEpochDays()
        return when (todayEpochDay - targetEpochDay) {
            0 -> "今天"
            1 -> "昨天"
            else -> formatDate(iso, "更早")
        }
    }

    /** 将剩余毫秒格式化为 `mm:ss`（用于验证码倒计时）。 */
    fun formatMinuteSecond(remainingSeconds: Long): String {
        val safe = remainingSeconds.coerceAtLeast(0L)
        return "${pad2(safe / 60)}:${pad2(safe % 60)}"
    }

    private fun pad(value: Int): String = value.toString().padStart(2, '0')
    private fun pad2(value: Long): String = value.toString().padStart(2, '0')
}
