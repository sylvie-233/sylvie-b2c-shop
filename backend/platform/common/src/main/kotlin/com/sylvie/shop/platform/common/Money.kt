package com.sylvie.shop.platform.common

import java.math.BigDecimal
import java.math.RoundingMode
import java.math.BigInteger

/**
 * 金额工具：全链路 BigDecimal，统一保留两位小数，舍入 HALF_UP。
 * 接口层以字符串传输（Money.format），避免前端精度丢失。
 */
object Money {
    val ZERO: BigDecimal = BigDecimal("0.00")
    const val SCALE = 2
    private val HUNDRED = BigDecimal("100")

    fun of(value: BigDecimal): BigDecimal = value.setScale(SCALE, RoundingMode.HALF_UP)

    fun of(value: String): BigDecimal {
        val trimmed = value.trim()
        if (trimmed.isEmpty()) paramError("金额不能为空", "amount")
        return try {
            BigDecimal(trimmed).setScale(SCALE, RoundingMode.HALF_UP)
        } catch (e: NumberFormatException) {
            paramError("金额格式不正确: $value", "amount")
        }
    }

    /** 宽松解析（用于内部配置读取），非法时返回 fallback。 */
    fun parseOrElse(value: String?, fallback: BigDecimal = ZERO): BigDecimal =
        runCatching { of(value ?: "") }.getOrDefault(fallback)

    fun format(value: BigDecimal?): String = (value ?: ZERO).setScale(SCALE, RoundingMode.HALF_UP).toPlainString()

    fun multiply(unitPrice: BigDecimal, quantity: Int): BigDecimal =
        unitPrice.multiply(BigDecimal(quantity)).setScale(SCALE, RoundingMode.HALF_UP)

    fun sum(values: Iterable<BigDecimal>): BigDecimal =
        values.fold(ZERO) { acc, v -> acc.add(v) }.setScale(SCALE, RoundingMode.HALF_UP)

    fun isZero(value: BigDecimal): Boolean = value.compareTo(BigDecimal.ZERO) == 0

    fun positiveOrZero(value: BigDecimal?): BigDecimal {
        val v = (value ?: BigDecimal.ZERO).setScale(SCALE, RoundingMode.HALF_UP)
        return if (v.signum() < 0) ZERO else v
    }

    /**
     * 按权重把总金额分摊到若干项，保证分摊之和严格等于 total（分毫不差）。
     * 算法：按分（cent）计算每项向下取整份额，剩余的分逐一分配给权重最大的项（按 key 升序打破并列）。
     */
    fun allocate(total: BigDecimal, weights: Map<String, BigDecimal>): Map<String, BigDecimal> {
        if (weights.isEmpty()) return emptyMap()
        val totalCents = total.setScale(SCALE, RoundingMode.HALF_UP).movePointRight(SCALE).toBigIntegerExact()
        if (totalCents.signum() <= 0) return weights.keys.associateWith { ZERO }

        val positiveWeights = weights.mapValues { (_, w) -> if (w.signum() > 0) w else BigDecimal.ZERO }
        val weightSum = positiveWeights.values.fold(BigDecimal.ZERO) { acc, v -> acc.add(v) }
        if (weightSum.signum() <= 0) {
            // 无有效权重时全部给字典序第一项，确保总和守恒
            val first = weights.keys.sorted().first()
            return weights.keys.associateWith { key -> if (key == first) Money.of(total) else ZERO }
        }

        val baseCents = LinkedHashMap<String, BigInteger>()
        var allocated = BigInteger.ZERO
        val totalCentsDec = BigDecimal(totalCents)
        for ((key, weight) in positiveWeights) {
            val cents = totalCentsDec.multiply(weight).divide(weightSum, 0, RoundingMode.DOWN).toBigIntegerExact()
            baseCents[key] = cents
            allocated = allocated.add(cents)
        }

        var remainder = totalCents.subtract(allocated).toInt()
        if (remainder > 0) {
            val ordered = positiveWeights.entries
                .sortedWith(compareByDescending<Map.Entry<String, BigDecimal>> { it.value }.thenBy { it.key })
            var idx = 0
            while (remainder > 0) {
                val key = ordered[idx % ordered.size].key
                baseCents[key] = baseCents[key]!!.add(BigInteger.ONE)
                remainder--
                idx++
            }
        }

        return weights.keys.associateWith { key ->
            val cents = baseCents[key] ?: BigInteger.ZERO
            BigDecimal(cents).divide(HUNDRED, SCALE, RoundingMode.UNNECESSARY)
        }
    }
}
