package com.sylvie.shop.client.core

import com.sylvie.shop.client.core.time.TimeUtils
import kotlinx.datetime.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class TimeUtilsTest {
    @Test
    fun formatsWithShanghaiTimezone() {
        assertEquals("2026-12-19 10:30", TimeUtils.formatDateTime("2026-12-19T10:30:00+08:00"))
        assertEquals("2026-12-19 10:30", TimeUtils.formatDateTime("2026-12-19T02:30:00Z"))
        assertEquals("2026-12-19", TimeUtils.formatDate("2026-12-19T23:59:59+08:00"))
        assertEquals("12-19 10:30", TimeUtils.formatShort("2026-12-19T10:30:00+08:00"))
        assertEquals("--", TimeUtils.formatDateTime(null))
        assertEquals("--", TimeUtils.formatDateTime("bad"))
    }

    @Test
    fun computesCountdown() {
        val now = Instant.parse("2026-12-19T10:00:00+08:00")
        val remaining = TimeUtils.remainingMillis("2026-12-19T10:15:30+08:00", now)
        assertEquals(930_000L, remaining)
        assertEquals("00:15:30", TimeUtils.formatCountdown(remaining))
        assertEquals("15:30", TimeUtils.formatMinuteSecond(930))
        assertEquals("1天 02:03:04", TimeUtils.formatCountdown((26 * 3600 + 3 * 60 + 4) * 1000L))
        assertEquals("00:00:00", TimeUtils.formatCountdown(-5))
        assertFalse(TimeUtils.isExpired("2026-12-19T10:15:30+08:00", now))
        assertTrue(TimeUtils.isExpired("2026-12-19T09:59:59+08:00", now))
    }

    @Test
    fun groupsFootprintDays() {
        val now = Instant.parse("2026-12-19T12:00:00+08:00")
        assertEquals("今天", TimeUtils.dayGroupLabel("2026-12-19T08:00:00+08:00", now))
        assertEquals("昨天", TimeUtils.dayGroupLabel("2026-12-18T23:00:00+08:00", now))
        assertEquals("2026-12-16", TimeUtils.dayGroupLabel("2026-12-16T08:00:00+08:00", now))
    }
}
