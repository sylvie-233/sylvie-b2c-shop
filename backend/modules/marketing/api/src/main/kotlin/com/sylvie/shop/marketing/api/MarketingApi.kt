package com.sylvie.shop.marketing.api

import com.sylvie.shop.product.api.PricingRules
import com.sylvie.shop.product.api.SkuActivityOffer
import java.math.BigDecimal
import java.time.LocalDateTime

data class CouponRecordSnapshot(
    val id: Long,
    val recordNo: String,
    val couponId: Long,
    val userId: Long,
    val couponName: String,
    val couponType: Int,             // 0满减 1折扣 2新人
    val amount: BigDecimal,          // 满减/新人券面额
    val discountRate: BigDecimal,    // 折扣券折扣率，如 0.850000
    val maxDiscountAmount: BigDecimal,
    val minAmount: BigDecimal,       // 使用门槛（按商品小计）
    val scopeType: Int,              // 0全场 1类目 2指定商品
    val scopeIds: List<Long>,
    val status: Int,                 // 0未使用 1已使用 2已过期 3已作废
    val validStartAt: LocalDateTime,
    val validEndAt: LocalDateTime,
)

/** 结算行：由 order 从 product.api 的 SkuSnapshot 组装，marketing 只负责活动/优惠券规则。 */
data class CheckoutLine(
    val lineKey: String,
    val skuId: Long,
    val productId: Long,
    val categoryId: Long,
    val originalUnitPrice: BigDecimal,
    val memberPrice: BigDecimal,
    val activityPrice: BigDecimal?,
    val activityId: Long?,
    val quantity: Int,
) {
    val unitPrice: BigDecimal
        get() = PricingRules.effectiveUnitPrice(originalUnitPrice, memberPrice, activityPrice)

    val lineAmount: BigDecimal
        get() = unitPrice.multiply(BigDecimal(quantity)).setScale(2, java.math.RoundingMode.HALF_UP)

    val activityDiscount: BigDecimal
        get() {
            val base = PricingRules.effectiveUnitPrice(originalUnitPrice, memberPrice, null)
            val diff = base.subtract(unitPrice)
            return if (diff.signum() > 0) diff.multiply(BigDecimal(quantity)).setScale(2, java.math.RoundingMode.HALF_UP) else BigDecimal("0.00")
        }

    val memberDiscount: BigDecimal
        get() {
            val p = originalUnitPrice.subtract(unitPrice)
            val d = if (p.signum() > 0) p.multiply(BigDecimal(quantity)).setScale(2, java.math.RoundingMode.HALF_UP) else BigDecimal("0.00")
            return d.subtract(activityDiscount).coerceAtLeast(BigDecimal("0.00"))
        }
}

data class CouponAllocation(
    val discountAmount: BigDecimal,
    val allocatedByLine: Map<String, BigDecimal>,
)

data class ActivityReserveItem(
    val activityId: Long,
    val skuId: Long,
    val quantity: Int,
)

/** 营销对外端口：优惠券校验/核销/回退 + 活动库存预占/确认/释放 + 活动报价端口实现。 */
interface MarketingQuery {
    fun getUsableCoupons(userId: Long, goodsAmount: BigDecimal, lines: List<CheckoutLine>): List<CouponRecordSnapshot>
    fun calculateCoupon(userId: Long, couponRecordId: Long, goodsAmount: BigDecimal, lines: List<CheckoutLine>): CouponAllocation

    /** 核销：仅未使用且未过期可用；成功返回 true。 */
    fun useCoupon(couponRecordId: Long, userId: Long, orderNo: String): Boolean

    /** 取消/关单退回优惠券。 */
    fun restoreCoupon(couponRecordId: Long, userId: Long, orderNo: String)

    /** 获取单个 SKU 当前最优活动报价（product 的 ActivityOfferPort 由 marketing 实现）。 */
    fun getOffer(skuId: Long): SkuActivityOffer?

    fun reserveActivityStock(orderNo: String, items: List<ActivityReserveItem>): Boolean
    fun confirmActivityStock(orderNo: String): Boolean
    fun releaseActivityStock(orderNo: String): Boolean
}

/** 活动基础信息（report 统计活动效果用）。 */
data class ActivityBrief(
    val id: Long,
    val activityNo: String,
    val name: String,
    val type: Int,
    val status: Int,
    val startAt: LocalDateTime,
    val endAt: LocalDateTime,
)

interface MarketingAdminQuery {
    fun listActivityBriefs(): List<ActivityBrief>
}

/** 活动曝光/点击计数（Redis 按日计数，report 汇总用）。 */
data class ActivityStatSnapshot(
    val activityId: Long,
    val exposureCount: Long,
    val clickCount: Long,
)

interface MarketingStatQuery {
    fun getActivityStats(startDate: java.time.LocalDate, endDate: java.time.LocalDate): Map<Long, ActivityStatSnapshot>
}
