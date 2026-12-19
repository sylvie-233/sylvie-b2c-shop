package com.sylvie.shop.aftersale.application

import com.sylvie.shop.order.api.OrderItemSnapshot
import com.sylvie.shop.order.api.OrderSnapshot
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.mq.EventPayloads
import kotlinx.serialization.Serializable
import java.math.BigDecimal
import java.time.LocalDateTime

// ===== 状态 / 类型 / 操作方常量 =====

internal object AfterSaleStatus {
    const val PENDING = 0
    const val WAITING_RETURN = 1
    const val WAITING_RECEIVE = 2
    const val REFUNDING = 3
    const val EXCHANGE_PENDING = 4
    const val COMPLETED = 5
    const val REJECTED = 6
    const val CLOSED = 7

    val ACTIVE_STATUSES: List<Short> = listOf(0.toShort(), 1.toShort(), 2.toShort(), 3.toShort(), 4.toShort())

    fun text(status: Int): String = when (status) {
        PENDING -> "待审核"
        WAITING_RETURN -> "待寄回"
        WAITING_RECEIVE -> "待收货"
        REFUNDING -> "退款中"
        EXCHANGE_PENDING -> "换货发货"
        COMPLETED -> "已完成"
        REJECTED -> "已拒绝"
        CLOSED -> "已关闭"
        else -> "未知状态"
    }
}

internal object AfterSaleType {
    const val REFUND_ONLY = 0
    const val RETURN_REFUND = 1
    const val EXCHANGE = 2
}

internal object AfterSaleOperatorType {
    const val USER = 0
    const val ADMIN = 1
    const val SYSTEM = 2
}

// ===== 请求 DTO（全部给默认值以容忍缺省字段） =====

@Serializable
data class ApplyAfterSaleRequest(
    val orderNo: String = "",
    val orderItemId: Long = 0,
    val type: Int = 0,
    val reasonCode: String = "",
    val reasonText: String? = null,
    val description: String? = null,
    val images: List<String>? = null,
    val quantity: Int = 1,
    val applyAmount: String? = null,
)

@Serializable
data class CancelAfterSaleRequest(
    val reason: String? = null,
)

@Serializable
data class ShipBackAfterSaleRequest(
    val companyName: String = "",
    val trackingNo: String = "",
)

@Serializable
data class AppealAfterSaleRequest(
    val reason: String = "",
)

@Serializable
data class AuditAfterSaleRequest(
    val approved: Boolean = false,
    val rejectReason: String? = null,
    val approvedAmount: String? = null,
)

@Serializable
data class ConfirmReceiptRequest(
    val received: Boolean = false,
    val remark: String? = null,
)

@Serializable
data class RefundAfterSaleRequest(
    val amount: String? = null,
)

@Serializable
data class ExchangeDeliverRequest(
    val companyName: String = "",
    val trackingNo: String = "",
)

// ===== 响应 DTO =====

@Serializable
data class AfterSaleListItemDto(
    val afterSaleNo: String,
    val orderNo: String,
    val orderItemId: Long,
    val type: Int,
    val status: Int,
    val reasonText: String = "",
    val quantity: Int = 0,
    val applyAmount: String = "0.00",
    val approvedAmount: String = "0.00",
    val refundAmount: String = "0.00",
    val productName: String = "",
    val skuName: String = "",
    val imageUrl: String = "",
    val createdAt: String = "",
    val updatedAt: String = "",
    val appealStatus: Int = 0,
)

@Serializable
data class AdminAfterSaleItemDto(
    val afterSaleNo: String,
    val orderNo: String,
    val orderItemId: Long,
    val type: Int,
    val status: Int,
    val reasonText: String = "",
    val quantity: Int = 0,
    val applyAmount: String = "0.00",
    val approvedAmount: String = "0.00",
    val refundAmount: String = "0.00",
    val productName: String = "",
    val skuName: String = "",
    val imageUrl: String = "",
    val createdAt: String = "",
    val updatedAt: String = "",
    val appealStatus: Int = 0,
    val userId: Long = 0,
    val description: String = "",
    val images: List<String> = emptyList(),
    val rejectReason: String = "",
    val auditedAt: String? = null,
    val remainingHours: Double = 0.0,
    val overdue: Boolean = false,
    val refundNo: String = "",
    val returnCompanyName: String = "",
    val returnTrackingNo: String = "",
)

@Serializable
data class AfterSaleOrderBriefDto(
    val orderNo: String,
    val orderStatus: Int,
    val payAmount: String,
)

@Serializable
data class AfterSaleItemBriefDto(
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val imageUrl: String,
    val price: String,
    val quantity: Int,
    val payAmount: String,
)

