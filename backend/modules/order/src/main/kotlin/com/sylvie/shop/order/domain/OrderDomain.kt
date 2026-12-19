package com.sylvie.shop.order.domain

import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import java.math.BigDecimal
import java.math.RoundingMode

/** 订单状态机常量（与 SCHEMA_TABLES 注释保持一致）。 */
object OrderStatus {
    const val PENDING_PAY = 0
    const val PENDING_SHIP = 1
    const val PENDING_RECEIVE = 2
    const val COMPLETED = 3
    const val CANCELLED = 4
    const val AFTER_SALE = 5

    fun text(status: Int): String = when (status) {
        PENDING_PAY -> "待付款"
        PENDING_SHIP -> "待发货"
        PENDING_RECEIVE -> "待收货"
        COMPLETED -> "已完成"
        CANCELLED -> "已取消"
        AFTER_SALE -> "售后中"
        else -> "未知状态"
    }
}

object PayStatus {
    const val UNPAID = 0
    const val PAID = 1
    const val REFUNDED = 2
    const val PARTIAL_REFUNDED = 3

    fun text(status: Int): String = when (status) {
        UNPAID -> "未支付"
        PAID -> "已支付"
        REFUNDED -> "已退款"
        PARTIAL_REFUNDED -> "部分退款"
        else -> "未知状态"
    }
}

object DeliveryStatus {
    const val UNSHIPPED = 0
    const val SHIPPED = 1
    const val RECEIVED = 2
}

object OperatorTypes {
    const val USER = 0
    const val ADMIN = 1
    const val SYSTEM = 2
}

fun payMethodText(method: Int): String = when (method) {
    1 -> "微信"
    2 -> "支付宝"
    else -> "未选择"
}

/** 小数比率展示（去除尾部 0，避免科学计数法）。 */
fun formatRate(value: BigDecimal): String {
    val plain = value.setScale(6, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
    return if (plain == "-0") "0" else plain
}

/** 规格值 KV 与数据库 JSON 字符串互转。 */
fun parseSpecValues(json: String?): Map<String, String> {
    if (json.isNullOrBlank()) return emptyMap()
    return runCatching { ShopJson.decodeFromString<Map<String, String>>(json) }.getOrDefault(emptyMap())
}

fun encodeSpecValues(values: Map<String, String>): String {
    if (values.isEmpty()) return "{}"
    return runCatching { ShopJson.encodeToString(values) }.getOrDefault("{}")
}

/**
 * 运费计算：满额免基础运费；否则首重 + 续重（不足 1kg 按 1kg）；
 * 收货省份命中偏远地区时加收偏远附加费。
 */
fun calculateFreight(
    goodsAmount: BigDecimal,
    totalWeight: BigDecimal,
    receiverProvince: String?,
    freeThreshold: BigDecimal,
    baseFee: BigDecimal,
    baseWeightKg: BigDecimal,
    extraPerKg: BigDecimal,
    remoteProvinces: List<String>,
    remoteSurcharge: BigDecimal,
): BigDecimal {
    if (goodsAmount.signum() <= 0) return Money.ZERO
    var fee = Money.ZERO
    if (goodsAmount < freeThreshold) {
        val extraWeight = totalWeight.subtract(baseWeightKg).max(BigDecimal.ZERO)
        val extraUnits = if (extraWeight.signum() > 0) extraWeight.setScale(0, RoundingMode.CEILING) else BigDecimal.ZERO
        fee = baseFee.add(extraPerKg.multiply(extraUnits))
    }
    val province = receiverProvince?.trim().orEmpty()
    val isRemote = province.isNotEmpty() && remoteProvinces.any { it.isNotBlank() && province.contains(it.trim()) }
    if (isRemote) fee = fee.add(remoteSurcharge)
    return Money.of(fee.max(BigDecimal.ZERO))
}

/** 可抵扣积分上限：min(goodsAmount * rate, goodsAmount - couponDiscount) 折算积分后向下取整。 */
fun maxDeductPoints(goodsAmount: BigDecimal, couponDiscount: BigDecimal, deductRate: BigDecimal, pointsPerYuan: Int): Int {
    if (pointsPerYuan <= 0) return 0
    val remaining = goodsAmount.subtract(couponDiscount).max(BigDecimal.ZERO)
    val limitAmount = goodsAmount.multiply(deductRate).min(remaining).max(BigDecimal.ZERO)
    if (limitAmount.signum() <= 0) return 0
    val points = limitAmount.multiply(BigDecimal(pointsPerYuan)).setScale(0, RoundingMode.FLOOR)
    return points.min(BigDecimal(Int.MAX_VALUE)).toInt()
}

/** 积分折算抵扣金额（保留 2 位 HALF_UP）。 */
fun pointsToAmount(points: Int, pointsPerYuan: Int): BigDecimal {
    if (points <= 0 || pointsPerYuan <= 0) return Money.ZERO
    return Money.of(BigDecimal(points).divide(BigDecimal(pointsPerYuan), 6, RoundingMode.HALF_UP))
}

/** 订单项的活动优惠：仅当成交价确由活动价决定时计入活动优惠。 */
fun itemActivityDiscount(originalPrice: BigDecimal, price: BigDecimal, quantity: Int, activityId: Long, activityPrice: BigDecimal): BigDecimal {
    if (activityId <= 0L || activityPrice.signum() <= 0) return Money.ZERO
    if (price.compareTo(activityPrice) != 0) return Money.ZERO
    val diff = originalPrice.subtract(price)
    if (diff.signum() <= 0) return Money.ZERO
    return Money.of(diff.multiply(BigDecimal(quantity)))
}

/** 订单项活动+会员总折扣（不含券与积分）。 */
fun itemBaseDiscount(originalPrice: BigDecimal, price: BigDecimal, quantity: Int): BigDecimal {
    val diff = originalPrice.subtract(price)
    if (diff.signum() <= 0) return Money.ZERO
    return Money.of(diff.multiply(BigDecimal(quantity)))
}
