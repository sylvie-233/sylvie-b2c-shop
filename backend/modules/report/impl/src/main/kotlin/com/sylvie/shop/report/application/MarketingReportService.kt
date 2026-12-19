package com.sylvie.shop.report.application

import com.sylvie.shop.marketing.api.MarketingAdminQuery
import com.sylvie.shop.marketing.api.MarketingStatQuery
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal

/**
 * 活动效果统计：
 * - 活动列表来自 MarketingAdminQuery.listActivityBriefs；
 * - 曝光/点击来自 MarketingStatQuery.getActivityStats（日期含首尾）；
 * - 订单指标按订单项 activityId 聚合：下单量取 distinct orderId，GMV 取 goodsAmount，
 *   优惠金额 = Σ (originalPrice - price) * quantity，ROI = GMV / 优惠金额。
 */
class MarketingReportService(
    private val marketingAdminQuery: MarketingAdminQuery,
    private val marketingStatQuery: MarketingStatQuery,
    private val orderReportApi: OrderReportApi,
) {

    suspend fun stats(startDateRaw: String?, endDateRaw: String?): List<ActivityEffectDto> =
        withContext(Dispatchers.IO) {
            val range = resolveRange(startDateRaw, endDateRaw, defaultDays = DEFAULT_RANGE_DAYS)
            val activities = marketingAdminQuery.listActivityBriefs()
            if (activities.isEmpty()) return@withContext emptyList()

            val statMap = marketingStatQuery.getActivityStats(range.startDate, range.endDate)

            val paidOrders = orderReportApi.findPaidOrders(range.start, range.end)
            val items = if (paidOrders.isEmpty()) {
                emptyList()
            } else {
                orderReportApi.findOrderItemsByOrderIds(paidOrders.map { it.id })
            }

            val metrics = HashMap<Long, ActivityAgg>()
            items.forEach { item ->
                val activityId = item.activityId ?: return@forEach
                if (activityId <= 0) return@forEach
                val agg = metrics.getOrPut(activityId) { ActivityAgg() }
                agg.orderIds.add(item.orderId)
                agg.gmv = agg.gmv.add(item.goodsAmount)
                val lineDiscount = item.originalPrice.subtract(item.price).multiply(BigDecimal(item.quantity))
                agg.discountAmount = agg.discountAmount.add(lineDiscount)
            }

            activities.map { activity ->
                val stat = statMap[activity.id]
                val agg = metrics[activity.id]
                val gmv = agg?.gmv ?: Money.ZERO
                val discount = agg?.discountAmount ?: Money.ZERO
                ActivityEffectDto(
                    activityId = activity.id,
                    activityNo = activity.activityNo,
                    name = activity.name,
                    type = activity.type,
                    status = activity.status,
                    startAt = TimeUtils.formatIsoRequired(activity.startAt),
                    endAt = TimeUtils.formatIsoRequired(activity.endAt),
                    exposure = stat?.exposureCount ?: 0L,
                    click = stat?.clickCount ?: 0L,
                    orderCount = agg?.orderIds?.size ?: 0,
                    gmv = Money.format(gmv),
                    discountAmount = Money.format(discount),
                    roi = ratioText(gmv, discount),
                )
            }
        }

    private class ActivityAgg {
        val orderIds: MutableSet<Long> = HashSet()
        var gmv: BigDecimal = Money.ZERO
        var discountAmount: BigDecimal = Money.ZERO
    }
}
