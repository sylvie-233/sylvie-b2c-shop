package com.sylvie.shop.payment.application

import kotlinx.serialization.Serializable

// ==================== 管理后台：收款流水 ====================

@Serializable
data class PaymentAdminDto(
    val id: Long,
    val paymentNo: String,
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val channel: Int,
    val tradeType: Int,
    val amount: String,
    val status: Int,
    val refundedAmount: String,
    val transactionNo: String = "",
    val provider: String = "",
    val paidAt: String? = null,
    val expireAt: String? = null,
    val createdAt: String = "",
)

// ==================== 管理后台：退款流水 ====================

@Serializable
data class RefundAdminDto(
    val id: Long,
    val refundNo: String,
    val paymentNo: String,
    val orderId: Long,
    val orderNo: String,
    val afterSaleNo: String = "",
    val userId: Long,
    val channel: Int,
    val amount: String,
    val reason: String = "",
    val status: Int,
    val channelRefundNo: String = "",
    val errorMsg: String = "",
    val retryCount: Int = 0,
    val operatorType: Int = 0,
    val operatorId: Long = 0,
    val finishedAt: String? = null,
    val createdAt: String = "",
)

// ==================== 管理后台：对账单 ====================

@Serializable
data class BillDto(
    val id: Long,
    val billNo: String,
    val channel: Int,
    val billDate: String,
    val fileName: String = "",
    val totalCount: Int = 0,
    val totalAmount: String = "0.00",
    val matchedCount: Int = 0,
    val diffCount: Int = 0,
    val status: Int = 0,
    val importedBy: Long = 0,
    val importedAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class BillImportRequest(
    val channel: Int = 0,
    val billDate: String = "",
    val fileName: String = "",
    val content: String = "",
)

@Serializable
data class BillImportResult(
    val bill: BillDto,
    val diffs: List<DiffDto> = emptyList(),
)

// ==================== 管理后台：对账差异 ====================

@Serializable
data class DiffDto(
    val id: Long,
    val billId: Long,
    val channel: Int,
    val channelTradeNo: String = "",
    val paymentNo: String = "",
    val diffType: Int,
    val diffTypeText: String = "",
    val systemAmount: String = "0.00",
    val channelAmount: String = "0.00",
    val status: Int = 0,
    val handleRemark: String = "",
    val handledBy: Long = 0,
    val handledAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class DiffHandleRequest(
    val status: Int = 0,
    val remark: String = "",
)

// ==================== 管理后台：发票 ====================

@Serializable
data class InvoiceDto(
    val id: Long,
    val invoiceNo: String,
    val orderId: Long,
    val orderNo: String = "",
    val userId: Long = 0,
    val type: Int,
    val title: String,
    val taxNo: String = "",
    val email: String = "",
    val amount: String,
    val content: String = "商品明细",
    val status: Int,
    val invoicedAt: String? = null,
    val redFlushedAt: String? = null,
    val remark: String = "",
    val createdAt: String = "",
)

@Serializable
data class InvoiceCreateRequest(
    val orderId: Long = 0,
    val orderNo: String = "",
    val userId: Long = 0,
    val type: Int = 1,
    val title: String = "",
    val taxNo: String = "",
    val email: String = "",
    val amount: String = "0.00",
    val content: String = "商品明细",
    val remark: String = "",
)

@Serializable
data class InvoiceRemarkRequest(
    val remark: String? = null,
)

// ==================== 回调确认响应 ====================

@Serializable
data class CallbackResponse(
    val received: Boolean = true,
)
