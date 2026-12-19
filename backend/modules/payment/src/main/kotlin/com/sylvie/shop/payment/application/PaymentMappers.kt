package com.sylvie.shop.payment.application

import com.sylvie.shop.payment.api.InvoiceSnapshot
import com.sylvie.shop.payment.api.PaymentSnapshot
import com.sylvie.shop.payment.api.RefundSnapshot
import com.sylvie.shop.payment.infrastructure.FinInvoiceTable
import com.sylvie.shop.payment.infrastructure.PayChannelBillTable
import com.sylvie.shop.payment.infrastructure.PayPaymentTable
import com.sylvie.shop.payment.infrastructure.PayReconciliationDiffTable
import com.sylvie.shop.payment.infrastructure.PayRefundTable
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import org.jetbrains.exposed.v1.core.ResultRow

internal fun ResultRow.toPaymentSnapshot(): PaymentSnapshot = PaymentSnapshot(
    id = this[PayPaymentTable.id],
    paymentNo = this[PayPaymentTable.paymentNo],
    orderId = this[PayPaymentTable.orderId],
    orderNo = this[PayPaymentTable.orderNo],
    userId = this[PayPaymentTable.userId],
    channel = this[PayPaymentTable.channel].toInt(),
    tradeType = this[PayPaymentTable.tradeType].toInt(),
    amount = Money.of(this[PayPaymentTable.amount]),
    status = this[PayPaymentTable.status].toInt(),
    refundedAmount = Money.of(this[PayPaymentTable.refundedAmount]),
    transactionNo = this[PayPaymentTable.transactionNo] ?: "",
    payUrl = this[PayPaymentTable.payUrl],
    provider = this[PayPaymentTable.provider],
    paidAt = this[PayPaymentTable.paidAt],
    expireAt = this[PayPaymentTable.expireAt],
    createdAt = this[PayPaymentTable.createdAt],
)

internal fun PaymentSnapshot.toAdminDto(): PaymentAdminDto = PaymentAdminDto(
    id = id,
    paymentNo = paymentNo,
    orderId = orderId,
    orderNo = orderNo,
    userId = userId,
    channel = channel,
    tradeType = tradeType,
    amount = Money.format(amount),
    status = status,
    refundedAmount = Money.format(refundedAmount),
    transactionNo = transactionNo,
    provider = provider,
    paidAt = TimeUtils.formatIso(paidAt),
    expireAt = TimeUtils.formatIso(expireAt),
    createdAt = TimeUtils.formatIso(createdAt) ?: "",
)

internal fun ResultRow.toRefundSnapshot(): RefundSnapshot = RefundSnapshot(
    id = this[PayRefundTable.id],
    refundNo = this[PayRefundTable.refundNo],
    paymentNo = this[PayRefundTable.paymentNo],
    orderId = this[PayRefundTable.orderId],
    orderNo = this[PayRefundTable.orderNo],
    afterSaleNo = this[PayRefundTable.afterSaleNo],
    userId = this[PayRefundTable.userId],
    channel = this[PayRefundTable.channel].toInt(),
    amount = Money.of(this[PayRefundTable.amount]),
    reason = this[PayRefundTable.reason],
    status = this[PayRefundTable.status].toInt(),
    channelRefundNo = this[PayRefundTable.channelRefundNo] ?: "",
    errorMsg = this[PayRefundTable.errorMsg],
    retryCount = this[PayRefundTable.retryCount],
    finishedAt = this[PayRefundTable.finishedAt],
    createdAt = this[PayRefundTable.createdAt],
)

internal fun ResultRow.toRefundAdminDto(): RefundAdminDto = RefundAdminDto(
    id = this[PayRefundTable.id],
    refundNo = this[PayRefundTable.refundNo],
    paymentNo = this[PayRefundTable.paymentNo],
    orderId = this[PayRefundTable.orderId],
    orderNo = this[PayRefundTable.orderNo],
    afterSaleNo = this[PayRefundTable.afterSaleNo],
    userId = this[PayRefundTable.userId],
    channel = this[PayRefundTable.channel].toInt(),
    amount = Money.format(this[PayRefundTable.amount]),
    reason = this[PayRefundTable.reason],
    status = this[PayRefundTable.status].toInt(),
    channelRefundNo = this[PayRefundTable.channelRefundNo] ?: "",
    errorMsg = this[PayRefundTable.errorMsg],
    retryCount = this[PayRefundTable.retryCount],
    operatorType = this[PayRefundTable.operatorType].toInt(),
    operatorId = this[PayRefundTable.operatorId],
    finishedAt = TimeUtils.formatIso(this[PayRefundTable.finishedAt]),
    createdAt = TimeUtils.formatIso(this[PayRefundTable.createdAt]) ?: "",
)

