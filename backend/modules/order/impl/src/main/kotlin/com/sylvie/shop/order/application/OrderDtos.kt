package com.sylvie.shop.order.application

import kotlinx.serialization.Serializable

// ==================== 请求 DTO ====================

@Serializable
data class OrderItemInput(
    val skuId: Long = 0,
    val quantity: Int = 0,
)

@Serializable
data class PreviewRequest(
    val cartItemIds: List<Long>? = null,
    val items: List<OrderItemInput>? = null,
    val addressId: Long? = null,
    val couponRecordId: Long? = null,
    val usePoints: Boolean? = null,
    val pointsToUse: Int? = null,
)

@Serializable
data class InvoiceInput(
    val type: Int = 0,
    val title: String = "",
    val taxNo: String = "",
    val email: String = "",
)

@Serializable
data class CreateOrderRequest(
    val addressId: Long = 0,
    val cartItemIds: List<Long>? = null,
    val items: List<OrderItemInput>? = null,
    val couponRecordId: Long? = null,
    val usePoints: Boolean? = null,
    val pointsToUse: Int? = null,
    val remark: String = "",
    val invoice: InvoiceInput? = null,
    val source: Int? = null,
)

@Serializable
data class CancelOrderRequest(
    val reason: String = "",
)

@Serializable
data class InvoiceApplyRequest(
    val type: Int = 0,
    val title: String = "",
    val taxNo: String = "",
    val email: String = "",
)

@Serializable
data class AdminPriceRequest(
    val payAmount: String = "",
    val reason: String = "",
)

@Serializable
data class AdminRemarkRequest(
    val remark: String = "",
)

@Serializable
data class DeliverRequest(
    val expressCompanyCode: String = "",
    val expressCompanyName: String = "",
    val trackingNo: String = "",
    val remark: String = "",
)

@Serializable
data class BatchDeliverItem(
    val orderNo: String = "",
    val expressCompanyCode: String = "",
    val expressCompanyName: String = "",
    val trackingNo: String = "",
    val remark: String = "",
)

@Serializable
data class BatchDeliverRequest(
    val items: List<BatchDeliverItem> = emptyList(),
)

@Serializable
data class UpdateTrackingRequest(
    val trackingNo: String = "",
    val expressCompanyCode: String? = null,
    val expressCompanyName: String? = null,
    val reason: String = "",
)

@Serializable
data class CloseOrderRequest(
    val reason: String = "",
)

@Serializable
data class UpdateAddressRequest(
    val receiverName: String = "",
    val receiverPhone: String = "",
    val province: String = "",
    val city: String = "",
    val district: String = "",
    val detailAddress: String = "",
    val postalCode: String = "",
    val reason: String = "",
)

// ==================== 公共响应 DTO ====================

@Serializable
data class AddressDto(
    val id: Long = 0,
    val receiverName: String = "",
    val receiverPhone: String = "",
    val province: String = "",
    val city: String = "",
    val district: String = "",
    val detailAddress: String = "",
    val postalCode: String = "",
    val tag: String = "",
    val isDefault: Boolean = false,
)

@Serializable
data class PreviewItem(
    val lineKey: String = "",
    val skuId: Long = 0,
    val productId: Long = 0,
    val productName: String = "",
    val skuName: String = "",
    val specValues: Map<String, String> = emptyMap(),
    val imageUrl: String = "",
    val unitPrice: String = "0.00",
    val originalPrice: String = "0.00",
    val quantity: Int = 0,
    val lineAmount: String = "0.00",
    val activityId: Long? = null,
    val activityName: String = "",
    val activityType: Int? = null,
    val stockAvailable: Int = 0,
    val valid: Boolean = true,
    val invalidReason: String = "",
)

@Serializable
data class CouponOption(
    val recordId: Long = 0,
    val couponName: String = "",
    val couponType: Int = 0,
    val scopeType: Int = 0,
    val amount: String = "0.00",
    val discountRate: String = "0",
    val minAmount: String = "0.00",
    val validEndAt: String? = null,
    val discountAmount: String = "0.00",
    val applicable: Boolean = true,
    val reason: String = "",
)

@Serializable
data class PointsInfo(
    val balance: Int = 0,
    val maxDeductPoints: Int = 0,
    val maxDeductAmount: String = "0.00",
    val pointsPerYuanDeduct: Int = 100,
    val deductRate: String = "0.2",
)

