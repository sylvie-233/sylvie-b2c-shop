package com.sylvie.shop.order.api

import kotlinx.serialization.Serializable
import java.math.BigDecimal
import java.time.LocalDateTime

data class OrderSnapshot(
    val id: Long,
    val orderNo: String,
    val userId: Long,
    val orderStatus: Int,           // 0待付款 1待发货 2待收货 3已完成 4已取消 5售后中
    val payStatus: Int,             // 0未支付 1已支付 2已退款 3部分退款
    val deliveryStatus: Int,        // 0未发货 1已发货 2已签收
    val goodsAmount: BigDecimal,
    val freightAmount: BigDecimal,
    val couponAmount: BigDecimal,
    val pointAmount: BigDecimal,
    val activityDiscountAmount: BigDecimal,
    val memberDiscountAmount: BigDecimal,
    val discountAmount: BigDecimal,
    val payAmount: BigDecimal,
    val refundedAmount: BigDecimal,
    val couponRecordId: Long?,
    val pointsUsed: Int,
    val payMethod: Int,
    val source: Int,
    val receiverProvince: String,
    val receiverCity: String,
    val receiverDistrict: String,
    val payDeadline: LocalDateTime?,
    val cancelReason: String = "",
    val createdAt: LocalDateTime,
    val paidAt: LocalDateTime?,
    val deliveredAt: LocalDateTime?,
    val finishedAt: LocalDateTime?,
    val cancelledAt: LocalDateTime?,
)

data class OrderItemSnapshot(
    val id: Long,
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val specValuesJson: String,
    val imageUrl: String,
    val price: BigDecimal,          // 成交单价（活动/会员价后）
    val originalPrice: BigDecimal,
    val quantity: Int,
    val goodsAmount: BigDecimal,
    val couponAmount: BigDecimal,
    val pointAmount: BigDecimal,
    val payAmount: BigDecimal,      // 分摊优惠后的实付金额
    val refundedQty: Int,
    val refundedAmount: BigDecimal,
    val reviewed: Boolean,
    val activityId: Long?,
    val activityPrice: BigDecimal?,
)

data class AfterSaleEligibility(
    val allowed: Boolean,
    val reason: String = "",
    val maxQty: Int = 0,
    val maxAmount: BigDecimal = BigDecimal("0.00"),
)

/** 售后模块访问订单的端口（order 不反向依赖 aftersale）。 */
interface OrderAftersaleApi {
    fun getOrder(orderNo: String): OrderSnapshot?
    fun getOrderItem(orderItemId: Long): OrderItemSnapshot?
    fun getOrderItems(orderNo: String): List<OrderItemSnapshot>

    /** 校验订单项是否可申请指定类型售后（type：0仅退款 1退货退款 2换货）。 */
    fun canApplyAfterSale(orderNo: String, orderItemId: Long, type: Int): AfterSaleEligibility

    /** 进入售后流程：已完成订单 → 售后中(5)；待发货/待收货保持原状态。 */
    fun markAfterSaleInProgress(orderNo: String, afterSaleNo: String): Boolean

    /** 售后被拒绝/取消：售后中(5) 回退为已完成(3)；其他状态不变。 */
    fun cancelAfterSale(orderNo: String, afterSaleNo: String): Boolean

    /**
     * 售后完成后的订单回写：更新订单项已退数量/金额、订单已退金额与支付状态；
     * 待发货仅退款成功 → 订单已取消(4)；售后中 → 已完成(3)；待收货退货退款 → 已完成(3)。
     */
    fun completeAfterSale(
        orderNo: String,
        orderItemId: Long,
        afterSaleNo: String,
        type: Int,
        refundQty: Int,
        refundAmount: BigDecimal,
        fullyCancelOrder: Boolean = false,
    ): Boolean

    fun markItemReviewed(orderItemId: Long): Boolean
}

interface OrderReportApi {
    /** 按创建时间范围查询订单。 */
    fun findOrders(start: LocalDateTime?, end: LocalDateTime?): List<OrderSnapshot>

    /** 按支付时间范围查询已支付订单（pay_status in 1,2,3 且 paid_at 命中范围）。 */
    fun findPaidOrders(start: LocalDateTime?, end: LocalDateTime?): List<OrderSnapshot>
    fun findOrderItemsByOrderIds(orderIds: Collection<Long>): List<OrderItemSnapshot>
    fun findOrdersByUser(userId: Long, limit: Int = 10): List<OrderSnapshot>
}

// ===== 事件载荷 =====

@Serializable
data class OrderSubmittedEvent(
    val orderNo: String,
    val userId: Long,
    val payAmount: String,
    val createdAt: String,
)

@Serializable
data class OrderPaidEvent(
    val orderNo: String,
    val userId: Long,
    val payAmount: String,
    val paidAt: String,
)

@Serializable
data class OrderDeliveredEvent(
    val orderNo: String,
    val userId: Long,
    val companyName: String,
    val trackingNo: String,
    val deliveredAt: String,
)

@Serializable
data class OrderCancelledEvent(
    val orderNo: String,
    val userId: Long,
    val reason: String,
    val cancelledAt: String,
)

@Serializable
data class OrderCompletedEvent(
    val orderNo: String,
    val userId: Long,
    val payAmount: String,
    val finishedAt: String,
)

@Serializable
data class OrderPriceChangedEvent(
    val orderNo: String,
    val userId: Long,
    val oldPayAmount: String,
    val newPayAmount: String,
    val reason: String,
)
