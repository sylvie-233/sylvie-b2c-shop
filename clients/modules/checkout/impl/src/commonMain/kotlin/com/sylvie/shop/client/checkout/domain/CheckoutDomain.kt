package com.sylvie.shop.client.checkout.domain

import com.sylvie.shop.client.contract.model.CouponOption
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.PreviewResponse
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.time.TimeUtils

data class CheckoutArgs(
    val cartItemIds: List<Long> = emptyList(),
    val skuId: Long? = null,
    val quantity: Int = 1,
)

object CheckoutLabels {
    fun couponType(type: Int): String = when (type) {
        0 -> "满减券"
        1 -> "折扣券"
        2 -> "新人券"
        else -> "优惠券"
    }

    fun couponValue(coupon: CouponOption): String = when (coupon.couponType) {
        1 -> Money.formatDiscount(coupon.discountRate) ?: coupon.discountRate
        else -> {
            val cents = Money.parseCents(coupon.amount)
            if (cents % 100 == 0L) "¥${cents / 100}" else Money.formatCents(cents, symbol = true)
        }
    }

    fun couponThreshold(coupon: CouponOption): String {
        val cents = Money.parseCents(coupon.minAmount)
        return if (cents > 0L) "满 ${Money.formatCents(cents, symbol = true)} 可用" else "无门槛"
    }

    fun couponValid(coupon: CouponOption): String =
        coupon.validEndAt?.let { "有效期至 ${TimeUtils.formatDate(it)}" } ?: "有效期以券面为准"

    fun couponBenefit(coupon: CouponOption): String =
        if (coupon.applicable && Money.parseCents(coupon.discountAmount) > 0L) {
            "预计省 ${Money.format(coupon.discountAmount, symbol = true)}"
        } else ""

    fun couponScope(type: Int): String = when (type) {
        0 -> "全场通用"
        1 -> "指定类目可用"
        2 -> "指定商品可用"
        else -> "以券面说明为准"
    }

    fun paymentChannel(channel: Int): String = when (channel) {
        1 -> "微信支付"
        2 -> "支付宝"
        else -> "在线支付"
    }

    fun paymentStatus(status: Int): String = when (status) {
        0 -> "待支付"
        1 -> "支付成功"
        2 -> "已关闭"
        3 -> "已退款"
        4 -> "部分退款"
        else -> "未知状态"
    }

    fun isOrderNotFound(error: AppError): Boolean =
        error is AppError.Api && (error.httpStatus == 404 || error.code == 40001 || error.code == 40005)

    fun isCartEmptyError(error: AppError): Boolean =
        error is AppError.Api && error.code == 40010
}

object CheckoutMath {
    /** 活动/会员额外优惠 = 总优惠 - 优惠券 - 积分，负值截为 0。 */
    fun extraDiscountCents(preview: PreviewResponse): Long =
        (Money.parseCents(preview.discountAmount) - Money.parseCents(preview.couponAmount) - Money.parseCents(preview.pointAmount)).coerceAtLeast(0L)

    fun extraDiscountCents(order: OrderDetailDto): Long =
        (Money.parseCents(order.discountAmount) - Money.parseCents(order.couponAmount) - Money.parseCents(order.pointAmount)).coerceAtLeast(0L)

    fun totalQuantity(preview: PreviewResponse): Int = preview.items.sumOf { it.quantity }
}