@Serializable
data class PreviewResponse(
    val items: List<PreviewItem> = emptyList(),
    val addressId: Long? = null,
    val addresses: List<AddressDto> = emptyList(),
    val needAddress: Boolean = true,
    val goodsAmount: String = "0.00",
    val freightAmount: String = "0.00",
    val couponAmount: String = "0.00",
    val pointAmount: String = "0.00",
    val pointsUsed: Int = 0,
    val discountAmount: String = "0.00",
    val payAmount: String = "0.00",
    val freeShippingThreshold: String = "99.00",
    val gapToFreeShipping: String = "0.00",
    val coupons: List<CouponOption> = emptyList(),
    val selectedCouponRecordId: Long? = null,
    val points: PointsInfo = PointsInfo(),
    val priceChanged: Boolean = false,
)

@Serializable
data class CreateOrderResponse(
    val orderNo: String = "",
    val payAmount: String = "0.00",
    val payDeadline: String? = null,
    val createdAt: String = "",
    val idempotent: Boolean = false,
)

@Serializable
data class OrderActionDto(
    val canCancel: Boolean = false,
    val canConfirm: Boolean = false,
    val canExtend: Boolean = false,
    val canAfterSale: Boolean = false,
    val canRebuy: Boolean = true,
)

@Serializable
data class OrderListGoodsDto(
    val productId: Long = 0,
    val skuId: Long = 0,
    val productName: String = "",
    val skuName: String = "",
    val imageUrl: String = "",
    val price: String = "0.00",
    val quantity: Int = 0,
)

@Serializable
data class OrderListItemDto(
    val orderNo: String = "",
    val orderStatus: Int = 0,
    val payStatus: Int = 0,
    val deliveryStatus: Int = 0,
    val payAmount: String = "0.00",
    val goodsAmount: String = "0.00",
    val freightAmount: String = "0.00",
    val createdAt: String = "",
    val payDeadline: String? = null,
    val paidAt: String? = null,
    val cancelReason: String = "",
    val items: List<OrderListGoodsDto> = emptyList(),
    val totalQuantity: Int = 0,
    val actions: OrderActionDto = OrderActionDto(),
)

@Serializable
data class OrderCountsResponse(
    val status: Map<String, Long> = emptyMap(),
    val afterSale: Long = 0,
)

@Serializable
data class ReceiverDto(
    val name: String = "",
    val phone: String = "",
    val province: String = "",
    val city: String = "",
    val district: String = "",
    val address: String = "",
    val postalCode: String = "",
)

@Serializable
data class OrderItemDetailDto(
    val id: Long = 0,
    val productId: Long = 0,
    val skuId: Long = 0,
    val productName: String = "",
    val skuName: String = "",
    val specValues: Map<String, String> = emptyMap(),
    val imageUrl: String = "",
    val price: String = "0.00",
    val originalPrice: String = "0.00",
    val quantity: Int = 0,
    val goodsAmount: String = "0.00",
    val couponAmount: String = "0.00",
    val pointAmount: String = "0.00",
    val payAmount: String = "0.00",
    val refundedQty: Int = 0,
    val refundedAmount: String = "0.00",
    val reviewed: Boolean = false,
    val activityId: Long? = null,
)

@Serializable
data class OrderStatusLogDto(
    val fromStatus: Int = 0,
    val toStatus: Int = 0,
    val action: String = "",
    val operatorType: Int = 0,
    val operatorName: String = "",
    val reason: String = "",
    val createdAt: String = "",
)

@Serializable
data class DeliveryDto(
    val id: Long = 0,
    val companyCode: String = "",
    val companyName: String = "",
    val trackingNo: String = "",
    val deliveredAt: String? = null,
    val remark: String = "",
    val modifyReason: String = "",
    val modifiedAt: String? = null,
)