internal fun ResultRow.toBillDto(): BillDto = BillDto(
    id = this[PayChannelBillTable.id],
    billNo = this[PayChannelBillTable.billNo],
    channel = this[PayChannelBillTable.channel].toInt(),
    billDate = TimeUtils.formatDate(this[PayChannelBillTable.billDate]) ?: "",
    fileName = this[PayChannelBillTable.fileName],
    totalCount = this[PayChannelBillTable.totalCount],
    totalAmount = Money.format(this[PayChannelBillTable.totalAmount]),
    matchedCount = this[PayChannelBillTable.matchedCount],
    diffCount = this[PayChannelBillTable.diffCount],
    status = this[PayChannelBillTable.status].toInt(),
    importedBy = this[PayChannelBillTable.importedBy],
    importedAt = TimeUtils.formatIso(this[PayChannelBillTable.importedAt]),
    createdAt = TimeUtils.formatIso(this[PayChannelBillTable.createdAt]) ?: "",
)

internal fun ResultRow.toDiffDto(): DiffDto {
    val type = this[PayReconciliationDiffTable.diffType].toInt()
    return DiffDto(
        id = this[PayReconciliationDiffTable.id],
        billId = this[PayReconciliationDiffTable.billId],
        channel = this[PayReconciliationDiffTable.channel].toInt(),
        channelTradeNo = this[PayReconciliationDiffTable.channelTradeNo],
        paymentNo = this[PayReconciliationDiffTable.paymentNo],
        diffType = type,
        diffTypeText = diffTypeTextOf(type),
        systemAmount = Money.format(this[PayReconciliationDiffTable.systemAmount]),
        channelAmount = Money.format(this[PayReconciliationDiffTable.channelAmount]),
        status = this[PayReconciliationDiffTable.status].toInt(),
        handleRemark = this[PayReconciliationDiffTable.handleRemark],
        handledBy = this[PayReconciliationDiffTable.handledBy],
        handledAt = TimeUtils.formatIso(this[PayReconciliationDiffTable.handledAt]),
        createdAt = TimeUtils.formatIso(this[PayReconciliationDiffTable.createdAt]) ?: "",
    )
}

internal fun diffTypeTextOf(diffType: Int): String = when (diffType) {
    0 -> "长款"
    1 -> "短款"
    2 -> "金额不一致"
    else -> "未知"
}

internal fun ResultRow.toInvoiceSnapshot(): InvoiceSnapshot = InvoiceSnapshot(
    id = this[FinInvoiceTable.id],
    invoiceNo = this[FinInvoiceTable.invoiceNo],
    orderId = this[FinInvoiceTable.orderId],
    orderNo = this[FinInvoiceTable.orderNo],
    userId = this[FinInvoiceTable.userId],
    type = this[FinInvoiceTable.type].toInt(),
    title = this[FinInvoiceTable.title],
    taxNo = this[FinInvoiceTable.taxNo],
    email = this[FinInvoiceTable.email],
    amount = Money.of(this[FinInvoiceTable.amount]),
    content = this[FinInvoiceTable.content],
    status = this[FinInvoiceTable.status].toInt(),
    invoicedAt = this[FinInvoiceTable.invoicedAt],
    redFlushedAt = this[FinInvoiceTable.redFlushedAt],
    remark = this[FinInvoiceTable.remark],
    createdAt = this[FinInvoiceTable.createdAt],
)

internal fun InvoiceSnapshot.toDto(): InvoiceDto = InvoiceDto(
    id = id,
    invoiceNo = invoiceNo,
    orderId = orderId,
    orderNo = orderNo,
    userId = userId,
    type = type,
    title = title,
    taxNo = taxNo,
    email = email,
    amount = Money.format(amount),
    content = content,
    status = status,
    invoicedAt = TimeUtils.formatIso(invoicedAt),
    redFlushedAt = TimeUtils.formatIso(redFlushedAt),
    remark = remark,
    createdAt = TimeUtils.formatIso(createdAt) ?: "",
)
