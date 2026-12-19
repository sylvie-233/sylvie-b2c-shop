package com.sylvie.shop.platform.common

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.time.LocalDateTime

class CommonUtilsTest {

    @Test
    fun `http status mapping reflects protocol layer`() {
        assertEquals(200, ErrorCodes.httpStatusOf(ErrorCodes.SUCCESS))
        assertEquals(400, ErrorCodes.httpStatusOf(ErrorCodes.PARAM_ERROR))
        assertEquals(401, ErrorCodes.httpStatusOf(ErrorCodes.UNAUTHORIZED))
        assertEquals(401, ErrorCodes.httpStatusOf(ErrorCodes.TOKEN_EXPIRED))
        assertEquals(403, ErrorCodes.httpStatusOf(ErrorCodes.FORBIDDEN))
        assertEquals(404, ErrorCodes.httpStatusOf(ErrorCodes.ORDER_NOT_FOUND))
        assertEquals(409, ErrorCodes.httpStatusOf(ErrorCodes.ORDER_STATUS_INVALID))
        assertEquals(429, ErrorCodes.httpStatusOf(ErrorCodes.RATE_LIMITED))
        assertEquals(500, ErrorCodes.httpStatusOf(ErrorCodes.SYSTEM_ERROR))
    }

    @Test
    fun `page query clamps size and page`() {
        val q = PageQuery(page = 0, size = 500)
        assertEquals(1, q.safePage)
        assertEquals(100, q.safeSize)
        assertEquals(0L, q.offset)
        val q2 = PageQuery(page = 3, size = 20)
        assertEquals(40L, q2.offset)
        assertEquals(20, q2.safeSize)
    }

    @Test
    fun `time iso round trip uses asia shanghai offset`() {
        val dt = LocalDateTime.of(2026, 12, 19, 10, 30, 15, 123_000_000)
        val iso = TimeUtils.formatIsoRequired(dt)
        assertTrue(iso.endsWith("+08:00"))
        assertEquals(dt, TimeUtils.parseIso(iso))
    }

    @Test
    fun `date range parsing covers whole day`() {
        val start = TimeUtils.parseDateStart("2026-12-19")
        val end = TimeUtils.parseDateEnd("2026-12-19")
        assertEquals(LocalDateTime.of(2026, 12, 19, 0, 0), start)
        assertEquals(LocalDateTime.of(2026, 12, 19, 23, 59, 59, 999_000_000), end)
        assertTrue(end.isAfter(start))
    }

    @Test
    fun `validators reject invalid mobile`() {
        val ex = runCatching { Validators.requireMobile("12345") }.exceptionOrNull()
        assertTrue(ex is BizException)
        assertEquals(ErrorCodes.MOBILE_FORMAT_INVALID, (ex as BizException).code)
    }

    @Test
    fun `parse list helpers ignore invalid fragments`() {
        assertEquals(listOf(1L, 2L, 3L), parseLongList("1, 2,bad,3,,2"))
        assertEquals(listOf("a", "b"), parseStringList("a, b,,a"))
    }
}
