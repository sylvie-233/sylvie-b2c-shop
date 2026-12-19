package com.sylvie.shop.aftersale.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

// 售后单表 aft_after_sale，字段与 SCHEMA_TABLES.md 完全一致。
object AfterSaleTable : BaseTable("aft_after_sale") {
    val afterSaleNo = varchar("after_sale_no", 32)
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val orderItemId = long("order_item_id")
    val userId = long("user_id")
    val type = short("type")
    val reasonCode = varchar("reason_code", 32)
    val reasonText = varchar("reason_text", 128)
    val description = varchar("description", 512)
    val imagesJson = varchar("images_json", 2048)
    val quantity = integer("quantity")
    val applyAmount = decimal("apply_amount", 12, 2)
    val approvedAmount = decimal("approved_amount", 12, 2)
    val refundNo = varchar("refund_no", 32)
    val refundAmount = decimal("refund_amount", 12, 2)
    val returnCompanyName = varchar("return_company_name", 64)
    val returnTrackingNo = varchar("return_tracking_no", 64)
    val returnShippedAt = datetime("return_shipped_at").nullable()
    val status = short("status")
    val rejectReason = varchar("reject_reason", 255)
    val auditedBy = long("audited_by")
    val auditedAt = datetime("audited_at").nullable()
    val receivedAt = datetime("received_at").nullable()
    val exchangeCompanyName = varchar("exchange_company_name", 64)
    val exchangeTrackingNo = varchar("exchange_tracking_no", 64)
    val exchangeDeliveredAt = datetime("exchange_delivered_at").nullable()
    val finishedAt = datetime("finished_at").nullable()
    val closeReason = varchar("close_reason", 255)
    val appealStatus = short("appeal_status")
    val appealText = varchar("appeal_text", 512)
    val appealAt = datetime("appeal_at").nullable()
}

// 售后状态流水表 aft_after_sale_log，只追加。
object AfterSaleLogTable : BaseTable("aft_after_sale_log") {
    val afterSaleId = long("after_sale_id")
    val afterSaleNo = varchar("after_sale_no", 32)
    val fromStatus = short("from_status")
    val toStatus = short("to_status")
    val action = varchar("action", 32)
    val operatorType = short("operator_type")
    val operatorId = long("operator_id")
    val operatorName = varchar("operator_name", 32)
    val remark = varchar("remark", 255)
}