@Serializable
data class PaymentSnapshotDto(
    val id: Long = 0,
    val paymentNo: String = "",
    val orderId: Long = 0,
    val orderNo: String = "",
    val userId: Long = 0,
    val channel: Int = 0,
    val tradeType: Int = 0,
    val amount: String = "0.00",
    val status: Int = 0,
    val refundedAmount: String = "0.00",
    val transactionNo: String = "",
    val payUrl: String = "",
    val provider: String = "",
    val paidAt: String? = null,
    val expireAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class InvoiceDto(
    val id: Long = 0,
    val invoiceNo: String = "",
    val orderId: Long = 0,
    val orderNo: String = "",
    val userId: Long = 0,
    val type: Int = 0,
    val title: String = "",
    val taxNo: String = "",
    val email: String = "",
    val amount: String = "0.00",
    val content: String = "",
    val status: Int = 0,
    val invoicedAt: String? = null,
    val redFlushedAt: String? = null,
    val remark: String = "",
    val createdAt: String = "",
)

@Serializable
data class OrderDetailDto(
    val orderNo: String = "",
    val orderStatus: Int = 0,
    val payStatus: Int = 0,
    val deliveryStatus: Int = 0,
    val goodsAmount: String = "0.00",
    val freightAmount: String = "0.00",
    val couponAmount: String = "0.00",
    val pointAmount: String = "0.00",
    val discountAmount: String = "0.00",
    val payAmount: String = "0.00",
    val refundedAmount: String = "0.00",
    val pointsUsed: Int = 0,
    val payMethod: Int = 0,
    val source: Int = 0,
    val payDeadline: String? = null,
    val createdAt: String = "",
    val paidAt: String? = null,
    val deliveredAt: String? = null,
    val receivedAt: String? = null,
    val finishedAt: String? = null,
    val cancelledAt: String? = null,
    val cancelReason: String = "",
    val autoConfirmAt: String? = null,
    val extendCount: Int = 0,
    val receiver: ReceiverDto = ReceiverDto(),
    val buyerRemark: String = "",
    val invoiceType: Int = 0,
    val items: List<OrderItemDetailDto> = emptyList(),
    val statusLogs: List<OrderStatusLogDto> = emptyList(),
    val deliveries: List<DeliveryDto> = emptyList(),
    val payment: PaymentSnapshotDto? = null,
    val invoice: InvoiceDto? = null,
)

@Serializable
data class AdminOrderDetailDto(
    val orderNo: String = "",
    val orderStatus: Int = 0,
    val payStatus: Int = 0,
    val deliveryStatus: Int = 0,
    val goodsAmount: String = "0.00",
    val freightAmount: String = "0.00",
    val couponAmount: String = "0.00",
    val pointAmount: String = "0.00",
    val discountAmount: String = "0.00",
    val payAmount: String = "0.00",
    val refundedAmount: String = "0.00",
    val costAmount: String = "0.00",
    val pointsUsed: Int = 0,
    val payMethod: Int = 0,
    val source: Int = 0,
    val payDeadline: String? = null,
    val createdAt: String = "",
    val paidAt: String? = null,
    val deliveredAt: String? = null,
    val receivedAt: String? = null,
    val finishedAt: String? = null,
    val cancelledAt: String? = null,
    val cancelReason: String = "",
    val autoConfirmAt: String? = null,
    val extendCount: Int = 0,
    val userId: Long = 0,
    val memberNickname: String? = null,
    val receiver: ReceiverDto = ReceiverDto(),
    val buyerRemark: String = "",
    val adminRemark: String = "",
    val invoiceType: Int = 0,
    val items: List<OrderItemDetailDto> = emptyList(),
    val statusLogs: List<OrderStatusLogDto> = emptyList(),
    val deliveries: List<DeliveryDto> = emptyList(),
    val payment: PaymentSnapshotDto? = null,
    val invoice: InvoiceDto? = null,
)

@Serializable
data class AdminOrderItemDto(
    val id: Long = 0,
    val orderNo: String = "",
    val userId: Long = 0,
    val receiverName: String = "",
    val receiverPhone: String = "",
    val orderStatus: Int = 0,
    val payStatus: Int = 0,
    val deliveryStatus: Int = 0,
    val payMethod: Int = 0,
    val source: Int = 0,
    val goodsAmount: String = "0.00",
    val freightAmount: String = "0.00",
    val payAmount: String = "0.00",
    val refundedAmount: String = "0.00",
    val itemCount: Int = 0,
    val productSummary: String = "",
    val createdAt: String = "",
    val paidAt: String? = null,
    val deliveredAt: String? = null,
    val trackingNo: String = "",
)

@Serializable
data class BatchDeliverResultItem(
    val orderNo: String = "",
    val success: Boolean = false,
    val message: String = "",
)

@Serializable
data class BatchDeliverResponse(
    val successCount: Int = 0,
    val failCount: Int = 0,
    val results: List<BatchDeliverResultItem> = emptyList(),
)

@Serializable
data class LogisticsTraceDto(
    val time: String = "",
    val description: String = "",
    val location: String = "",
)

@Serializable
data class LogisticsResponse(
    val delivered: Boolean = false,
    val companyCode: String = "",
    val companyName: String = "",
    val trackingNo: String = "",
    val deliveredAt: String? = null,
    val state: String = "",
    val traces: List<LogisticsTraceDto> = emptyList(),
)

@Serializable
data class RebuySkipped(
    val productName: String = "",
    val reason: String = "",
)

@Serializable
data class RebuyResponse(
    val addedCount: Int = 0,
    val skipped: List<RebuySkipped> = emptyList(),
)

@Serializable
data class OrderStatusResponse(
    val orderNo: String = "",
    val orderStatus: Int = 0,
)

@Serializable
data class PayReminderPayload(
    val orderNo: String = "",
    val userId: Long = 0,
    val payAmount: String = "0.00",
    val payDeadline: String = "",
)
