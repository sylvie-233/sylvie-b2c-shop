package com.sylvie.shop.member.api.spi

/** 会员规则标签计算端口（consumer-side SPI）：由 app 装配层结合订单只读数据实现，member 消费。 */
interface MemberTagRulePort {
    /** 从候选会员中筛选符合规则的会员：ruleType=1 表示近 ruleDays 天未下单。 */
    fun filterMemberIdsByRule(ruleType: Int, ruleDays: Int, candidateIds: List<Long>): List<Long>
}
