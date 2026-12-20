package com.sylvie.shop.client.order.ui

/** Koin 参数对象（避免多个可空原始参数歧义；parametersOf 会丢弃 null，可空状态必须包在对象中）。 */
data class OrderListArgs(
    val initialStatus: Int? = null,
)

data class AfterSaleListArgs(
    val initialStatus: Int? = null,
)

data class AfterSaleApplyArgs(
    val orderNo: String,
    val orderItemId: Long? = null,
)

data class ReviewCreateArgs(
    val orderNo: String,
    val orderItemId: Long? = null,
)