@Serializable
data class AfterSaleLogDto(
    val fromStatus: Int,
    val toStatus: Int,
    val action: String,
    val operatorType: Int,
    val operatorName: String,
    val remark: String = "",
    val createdAt: String = "",
)

@Serializable
data class AfterSaleDetailDto(
    val id: Long,
    val afterSaleNo: String,
    val orderId: Long,
    val orderNo: String,
    val orderItemId: Long,
    val userId: Long,
    val type: Int,
    val reasonCode: String = "",
    val reasonText: String = "",
    val description: String = "",
    val images: List<String> = emptyList(),
    val quantity: Int = 0,
    val applyAmount: String = "0.00",
    val approvedAmount: String = "0.00",
    val refundNo: String = "",
    val refundAmount: String = "0.00",
    val returnCompanyName: String = "",
    val returnTrackingNo: String = "",
    val returnShippedAt: String? = null,
    val status: Int = 0,
    val rejectReason: String = "",
    val auditedBy: Long = 0,
    val auditedAt: String? = null,
    val receivedAt: String? = null,
    val exchangeCompanyName: String = "",
    val exchangeTrackingNo: String = "",
    val exchangeDeliveredAt: String? = null,
    val finishedAt: String? = null,
    val closeReason: String = "",
    val appealStatus: Int = 0,
    val appealText: String = "",
    val appealAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val remainingHours: Double = 0.0,
    val overdue: Boolean = false,
    val order: AfterSaleOrderBriefDto,
    val item: AfterSaleItemBriefDto,
    val logs: List<AfterSaleLogDto> = emptyList(),
)

@Serializable
data class AfterSaleReasonStatDto(
    val reasonCode: String,
    val reasonText: String = "",
    val count: Long = 0,
    val amount: String = "0.00",
)

@Serializable
data class AfterSaleTypeStatDto(
    val type: Int,
    val count: Long = 0,
)

@Serializable
data class AfterSaleStatsDto(
    val total: Long = 0,
    val pending: Long = 0,
    val completed: Long = 0,
    val rejected: Long = 0,
    val refundAmountTotal: String = "0.00",
    val byReason: List<AfterSaleReasonStatDto> = emptyList(),
    val byType: List<AfterSaleTypeStatDto> = emptyList(),
    val avgHandleHours: Double = 0.0,
)

// ===== 事件载荷 =====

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

// ===== 内部模型 =====

data class AfterSaleEntity(
    val id: Long,
    val afterSaleNo: String,
    val orderId: Long,
    val orderNo: String,
    val orderItemId: Long,
    val userId: Long,
    val type: Int,
    val reasonCode: String,
    val reasonText: String,
    val description: String,
    val imagesJson: String,
    val quantity: Int,
    val applyAmount: BigDecimal,
    val approvedAmount: BigDecimal,
    val refundNo: String,
    val refundAmount: BigDecimal,
    val returnCompanyName: String,
    val returnTrackingNo: String,
    val returnShippedAt: LocalDateTime?,
    val status: Int,
    val rejectReason: String,
    val auditedBy: Long,
    val auditedAt: LocalDateTime?,
    val receivedAt: LocalDateTime?,
    val exchangeCompanyName: String,
    val exchangeTrackingNo: String,
    val exchangeDeliveredAt: LocalDateTime?,
    val finishedAt: LocalDateTime?,
    val closeReason: String,
    val appealStatus: Int,
    val appealText: String,
    val appealAt: LocalDateTime?,
    val createdAt: LocalDateTime,
    val updatedAt: LocalDateTime,
) {
    fun images(): List<String> =
        runCatching { EventPayloads.decode<List<String>>(imagesJson) }.getOrDefault(emptyList())
}

data class AdminActor(
    val id: Long,
    val name: String,
)

data class AdminAfterSaleFilter(
    val status: Int? = null,
    val type: Int? = null,
    val orderNo: String? = null,
    val afterSaleNo: String? = null,
    val userId: Long? = null,
    val startDate: String? = null,
    val endDate: String? = null,
)

internal data class PreparedApply(
    val afterSaleNo: String,
    val userId: Long,
    val order: OrderSnapshot,
    val item: OrderItemSnapshot,
    val type: Int,
    val reasonCode: String,
    val reasonText: String,
    val description: String,
    val imagesJson: String,
    val quantity: Int,
    val applyAmount: BigDecimal,
)

internal data class ApprovedResult(
    val success: Boolean,
    val row: AfterSaleEntity?,
    val targetStatus: Int = -1,
    val approvedAmount: BigDecimal = Money.ZERO,
)
