package com.sylvie.shop.client.core.money

/**
 * 金额工具：全链路用整数「分」运算，杜绝 Double 浮点误差。
 *
 * 契约约定接口金额为十进制字符串（如 `"199.00"`、`"0.85"` 折扣率），
 * 服务端负责权威计算，客户端仅用于展示、前端预校验与差值提示。
 */
object Money {
    private val DECIMAL_REGEX = Regex("""^[+-]?\d+(\.\d+)?$""")

    /** 解析为分；非法/空字符串返回 null。第三位小数按 HALF_UP 进位（正负号对称处理）。 */
    fun parseCentsOrNull(raw: String?): Long? {
        val text = raw?.trim().orEmpty()
        if (text.isEmpty() || !DECIMAL_REGEX.matches(text)) return null
        val negative = text.startsWith("-")
        val body = text.removePrefix("-").removePrefix("+")
        val parts = body.split('.')
        val yuan = parts[0].toLongOrNull() ?: return null
        val fraction = parts.getOrNull(1).orEmpty()
        val cents = when {
            fraction.length <= 2 -> fraction.padEnd(2, '0').toInt()
            else -> {
                val base = fraction.take(2).toInt()
                val nextDigit = fraction[2]
                if (nextDigit >= '5') base + 1 else base
            }
        }
        val total = yuan * 100 + cents
        return if (negative) -total else total
    }

    fun parseCents(raw: String?): Long = parseCentsOrNull(raw) ?: 0L

    /** 格式化为带千分位/两位小数；symbol=true 时加 ¥ 前缀（负数形如 -¥1.00）。 */
    fun formatCents(cents: Long, symbol: Boolean = false, grouping: Boolean = true): String {
        val negative = cents < 0
        val abs = if (negative) -cents else cents
        val yuan = abs / 100
        val fen = (abs % 100).toInt()
        val yuanText = if (grouping) groupDigits(yuan.toString()) else yuan.toString()
        val number = "$yuanText.${fen.toString().padStart(2, '0')}"
        val prefix = buildString {
            if (negative) append('-')
            if (symbol) append('¥')
        }
        return prefix + number
    }

    fun format(raw: String?, symbol: Boolean = false, grouping: Boolean = true): String {
        val cents = parseCentsOrNull(raw) ?: return "--"
        return formatCents(cents, symbol, grouping)
    }

    /** 接口/持久化使用的纯十进制字符串（不带符号与千分位），如 "199.00"。 */
    fun plain(cents: Long): String = formatCents(cents, symbol = false, grouping = false)

    fun multiply(raw: String?, quantity: Int): Long = parseCents(raw) * quantity.coerceAtLeast(0)

    fun plus(a: Long, b: Long): Long = a + b

    fun minus(a: Long, b: Long): Long = a - b

    fun sum(rawAmounts: Iterable<String?>): Long = rawAmounts.sumOf { parseCents(it) }

    fun isPositive(raw: String?): Boolean = parseCentsOrNull(raw)?.let { it > 0 } == true

    /** 折扣率转中文展示：0.85 -> 8.5折，0.8 -> 8折；非法返回 null。 */
    fun formatDiscount(rate: String?): String? {
        val text = rate?.trim().orEmpty()
        if (text.isEmpty() || !DECIMAL_REGEX.matches(text)) return null
        val body = text.removePrefix("+")
        val parts = body.split('.')
        val integer = parts[0].toIntOrNull() ?: return null
        val fraction = parts.getOrNull(1).orEmpty()
        // rate 的百分位（0.85 -> 85）恰好等于「以 0.1 折为单位」的数值（8.5 折 -> 85）
        val hundredths = when {
            fraction.isEmpty() -> 0
            fraction.length == 1 -> fraction.toInt() * 10
            else -> fraction.take(2).toInt()
        }
        if (integer != 0 && (integer != 1 || hundredths != 0)) return null
        val tenths = if (integer == 1) 100 else hundredths
        if (tenths <= 0 || tenths >= 100) return null
        val whole = tenths / 10
        val rest = tenths % 10
        return if (rest == 0) "${whole}折" else "$whole.${rest}折"
    }

    /** 价格区间展示：min==max 时只显示一个价格。 */
    fun formatRange(min: String?, max: String?, symbol: Boolean = true): String {
        val minText = format(min, symbol)
        val maxText = format(max, symbol)
        return if (minText == maxText || max.isNullOrBlank()) minText else "$minText ~ $maxText"
    }

    private fun groupDigits(digits: String): String {
        if (digits.length <= 3) return digits
        val builder = StringBuilder()
        val firstGroup = digits.length % 3
        if (firstGroup > 0) {
            builder.append(digits, 0, firstGroup)
        }
        var index = firstGroup
        while (index < digits.length) {
            if (builder.isNotEmpty()) builder.append(',')
            builder.append(digits, index, index + 3)
            index += 3
        }
        return builder.toString()
    }
}
