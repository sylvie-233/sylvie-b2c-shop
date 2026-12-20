package com.sylvie.shop.client.core

import com.sylvie.shop.client.core.money.Money
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class MoneyTest {
    @Test
    fun parsesDecimalStringsIntoIntegerCents() {
        assertEquals(19900L, Money.parseCents("199.00"))
        assertEquals(19900L, Money.parseCents("199"))
        assertEquals(10L, Money.parseCents("0.1"))
        assertEquals(5L, Money.parseCents("0.05"))
        assertEquals(1L, Money.parseCents("0.005"))
        assertEquals(-150L, Money.parseCents("-1.5"))
        assertEquals(100L, Money.parseCents("0.999"))
        assertNull(Money.parseCentsOrNull(""))
        assertNull(Money.parseCentsOrNull("abc"))
        assertNull(Money.parseCentsOrNull("1,999.00"))
    }

    @Test
    fun formatsCentsWithGroupingAndSymbol() {
        assertEquals("199.00", Money.formatCents(19900))
        assertEquals("1,234,567.89", Money.formatCents(123456789))
        assertEquals("¥1,299.00", Money.formatCents(129900, symbol = true))
        assertEquals("0.05", Money.formatCents(5))
        assertEquals("-¥1.00", Money.formatCents(-100, symbol = true))
        assertEquals("199.00", Money.plain(19900))
        assertEquals("--", Money.format("not-a-number"))
    }

    @Test
    fun computesTotalsWithoutFloatingPointDrift() {
        val prices = listOf("0.10", "0.20", "19.99")
        assertEquals(2029L, Money.sum(prices))
        assertEquals(59910L, Money.multiply("199.70", 3))
        assertEquals(0L, Money.multiply("199.70", -1))
        assertTrue(Money.isPositive("0.01"))
        assertFalse(Money.isPositive("0.00"))
    }

    @Test
    fun formatsDiscountAndPriceRange() {
        assertEquals("8.5折", Money.formatDiscount("0.85"))
        assertEquals("8折", Money.formatDiscount("0.8"))
        assertEquals("9.5折", Money.formatDiscount("0.95"))
        assertNull(Money.formatDiscount("1.2"))
        assertNull(Money.formatDiscount("abc"))
        assertEquals("¥199.00", Money.formatRange("199.00", "199.00"))
        assertEquals("¥199.00 ~ ¥299.00", Money.formatRange("199.00", "299.00"))
    }
}
