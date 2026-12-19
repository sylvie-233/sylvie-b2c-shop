package com.sylvie.shop.report.application

import kotlinx.serialization.Serializable

// ==================== 核心看板 ====================

@Serializable
data class DashboardRangeDto(
    val startDate: String = "",
    val endDate: String = "",
    val days: Int = 0,
)

@Serializable
data class DashboardMetricsDto(
    val gmv: String = "0.00",
    val netSales: String = "0.00",
    val orderCount: Int = 0,
    val paidOrderCount: Int = 0,
    val avgOrderAmount: String = "0.00",
    val refundRate: String = "0.00",
    val pendingDeliverCount: Int = 0,
    val lowStockCount: Int = 0,
    val pendingAfterSaleCount: Int = 0,
    val productUv: Int = 0,
    val orderConversionRate: String = "0.00",
    val payConversionRate: String = "0.00",
)

@Serializable
data class DashboardCompareDto(
    val gmvRate: String = "0.00",
    val orderCountRate: String = "0.00",
    val paidOrderCountRate: String = "0.00",
    val avgOrderAmountRate: String = "0.00",
)

@Serializable
data class DashboardTrendPointDto(
    val date: String = "",
    val gmv: String = "0.00",
    val orderCount: Int = 0,
    val paidOrderCount: Int = 0,
    val refundAmount: String = "0.00",
)

@Serializable
data class DashboardTopProductDto(
    val productId: Long = 0,
    val productName: String = "",
    val imageUrl: String = "",
    val salesQty: Int = 0,
    val gmv: String = "0.00",
)

@Serializable
data class DashboardRecentOrderDto(
    val orderNo: String = "",
    val payAmount: String = "0.00",
    val orderStatus: Int = 0,
    val createdAt: String = "",
    val userId: Long = 0,
)

@Serializable
data class DashboardDto(
    val range: DashboardRangeDto = DashboardRangeDto(),
    val metrics: DashboardMetricsDto = DashboardMetricsDto(),
    val compare: DashboardCompareDto = DashboardCompareDto(),
    val trend: List<DashboardTrendPointDto> = emptyList(),
    val topProducts: List<DashboardTopProductDto> = emptyList(),
    val orderStatusCounts: Map<String, Int> = emptyMap(),
    val recentOrders: List<DashboardRecentOrderDto> = emptyList(),
)

// ==================== 商品排行 ====================

@Serializable
data class ProductRankDto(
    val rank: Int = 0,
    val productId: Long = 0,
    val productName: String = "",
    val imageUrl: String = "",
    val categoryId: Long = 0,
    val salesQty: Int = 0,
    val gmv: String = "0.00",
    val orderCount: Int = 0,
    val refundQty: Int = 0,
    val refundAmount: String = "0.00",
)

// ==================== 库存报表 ====================

@Serializable
data class SlowMovingSkuDto(
    val skuId: Long = 0,
    val productId: Long = 0,
    val productName: String = "",
    val skuName: String = "",
    val skuCode: String = "",
    val stock: Int = 0,
    val stockValue: String = "0.00",
    val salesQty90d: Int = 0,
)

@Serializable
data class InventoryReportDto(
    val skuCount: Int = 0,
    val totalStock: Int = 0,
    val totalStockValue: String = "0.00",
    val lowStockCount: Int = 0,
    val slowMovingCount: Int = 0,
    val turnoverDays: String = "0.0",
    val slowMoving: List<SlowMovingSkuDto> = emptyList(),
)

// ==================== 活动效果 ====================

@Serializable
data class ActivityEffectDto(
    val activityId: Long = 0,
    val activityNo: String = "",
    val name: String = "",
    val type: Int = 0,
    val status: Int = 0,
    val startAt: String = "",
    val endAt: String = "",
    val exposure: Long = 0,
    val click: Long = 0,
    val orderCount: Int = 0,
    val gmv: String = "0.00",
    val discountAmount: String = "0.00",
    val roi: String = "0.00",
)

// ==================== 财务日/月汇总 ====================

@Serializable
data class FinanceSummaryTotalsDto(
    val orderCount: Int = 0,
    val paidOrderCount: Int = 0,
    val payAmount: String = "0.00",
    val refundAmount: String = "0.00",
    val netAmount: String = "0.00",
    val feeAmount: String = "0.00",
    val cancelCount: Int = 0,
    val avgOrderAmount: String = "0.00",
)

@Serializable
data class FinanceSummaryRowDto(
    val date: String = "",
    val orderCount: Int = 0,
    val paidOrderCount: Int = 0,
    val payAmount: String = "0.00",
    val refundAmount: String = "0.00",
    val netAmount: String = "0.00",
    val feeAmount: String = "0.00",
    val cancelCount: Int = 0,
    val avgOrderAmount: String = "0.00",
)

@Serializable
data class FinanceSummaryDto(
    val startDate: String = "",
    val endDate: String = "",
    val totals: FinanceSummaryTotalsDto = FinanceSummaryTotalsDto(),
    val rows: List<FinanceSummaryRowDto> = emptyList(),
)
