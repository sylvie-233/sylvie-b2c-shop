package com.sylvie.shop.client.account.domain

import com.sylvie.shop.client.contract.model.AddressDto
import com.sylvie.shop.client.contract.model.CouponRecordDto
import com.sylvie.shop.client.contract.model.MemberProfileDto
import com.sylvie.shop.client.core.model.AddressText
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.order.api.OrderCounts

data class MineSummary(
    val orderCounts: OrderCounts? = null,
    val unreadMessages: Int = 0,
    val availableCoupons: Int = 0,
    val favoritesCount: Long = 0L,
    val footprintsCount: Long = 0L,
)

data class CouponCardUi(
    val id: Long,
    val couponId: Long,
    val name: String,
    val type: Int,
    val typeLabel: String,
    val valueText: String,
    val thresholdText: String,
    val scopeText: String,
    val validText: String,
    val status: Int,
    val statusLabel: String,
    val orderNo: String,
    val discountRate: String,
    val amount: String,
    val minAmount: String,
)

object AccountLabels {
    fun couponType(type: Int): String = when (type) {
        0 -> "满减券"
        1 -> "折扣券"
        2 -> "新人券"
        else -> "优惠券"
    }

    fun couponStatus(status: Int): String = when (status) {
        0 -> "未使用"
        1 -> "已使用"
        2 -> "已过期"
        3 -> "已作废"
        else -> "未知"
    }

    fun pointsType(type: Int, serverText: String): String = serverText.ifBlank {
        when (type) {
            0 -> "下单赠送"
            1 -> "消费抵扣"
            2 -> "退款扣回"
            3 -> "后台调整"
            4 -> "积分过期"
            else -> "积分变动"
        }
    }

    fun messageType(type: Int): String = when (type) {
        0 -> "系统"
        1 -> "订单"
        2 -> "营销"
        else -> "通知"
    }

    fun gender(gender: Int): String = when (gender) {
        1 -> "男"
        2 -> "女"
        else -> "保密"
    }

    fun formatCouponAmount(amount: String): String {
        val cents = Money.parseCents(amount)
        return if (cents % 100 == 0L) "¥${cents / 100}" else Money.formatCents(cents, symbol = true)
    }

    fun couponValidText(record: CouponRecordDto): String {
        val end = TimeUtils.formatDate(record.validEndAt, "")
        return when {
            record.validStartAt.isNotBlank() && end.isNotBlank() -> "有效期 ${TimeUtils.formatDate(record.validStartAt)} 至 $end"
            end.isNotBlank() -> "有效期至 $end"
            else -> "长期有效"
        }
    }

    fun addressRegion(address: AddressDto): String = AddressText.region(address.province, address.city, address.district)
}

object CouponUiMapper {
    fun fromRecord(record: CouponRecordDto): CouponCardUi {
        val valueText = when (record.couponType) {
            1 -> Money.formatDiscount(record.discountRate) ?: "${record.discountRate}"
            else -> AccountLabels.formatCouponAmount(record.amount)
        }
        val minCents = Money.parseCents(record.minAmount)
        val thresholdText = if (minCents > 0) "满 ${Money.formatCents(minCents, symbol = true)} 可用" else "无门槛"
        return CouponCardUi(
            id = record.id,
            couponId = record.couponId,
            name = record.couponName,
            type = record.couponType,
            typeLabel = AccountLabels.couponType(record.couponType),
            valueText = valueText,
            thresholdText = thresholdText,
            scopeText = record.scopeText.ifBlank { "全场通用" },
            validText = AccountLabels.couponValidText(record),
            status = record.status,
            statusLabel = AccountLabels.couponStatus(record.status),
            orderNo = record.orderNo,
            discountRate = record.discountRate,
            amount = record.amount,
            minAmount = record.minAmount,
        )
    }
}

/** 当前登录会员展示辅助。 */
fun MemberProfileDto.displayName(): String = nickname.ifBlank { "会员" }

fun MemberProfileDto.maskedMobileOrRaw(): String = maskedMobile.ifBlank { mobile }
