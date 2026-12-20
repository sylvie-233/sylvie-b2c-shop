package com.sylvie.shop.client.order.ui

/** Koin 参数对象（避免多个可空原始参数歧义）。 */
data class AfterSaleApplyArgs(
    val orderNo: String,
    val orderItemId: Long? = null,
)

data class ReviewCreateArgs(
    val orderNo: String,
    val orderItemId: Long? = null,
)
