package com.sylvie.shop.platform.common

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.math.BigDecimal

class MoneyTest {

    @Test
    fun `format keeps two decimals and half up rounding`() {
        assertEquals("199.00", Money.format(BigDecimal("199")))
        assertEquals("0.01", Money.format(BigDecimal("0.005")))
        assertEquals("0.00", Money.format(null))
        assertEquals("10.05", Money.format(Money.of("10.05")))
    }

    @Test
    fun `of parses string with scale`() {
        assertEquals(BigDecimal("12.30"), Money.of("12.3"))
        assertEquals(BigDecimal("0.00"), Money.of("0"))
    }

    @Test
    fun `of rejects invalid string with param error`() {
        val ex = runCatching { Money.of("abc") }.exceptionOrNull()
        assertTrue(ex is BizException)
        assertEquals(ErrorCodes.PARAM_ERROR, (ex as BizException).code)
    }

    @Test
    fun `allocate sums exactly to total and remainder goes to largest weight`() {
        val result = Money.allocate(BigDecimal("10.00"), mapOf("a" to BigDecimal("1"), "b" to BigDecimal("1"), "c" to BigDecimal("1")))
        assertEquals(BigDecimal("10.00"), result.values.fold(BigDecimal.ZERO) { acc, v -> acc.add(v) })
        assertEquals(BigDecimal("3.34"), result["a"])
        assertEquals(BigDecimal("3.33"), result["b"])
        assertEquals(BigDecimal("3.33"), result["c"])
    }

    @Test
    fun `allocate only applies to eligible lines`() {
        val result = Money.allocate(BigDecimal("5.00"), mapOf("a" to BigDecimal("20.00"), "b" to BigDecimal("30.00")))
        assertEquals(BigDecimal("5.00"), result.values.fold(BigDecimal.ZERO) { acc, v -> acc.add(v) })
        assertEquals(BigDecimal("2.00"), result["a"])
        assertEquals(BigDecimal("3.00"), result["b"])
    }

    @Test
    fun `allocate small total across many equal lines never goes negative`() {
        val weights = (1..11).associate { "l$it" to BigDecimal("1.00") }
        val result = Money.allocate(BigDecimal("0.06"), weights)
        assertEquals(BigDecimal("0.06"), result.values.fold(BigDecimal.ZERO) { acc, v -> acc.add(v) })
        assertTrue(result.values.all { it.signum() >= 0 })
    }

    @Test
    fun `allocate zero total returns zeros`() {
        val result = Money.allocate(BigDecimal.ZERO, mapOf("a" to BigDecimal("1"), "b" to BigDecimal("2")))
        assertTrue(result.values.all { it.compareTo(BigDecimal.ZERO) == 0 })
    }

    @Test
    fun `allocate with zero weight gives total to first key`() {
        val result = Money.allocate(BigDecimal("8.88"), mapOf("b" to BigDecimal.ZERO, "a" to BigDecimal.ZERO))
        assertEquals(BigDecimal("8.88"), result["a"])
        assertEquals(BigDecimal("0.00"), result["b"])
    }

    @Test
    fun `allocate preserves total for awkward ratios`() {
        val weights = mapOf(
            "x" to BigDecimal("19.99"),
            "y" to BigDecimal("0.01"),
            "z" to BigDecimal("33.33"),
            "w" to BigDecimal("7.77"),
        )
        val total = BigDecimal("100.00")
        val result = Money.allocate(total, weights)
        assertEquals(total, result.values.fold(BigDecimal.ZERO) { acc, v -> acc.add(v) })
        // 最小权重项按比例可能分到 0 分，但不应为负
        assertTrue(result.values.all { it.signum() >= 0 })
    }

    @Test
    fun `multiply rounds half up`() {
        assertEquals(BigDecimal("29.97"), Money.multiply(BigDecimal("9.99"), 3))
    }
}
