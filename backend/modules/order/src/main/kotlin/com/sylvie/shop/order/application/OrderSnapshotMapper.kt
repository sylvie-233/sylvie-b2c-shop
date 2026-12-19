package com.sylvie.shop.order.application

import com.sylvie.shop.order.api.OrderItemSnapshot
import com.sylvie.shop.order.api.OrderSnapshot
import com.sylvie.shop.order.domain.itemActivityDiscount
import com.sylvie.shop.order.infrastructure.OrderExtraRecord
import com.sylvie.shop.order.infrastructure.OrderItemRecord
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.platform.common.Money

/** 把订单主表与明细映射为跨模块契约快照（aftersale / report 使用）。 */
fun OrderRecord.toOrderSnapshot(extra: OrderExtraRecord?, items: List<OrderItemRecord>): OrderSnapshot {
    val activityDiscount = Money.sum(
        items.map { item ->
            itemActivityDiscount(item.originalPrice, item.price, item.quantity, item.activityId, item.activityPrice)
        }
    )
    val memberDiscount = Money.positiveOrZero(
        discountAmount.subtract(activityDiscount).subtract(couponAmount).subtract(pointAmount)
    )
    return OrderSnapshot(
        id = id,
        orderNo = orderNo,
        userId = userId,
        orderStatus = orderStatus,
        payStatus = payStatus,
        deliveryStatus = deliveryStatus,
        goodsAmount = goodsAmount,
        freightAmount = freightAmount,
        couponAmount = couponAmount,
        pointAmount = pointAmount,
        activityDiscountAmount = activityDiscount,
        memberDiscountAmount = memberDiscount,
        discountAmount = discountAmount,
        payAmount = payAmount,
        refundedAmount = refundedAmount,
        couponRecordId = couponRecordId.takeIf { it > 0L },
        pointsUsed = pointsUsed,
        payMethod = payMethod,
        source = source,
        receiverProvince = extra?.receiverProvince ?: "",
        receiverCity = extra?.receiverCity ?: "",
        receiverDistrict = extra?.receiverDistrict ?: "",
        payDeadline = payDeadline,
        cancelReason = cancelReason,
        createdAt = createdAt,
        paidAt = paidAt,
        deliveredAt = deliveredAt,
        finishedAt = finishedAt,
        cancelledAt = cancelledAt,
    )
}

fun OrderItemRecord.toOrderItemSnapshot(): OrderItemSnapshot = OrderItemSnapshot(
    id = id,
    orderId = orderId,
    orderNo = orderNo,
    userId = userId,
    productId = productId,
    skuId = skuId,
    productName = productName,
    skuName = skuName,
    specValuesJson = specValuesJson,
    imageUrl = imageUrl,
    price = price,
    originalPrice = originalPrice,
    quantity = quantity,
    goodsAmount = goodsAmount,
    couponAmount = couponAmount,
    pointAmount = pointAmount,
    payAmount = payAmount,
    refundedQty = refundedQty,
    refundedAmount = refundedAmount,
    reviewed = reviewed,
    activityId = activityId.takeIf { it > 0L },
    activityPrice = activityPrice.takeIf { it.signum() > 0 },
)
