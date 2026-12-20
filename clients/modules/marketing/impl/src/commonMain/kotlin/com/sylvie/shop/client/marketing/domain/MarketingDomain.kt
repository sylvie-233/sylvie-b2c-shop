package com.sylvie.shop.client.marketing.domain

import com.sylvie.shop.client.contract.model.ActivityDto
import com.sylvie.shop.client.contract.model.ActivityItemDto
import com.sylvie.shop.client.contract.model.CouponAvailableDto
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.time.TimeUtils
import kotlinx.datetime.Instant

object MarketingLabels {
    fun couponType(type: Int): String = when (type) {
        0 -> "满减券"
        1 -> "折扣券"
        2 -> "新人券"
        else -> "优惠券"
    }

    fun activityType(type: Int): String = when (type) {
        0 -> "限时折扣"
        1 -> "满减活动"
        2 -> "满赠活动"
        3 -> "限时秒杀"
        4 -> "新人专享"
        else -> "营销活动"
    }

    fun couponValue(coupon: CouponAvailableDto): String = when (coupon.type) {
        1 -> Money.formatDiscount(coupon.discountRate) ?: coupon.discountRate
        else -> {
            val cents = Money.parseCents(coupon.amount)
            if (cents % 100 == 0L) "¥${cents / 100}" else Money.formatCents(cents, symbol = true)
        }
    }

    fun couponThreshold(coupon: CouponAvailableDto): String {
        val cents = Money.parseCents(coupon.minAmount)
        return if (cents > 0L) "满 ${Money.formatCents(cents, symbol = true)} 可用" else "无门槛"
    }

    fun couponValid(coupon: CouponAvailableDto): String {
        if (coupon.validType == 1) {
            return if (coupon.validDays > 0) "领取后 ${coupon.validDays} 天内有效" else "领取后立即生效"
        }
        val start = TimeUtils.formatDate(coupon.startAt, "")
        val end = TimeUtils.formatDate(coupon.endAt, "")
        return when {
            start.isNotBlank() && end.isNotBlank() -> "有效期 $start 至 $end"
            end.isNotBlank() -> "有效期至 $end"
            start.isNotBlank() -> "$start 起生效"
            else -> "长期有效"
        }
    }

    fun couponScope(coupon: CouponAvailableDto): String = coupon.scopeText.ifBlank { "全场通用" }
}

data class CouponAvailableUi(
    val coupon: CouponAvailableDto,
    val soldOut: Boolean,
    val reachedLimit: Boolean,
    val claimable: Boolean,
    val buttonText: String,
    val progress: Float?,
    val progressText: String?,
)

object MarketingMapper {
    fun toCouponUi(coupon: CouponAvailableDto): CouponAvailableUi {
        val limit = coupon.perUserLimit.coerceAtLeast(1)
        val soldOut = coupon.totalCount > 0 && coupon.receivedCount >= coupon.totalCount
        val reachedLimit = coupon.claimedCount >= limit
        val claimable = coupon.canClaim && !soldOut && !reachedLimit
        val buttonText = when {
            soldOut -> "已领完"
            reachedLimit -> "已领取"
            coupon.claimedCount > 0 -> "继续领取"
            else -> "立即领取"
        }
        val progress: Float? = if (coupon.totalCount > 0) {
            (coupon.receivedCount.toFloat() / coupon.totalCount.toFloat()).coerceIn(0f, 1f)
        } else null
        val progressText: String? = if (coupon.totalCount > 0) {
            "已领 ${coupon.receivedCount} / ${coupon.totalCount}"
        } else if (coupon.receivedCount > 0) {
            "已领 ${coupon.receivedCount} 张"
        } else null
        return CouponAvailableUi(
            coupon = coupon,
            soldOut = soldOut,
            reachedLimit = reachedLimit,
            claimable = claimable,
            buttonText = buttonText,
            progress = progress,
            progressText = progressText,
        )
    }
}

enum class ActivityTimeState { UPCOMING, ONGOING, ENDED }

object ActivityRules {
    fun state(activity: ActivityDto, now: Instant = TimeUtils.now()): ActivityTimeState {
        val start = TimeUtils.parse(activity.startAt)
        val end = TimeUtils.parse(activity.endAt)
        return when {
            start != null && now < start -> ActivityTimeState.UPCOMING
            end != null && now >= end -> ActivityTimeState.ENDED
            else -> ActivityTimeState.ONGOING
        }
    }

    fun stateLabel(state: ActivityTimeState): String = when (state) {
        ActivityTimeState.UPCOMING -> "即将开始"
        ActivityTimeState.ONGOING -> "进行中"
        ActivityTimeState.ENDED -> "已结束"
    }

    fun itemSoldOut(item: ActivityItemDto): Boolean =
        item.skuStatus != 1 || (item.activityStock > 0 && item.stockAvailable <= 0)

    fun stockText(item: ActivityItemDto): String = when {
        item.skuStatus != 1 -> "已下架"
        item.activityStock == 0 -> "不限库存"
        item.stockAvailable <= 0 -> "已售罄"
        else -> "剩余 ${item.stockAvailable} 件"
    }

    fun progress(item: ActivityItemDto): Pair<Float, String>? {
        if (item.activityStock <= 0) return null
        val sold = item.soldCount.coerceAtLeast(0)
        val remain = item.stockAvailable.coerceAtLeast(0)
        val total = sold + remain
        if (total <= 0) return null
        val fraction = (sold.toFloat() / total.toFloat()).coerceIn(0f, 1f)
        return fraction to "已抢 $sold 件"
    }

    fun canBuy(item: ActivityItemDto, state: ActivityTimeState): Boolean =
        state == ActivityTimeState.ONGOING && !itemSoldOut(item)

    fun buyButtonText(item: ActivityItemDto, state: ActivityTimeState, activityType: Int): String = when {
        state == ActivityTimeState.UPCOMING -> "即将开始"
        state == ActivityTimeState.ENDED -> "已结束"
        itemSoldOut(item) -> if (item.skuStatus != 1) "已下架" else "已售罄"
        activityType == 3 -> "立即抢购"
        else -> "立即购买"
    }
}
