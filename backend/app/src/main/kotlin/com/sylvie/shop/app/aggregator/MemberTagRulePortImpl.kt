package com.sylvie.shop.app.aggregator

import com.sylvie.shop.member.api.spi.MemberTagRulePort
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.platform.common.TimeUtils

/** 规则标签计算：结合订单数据判断会员近 N 天是否有下单记录。 */
class MemberTagRulePortImpl(
    private val orderReportApi: OrderReportApi,
) : MemberTagRulePort {
    override fun filterMemberIdsByRule(ruleType: Int, ruleDays: Int, candidateIds: List<Long>): List<Long> {
        if (ruleType != 1 || ruleDays <= 0 || candidateIds.isEmpty()) return emptyList()
        val since = TimeUtils.now().minusDays(ruleDays.toLong())
        val recentOrderUserIds = orderReportApi.findOrders(since, null)
            .map { it.userId }
            .toSet()
        return candidateIds.filter { it !in recentOrderUserIds }
    }
}
