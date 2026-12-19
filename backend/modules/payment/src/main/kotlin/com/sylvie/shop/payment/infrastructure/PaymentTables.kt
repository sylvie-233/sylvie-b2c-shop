package com.sylvie.shop.payment.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.date
import org.jetbrains.exposed.v1.javatime.datetime

/** 支付单 pay_payment。 */
object PayPaymentTable : BaseTable("pay_payment") {
    val paymentNo = varchar("payment_no", 32)
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val userId = long("user_id")
    val channel = short("channel")
    val tradeType = short("trade_type")
    val amount = decimal("amount", 12, 2)
    val status = short("status")
    val refundedAmount = decimal("refunded_amount", 12, 2)
    val transactionNo = varchar("transaction_no", 64).nullable()
    val payUrl = varchar("pay_url", 1024)
    val provider = varchar("provider", 16)
    val paidAt = datetime("paid_at").nullable()
    val expireAt = datetime("expire_at").nullable()
    val clientIp = varchar("client_ip", 45)
    val callbackJson = text("callback_json").nullable()
    val errorMsg = varchar("error_msg", 255)
}

/** 退款单 pay_refund。 */
object PayRefundTable : BaseTable("pay_refund") {
    val refundNo = varchar("refund_no", 32)
    val paymentId = long("payment_id")
    val paymentNo = varchar("payment_no", 32)
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val afterSaleId = long("after_sale_id")
    val afterSaleNo = varchar("after_sale_no", 32)
    val userId = long("user_id")
    val channel = short("channel")
    val amount = decimal("amount", 12, 2)
    val reason = varchar("reason", 255)
    val status = short("status")
    val channelRefundNo = varchar("channel_refund_no", 64).nullable()
    val errorMsg = varchar("error_msg", 255)
    val retryCount = integer("retry_count")
    val operatorType = short("operator_type")
    val operatorId = long("operator_id")
    val processedAt = datetime("processed_at").nullable()
    val finishedAt = datetime("finished_at").nullable()
}

/** 支付回调日志 pay_callback_log。 */
object PayCallbackLogTable : BaseTable("pay_callback_log") {
    val channel = short("channel")
    val notifyId = varchar("notify_id", 64)
    val paymentNo = varchar("payment_no", 32)
    val body = text("body").nullable()
    val headersJson = text("headers_json").nullable()
    val verifyResult = short("verify_result")
    val processResult = varchar("process_result", 255)
}

/** 对账单 pay_channel_bill。 */
object PayChannelBillTable : BaseTable("pay_channel_bill") {
    val billNo = varchar("bill_no", 32)
    val channel = short("channel")
    val billDate = date("bill_date")
    val fileName = varchar("file_name", 255)
    val totalCount = integer("total_count")
    val totalAmount = decimal("total_amount", 12, 2)
    val matchedCount = integer("matched_count")
    val diffCount = integer("diff_count")
    val status = short("status")
    val importedBy = long("imported_by")
    val importedAt = datetime("imported_at").nullable()
}

/** 对账单明细 pay_channel_bill_item。 */
object PayChannelBillItemTable : BaseTable("pay_channel_bill_item") {
    val billId = long("bill_id")
    val channelTradeNo = varchar("channel_trade_no", 64)
    val paymentNo = varchar("payment_no", 32)
    val amount = decimal("amount", 12, 2)
    val tradeType = short("trade_type")
    val tradeTime = datetime("trade_time").nullable()
}

/** 对账差异 pay_reconciliation_diff。 */
object PayReconciliationDiffTable : BaseTable("pay_reconciliation_diff") {
    val billId = long("bill_id")
    val channel = short("channel")
    val channelTradeNo = varchar("channel_trade_no", 64)
    val paymentNo = varchar("payment_no", 32)
    val diffType = short("diff_type")
    val systemAmount = decimal("system_amount", 12, 2)
    val channelAmount = decimal("channel_amount", 12, 2)
    val status = short("status")
    val handleRemark = varchar("handle_remark", 255)
    val handledBy = long("handled_by")
    val handledAt = datetime("handled_at").nullable()
}

/** 发票 fin_invoice。 */
object FinInvoiceTable : BaseTable("fin_invoice") {
    val invoiceNo = varchar("invoice_no", 32)
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val userId = long("user_id")
    val type = short("type")
    val title = varchar("title", 128)
    val taxNo = varchar("tax_no", 32)
    val email = varchar("email", 128)
    val amount = decimal("amount", 12, 2)
    val content = varchar("content", 128)
    val status = short("status")
    val invoicedAt = datetime("invoiced_at").nullable()
    val redFlushedAt = datetime("red_flushed_at").nullable()
    val remark = varchar("remark", 255)
}
