package com.sylvie.shop.platform.common

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * 时间口径：存储 DATETIME(3) 本地时间（Asia/Shanghai）；接口统一 ISO-8601 带 +08:00 偏移。
 */
object TimeUtils {
    val ZONE: ZoneId = ZoneId.of("Asia/Shanghai")
    private val DATE_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd")
    private val DATE_TIME_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")

    fun now(): LocalDateTime = LocalDateTime.now(ZONE)

    fun today(): LocalDate = LocalDate.now(ZONE)

    fun formatIso(time: LocalDateTime?): String? =
        time?.atZone(ZONE)?.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

    fun formatIsoRequired(time: LocalDateTime): String =
        time.atZone(ZONE).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

    fun formatDate(date: LocalDate?): String? = date?.format(DATE_FMT)

    fun formatDateTime(time: LocalDateTime?): String? = time?.format(DATE_TIME_FMT)

    fun parseIso(text: String): LocalDateTime {
        val trimmed = text.trim()
        return try {
            OffsetDateTime.parse(trimmed).atZoneSameInstant(ZONE).toLocalDateTime()
        } catch (e: Exception) {
            try {
                LocalDateTime.parse(trimmed, DateTimeFormatter.ISO_LOCAL_DATE_TIME)
            } catch (e2: Exception) {
                paramError("时间格式不正确: $text", "time")
            }
        }
    }

    fun parseDateStart(text: String): LocalDateTime {
        val date = try {
            LocalDate.parse(text.trim(), DATE_FMT)
        } catch (e: Exception) {
            paramError("日期格式不正确: $text", "date")
        }
        return date.atStartOfDay()
    }

    fun parseDateEnd(text: String): LocalDateTime {
        val date = try {
            LocalDate.parse(text.trim(), DATE_FMT)
        } catch (e: Exception) {
            paramError("日期格式不正确: $text", "date")
        }
        return date.atTime(23, 59, 59, 999_000_000)
    }
}
