package com.sylvie.shop.aftersale.api

import kotlinx.serialization.Serializable

// ===== 售后事件载荷（Outbox 跨模块事件，强类型 DTO） =====

@Serializable
data class AfterSaleCreatedEvent(
    val afterSaleNo: String,
    val orderNo: String,
    val userId: Long,
    val type: Int,
    val status: Int = 0,
)

@Serializable
data class AfterSaleUpdatedEvent(
    val afterSaleNo: String,
    val orderNo: String,
    val userId: Long,
    val type: Int,
    val status: Int,
    val statusText: String = "",
    val reason: String = "",
)
