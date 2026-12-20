package com.sylvie.shop.client.order.api

import com.sylvie.shop.client.core.result.AppResult

/** 会员中心订单角标数据（对应 `GET /api/portal/orders/counts`）。 */
data class OrderCounts(
    val pendingPay: Int = 0,
    val pendingDeliver: Int = 0,
    val pendingReceive: Int = 0,
    val completed: Int = 0,
    val cancelled: Int = 0,
    val afterSale: Int = 0,
) {
    /** status 为 null（全部）返回 null；5 售后中统一显示 [afterSale]。 */
    fun countFor(status: Int?): Int? = when (status) {
        null -> null
        0 -> pendingPay
        1 -> pendingDeliver
        2 -> pendingReceive
        3 -> completed
        4 -> cancelled
        5 -> afterSale
        else -> 0
    }
}

/**
 * 订单统计跨模块契约（account 的「我的」页使用，order-impl 实现）。
 * 登录态下请求失败返回 Failure，调用方保留旧值并静默降级。
 */
interface OrderCountsProvider {
    suspend fun loadCounts(): AppResult<OrderCounts>
}
