package com.sylvie.shop.order.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

/** 订单主表 oms_order。 */
object OmsOrderTable : BaseTable("oms_order") {
    val orderNo = varchar("order_no", 32)
    val userId = long("user_id")
    val orderStatus = short("order_status")
    val payStatus = short("pay_status")
    val deliveryStatus = short("delivery_status")
    val goodsAmount = decimal("goods_amount", 12, 2)
    val freightAmount = decimal("freight_amount", 12, 2)
    val couponAmount = decimal("coupon_amount", 12, 2)
    val pointAmount = decimal("point_amount", 12, 2)
    val discountAmount = decimal("discount_amount", 12, 2)
    val payAmount = decimal("pay_amount", 12, 2)
    val refundedAmount = decimal("refunded_amount", 12, 2)
    val costAmount = decimal("cost_amount", 12, 2)
    val couponRecordId = long("coupon_record_id")
    val pointsUsed = integer("points_used")
    val payMethod = short("pay_method")
    val sourceType = short("source")
    val payDeadline = datetime("pay_deadline").nullable()
    val paidAt = datetime("paid_at").nullable()
    val deliveredAt = datetime("delivered_at").nullable()
    val receivedAt = datetime("received_at").nullable()
    val finishedAt = datetime("finished_at").nullable()
    val cancelledAt = datetime("cancelled_at").nullable()
    val autoConfirmAt = datetime("auto_confirm_at").nullable()
    val extendCount = short("extend_count")
    val invoiceType = short("invoice_type")
    val invoiceStatus = short("invoice_status")
    val closedBy = short("closed_by")
    val clientIp = varchar("client_ip", 45)
    val cancelReason = varchar("cancel_reason", 255)
}

/** 订单快照扩展 oms_order_extra：收货信息、备注、发票抬头。 */
object OmsOrderExtraTable : BaseTable("oms_order_extra") {
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val receiverName = varchar("receiver_name", 32)
    val receiverPhone = varchar("receiver_phone", 20)
    val receiverProvince = varchar("receiver_province", 32)
    val receiverCity = varchar("receiver_city", 32)
    val receiverDistrict = varchar("receiver_district", 32)
    val receiverAddress = varchar("receiver_address", 255)
    val receiverPostalCode = varchar("receiver_postal_code", 10)
    val buyerRemark = varchar("buyer_remark", 255)
    val adminRemark = varchar("admin_remark", 512)
    val invoiceTitle = varchar("invoice_title", 128)
    val invoiceTaxNo = varchar("invoice_tax_no", 32)
    val invoiceEmail = varchar("invoice_email", 128)
}

/** 订单项快照 oms_order_item。 */
object OmsOrderItemTable : BaseTable("oms_order_item") {
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val userId = long("user_id")
    val productId = long("product_id")
    val skuId = long("sku_id")
    val productName = varchar("product_name", 128)
    val skuName = varchar("sku_name", 128)
    val specValuesJson = varchar("spec_values_json", 512)
    val imageUrl = varchar("image_url", 512)
    val price = decimal("price", 12, 2)
    val originalPrice = decimal("original_price", 12, 2)
    val quantity = integer("quantity")
    val goodsAmount = decimal("goods_amount", 12, 2)
    val couponAmount = decimal("coupon_amount", 12, 2)
    val pointAmount = decimal("point_amount", 12, 2)
    val discountAmount = decimal("discount_amount", 12, 2)
    val payAmount = decimal("pay_amount", 12, 2)
    val costPrice = decimal("cost_price", 12, 2)
    val refundedQty = integer("refunded_qty")
    val refundedAmount = decimal("refunded_amount", 12, 2)
    val reviewed = short("reviewed")
    val activityId = long("activity_id")
    val activityPrice = decimal("activity_price", 12, 2)
    val categoryId = long("category_id")
    val brandId = long("brand_id")
}

/** 订单状态流水 oms_order_status_log。 */
object OmsOrderStatusLogTable : BaseTable("oms_order_status_log") {
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val fromStatus = short("from_status")
    val toStatus = short("to_status")
    val action = varchar("action", 32)
    val operatorType = short("operator_type")
    val operatorId = long("operator_id")
    val operatorName = varchar("operator_name", 32)
    val reason = varchar("reason", 255)
}

/** 发货物流单 oms_order_delivery。 */
object OmsOrderDeliveryTable : BaseTable("oms_order_delivery") {
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val expressCompanyCode = varchar("express_company_code", 32)
    val expressCompanyName = varchar("express_company_name", 64)
    val trackingNo = varchar("tracking_no", 64)
    val deliveredAt = datetime("delivered_at")
    val deliveredBy = long("delivered_by")
    val remark = varchar("remark", 255)
    val modifyReason = varchar("modify_reason", 255)
    val modifiedAt = datetime("modified_at").nullable()
}

/** 下单幂等 oms_order_idempotency。 */
object OmsOrderIdempotencyTable : BaseTable("oms_order_idempotency") {
    val userId = long("user_id")
    val idemKey = varchar("idem_key", 64)
    val orderNo = varchar("order_no", 32)
    val expireAt = datetime("expire_at")
}
