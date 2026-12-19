package com.sylvie.shop.payment.application

import com.sylvie.shop.payment.infrastructure.FinInvoiceTable
import com.sylvie.shop.payment.infrastructure.PayChannelBillItemTable
import com.sylvie.shop.payment.infrastructure.PayChannelBillTable
import com.sylvie.shop.payment.infrastructure.PayPaymentTable
import com.sylvie.shop.payment.infrastructure.PayReconciliationDiffTable
import com.sylvie.shop.payment.infrastructure.PayRefundTable
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory
import java.math.BigDecimal
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

private val INVOICE_EMAIL_REGEX = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")
private const val BILL_MAX_ROWS = 5000

private data class ParsedBillRow(
    val channelTradeNo: String,
    val paymentNo: String,
    val amount: BigDecimal,
    val tradeType: Int,
    val tradeTime: LocalDateTime?,
)

/**
 * 管理后台财务服务：收款/退款流水查询、对账单导入与差异处理、发票管理。
 */
class FinanceAdminService(
    private val bizNoGenerator: BizNoGenerator,
) {
    private val log = LoggerFactory.getLogger(FinanceAdminService::class.java)

    // ==================== 收款/退款流水 ====================

    suspend fun listPayments(
        channel: Int?,
        status: Int?,
        orderNo: String?,
        paymentNo: String?,
        startDate: String?,
        endDate: String?,
        query: PageQuery,
    ): PageResult<PaymentAdminDto> {
        val start = parseStartBound(startDate)
        val end = parseEndBound(endDate)
        val orderFilter = orderNo?.trim()?.takeIf { it.isNotEmpty() }
        val paymentFilter = paymentNo?.trim()?.takeIf { it.isNotEmpty() }
        return dbQuery {
            fun condition(): Op<Boolean> {
                var cond: Op<Boolean> = PayPaymentTable.notDeleted()
                if (channel != null) cond = cond and (PayPaymentTable.channel eq channel.toShort())
                if (status != null) cond = cond and (PayPaymentTable.status eq status.toShort())
                if (orderFilter != null) cond = cond and (PayPaymentTable.orderNo eq orderFilter)
                if (paymentFilter != null) cond = cond and (PayPaymentTable.paymentNo eq paymentFilter)
                if (start != null) cond = cond and (PayPaymentTable.createdAt greaterEq start)
                if (end != null) cond = cond and (PayPaymentTable.createdAt lessEq end)
                return cond
            }
            val total = PayPaymentTable.selectAll().where { condition() }.count()
            val list = PayPaymentTable.selectAll()
                .where { condition() }
                .orderBy(PayPaymentTable.createdAt to SortOrder.DESC, PayPaymentTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { it.toPaymentSnapshot().toAdminDto() }
            PageResult.of(list, total, query)
        }
    }

    suspend fun listRefunds(
        channel: Int?,
        status: Int?,
        orderNo: String?,
        refundNo: String?,
        startDate: String?,
        endDate: String?,
        query: PageQuery,
    ): PageResult<RefundAdminDto> {
        val start = parseStartBound(startDate)
        val end = parseEndBound(endDate)
        val orderFilter = orderNo?.trim()?.takeIf { it.isNotEmpty() }
        val refundFilter = refundNo?.trim()?.takeIf { it.isNotEmpty() }
        return dbQuery {
            fun condition(): Op<Boolean> {
                var cond: Op<Boolean> = PayRefundTable.notDeleted()
                if (channel != null) cond = cond and (PayRefundTable.channel eq channel.toShort())
                if (status != null) cond = cond and (PayRefundTable.status eq status.toShort())
                if (orderFilter != null) cond = cond and (PayRefundTable.orderNo eq orderFilter)
                if (refundFilter != null) cond = cond and (PayRefundTable.refundNo eq refundFilter)
                if (start != null) cond = cond and (PayRefundTable.createdAt greaterEq start)
                if (end != null) cond = cond and (PayRefundTable.createdAt lessEq end)
                return cond
            }
            val total = PayRefundTable.selectAll().where { condition() }.count()
            val list = PayRefundTable.selectAll()
                .where { condition() }
                .orderBy(PayRefundTable.createdAt to SortOrder.DESC, PayRefundTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { it.toRefundAdminDto() }
            PageResult.of(list, total, query)
        }
    }

    // ==================== 对账单 ====================

    suspend fun listBills(channel: Int?, status: Int?, query: PageQuery): PageResult<BillDto> =
        dbQuery {
            fun condition(): Op<Boolean> {
                var cond: Op<Boolean> = PayChannelBillTable.notDeleted()
                if (channel != null) cond = cond and (PayChannelBillTable.channel eq channel.toShort())
                if (status != null) cond = cond and (PayChannelBillTable.status eq status.toShort())
                return cond
            }
            val total = PayChannelBillTable.selectAll().where { condition() }.count()
            val list = PayChannelBillTable.selectAll()
                .where { condition() }
                .orderBy(PayChannelBillTable.billDate to SortOrder.DESC, PayChannelBillTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { it.toBillDto() }
            PageResult.of(list, total, query)
        }

    suspend fun importBill(req: BillImportRequest, adminId: Long): BillImportResult {
        if (req.channel != 1 && req.channel != 2) {
            bizError(ErrorCodes.PAYMENT_CHANNEL_UNSUPPORTED, "不支持的支付渠道")
        }
        val billDate = parseBillDate(req.billDate)
        val rows = parseBillCsv(req.content)
        if (rows.isEmpty()) bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "账单内容没有有效明细")

        val fileName = req.fileName.trim()
            .ifBlank { "bill_${req.channel}_${billDate}.csv" }
            .take(255)
        val billNo = bizNoGenerator.next("BILL").take(32)
        val totalAmount = Money.sum(rows.map { it.amount })
        val now = TimeUtils.now()
        val channelShort = req.channel.toShort()

        val billId = dbTx {
            val newBillId = PayChannelBillTable.insertAudited {
                it[PayChannelBillTable.billNo] = billNo
                it[PayChannelBillTable.channel] = channelShort.toShort()
                it[PayChannelBillTable.billDate] = billDate
                it[PayChannelBillTable.fileName] = fileName
                it[PayChannelBillTable.totalCount] = rows.size
                it[PayChannelBillTable.totalAmount] = totalAmount
                it[PayChannelBillTable.matchedCount] = 0
                it[PayChannelBillTable.diffCount] = 0
                it[PayChannelBillTable.status] = 1.toShort()
                it[PayChannelBillTable.importedBy] = adminId
                it[PayChannelBillTable.importedAt] = now
            } get PayChannelBillTable.id

            rows.forEach { row ->
                PayChannelBillItemTable.insertAudited {
                    it[PayChannelBillItemTable.billId] = newBillId
                    it[PayChannelBillItemTable.channelTradeNo] = row.channelTradeNo
                    it[PayChannelBillItemTable.paymentNo] = row.paymentNo
                    it[PayChannelBillItemTable.amount] = row.amount
                    it[PayChannelBillItemTable.tradeType] = row.tradeType.toShort()
                    it[PayChannelBillItemTable.tradeTime] = row.tradeTime
                }
            }

            var matchedCount = 0
            var diffCount = 0
            val matchedPaymentIds = mutableSetOf<Long>()

            for (row in rows) {
                if (row.tradeType == 0) {
                    val paymentRow = findPaymentForBill(req.channel, row.channelTradeNo, row.paymentNo)
                    if (paymentRow == null) {
                        insertReconciliationDiff(
                            billId = newBillId,
                            channel = req.channel,
                            channelTradeNo = row.channelTradeNo,
                            paymentNo = row.paymentNo,
                            diffType = 1,
                            systemAmount = Money.ZERO,
                            channelAmount = row.amount,
                        )
                        diffCount++
                    } else {
                        val systemPaymentId = paymentRow[PayPaymentTable.id]
                        matchedPaymentIds.add(systemPaymentId)
                        val systemAmount = Money.of(paymentRow[PayPaymentTable.amount])
                        if (systemAmount.compareTo(row.amount) == 0) {
                            matchedCount++
                        } else {
                            insertReconciliationDiff(
                                billId = newBillId,
                                channel = req.channel,
                                channelTradeNo = row.channelTradeNo.ifBlank { paymentRow[PayPaymentTable.transactionNo] ?: "" },
                                paymentNo = row.paymentNo.ifBlank { paymentRow[PayPaymentTable.paymentNo] },
                                diffType = 2,
                                systemAmount = systemAmount,
                                channelAmount = row.amount,
                            )
                            diffCount++
                        }
                    }
                } else {
                    val refundRow = findRefundForBill(req.channel, row.channelTradeNo)
                    if (refundRow == null) {
                        insertReconciliationDiff(
                            billId = newBillId,
                            channel = req.channel,
                            channelTradeNo = row.channelTradeNo,
                            paymentNo = row.paymentNo,
                            diffType = 1,
                            systemAmount = Money.ZERO,
                            channelAmount = row.amount,
                        )
                        diffCount++
                    } else {
                        val systemAmount = Money.of(refundRow[PayRefundTable.amount])
                        if (systemAmount.compareTo(row.amount) == 0) {
                            matchedCount++
                        } else {
                            insertReconciliationDiff(
                                billId = newBillId,
                                channel = req.channel,
                                channelTradeNo = row.channelTradeNo.ifBlank {
                                    refundRow[PayRefundTable.channelRefundNo] ?: refundRow[PayRefundTable.refundNo]
                                },
                                paymentNo = row.paymentNo.ifBlank { refundRow[PayRefundTable.paymentNo] },
                                diffType = 2,
                                systemAmount = systemAmount,
                                channelAmount = row.amount,
                            )
                            diffCount++
                        }
                    }
                }
            }

            // 长款：该账期（billDate 当日 00:00~24:00，按 paid_at）系统已成功但账单未出现的支付单
            val dayStart = billDate.atStartOfDay()
            val dayEnd = billDate.plusDays(1).atStartOfDay()
            val systemPaid = PayPaymentTable.selectAll().where {
                (PayPaymentTable.channel eq channelShort) and
                    (PayPaymentTable.status eq 1.toShort()) and
                    (PayPaymentTable.paidAt greaterEq dayStart) and
                    (PayPaymentTable.paidAt less dayEnd) and
                    PayPaymentTable.notDeleted()
            }.orderBy(PayPaymentTable.id to SortOrder.ASC).toList()
            for (payRow in systemPaid) {
                if (payRow[PayPaymentTable.id] in matchedPaymentIds) continue
                insertReconciliationDiff(
                    billId = newBillId,
                    channel = req.channel,
                    channelTradeNo = payRow[PayPaymentTable.transactionNo] ?: "",
                    paymentNo = payRow[PayPaymentTable.paymentNo],
                    diffType = 0,
                    systemAmount = Money.of(payRow[PayPaymentTable.amount]),
                    channelAmount = Money.ZERO,
                )
                diffCount++
            }

            PayChannelBillTable.updateAudited({ PayChannelBillTable.id eq newBillId }) {
                it[PayChannelBillTable.totalCount] = rows.size
                it[PayChannelBillTable.totalAmount] = totalAmount
                it[PayChannelBillTable.matchedCount] = matchedCount
                it[PayChannelBillTable.diffCount] = diffCount
                it[PayChannelBillTable.status] = 1.toShort()
                it[PayChannelBillTable.importedAt] = now
            }
            newBillId
        }

        val bill = dbQuery {
            PayChannelBillTable.selectAll()
                .where { (PayChannelBillTable.id eq billId) and PayChannelBillTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.toBillDto()
        } ?: bizError(ErrorCodes.NOT_FOUND, "对账单不存在")
        val diffs = dbQuery {
            PayReconciliationDiffTable.selectAll()
                .where {
                    (PayReconciliationDiffTable.billId eq billId) and
                        PayReconciliationDiffTable.notDeleted()
                }
                .orderBy(PayReconciliationDiffTable.id to SortOrder.ASC)
                .map { it.toDiffDto() }
        }
        log.info("导入对账单 billNo={} channel={} date={} rows={} matched={} diff={}", billNo, req.channel, billDate, rows.size, bill.matchedCount, diffs.size)
        return BillImportResult(bill = bill, diffs = diffs)
    }

    private fun parseBillCsv(content: String): List<ParsedBillRow> {
        val normalized = content.removePrefix("\uFEFF")
        if (normalized.isBlank()) bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "账单内容不能为空")
        val lines = normalized.split(Regex("\\r\\n|\\n|\\r"))
        val rows = mutableListOf<ParsedBillRow>()
        var firstNonEmptySeen = false
        var lineNo = 0
        for (rawLine in lines) {
            lineNo++
            val line = rawLine.trim()
            if (line.isEmpty()) continue
            val cols = parseCsvLine(line)
            if (!firstNonEmptySeen) {
                firstNonEmptySeen = true
                val first = cols.firstOrNull()?.trim().orEmpty()
                val isHeader = first.contains("渠道交易号") || first.contains("渠道流水号") ||
                    first.equals("channel_trade_no", ignoreCase = true) ||
                    first.equals("channelTradeNo", ignoreCase = true)
                if (isHeader) continue
            }
            if (cols.size < 4) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行列数不足，需包含：渠道交易号,支付单号,金额,类型,交易时间")
            }
            val channelTradeNo = cols[0].trim()
            if (channelTradeNo.length > 64) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行渠道交易号超过 64 位")
            }
            val paymentNo = cols[1].trim()
            if (paymentNo.length > 32) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行支付单号超过 32 位")
            }
            if (channelTradeNo.isEmpty() && paymentNo.isEmpty()) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行渠道交易号与支付单号不能同时为空")
            }
            val amountText = cols[2].trim()
                .replace(",", "")
                .replace("¥", "")
                .replace("￥", "")
            val rawAmount: BigDecimal = try {
                BigDecimal(amountText)
            } catch (e: Exception) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行金额格式不正确: ${cols[2]}")
            }
            if (rawAmount.signum() == 0) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行金额不能为 0")
            }
            val amount = Money.of(rawAmount.abs())
            val typeRaw = cols[3].trim()
            val tradeType = when (typeRaw.lowercase()) {
                "收款", "支付", "0", "pay", "income", "收" -> 0
                "退款", "1", "refund", "退" -> 1
                else -> bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行交易类型不合法: $typeRaw")
            }
            val timeRaw = cols.getOrNull(4)?.trim().orEmpty()
            val tradeTime = if (timeRaw.isEmpty()) {
                null
            } else {
                parseFlexibleTime(timeRaw)
                    ?: bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "第 $lineNo 行交易时间格式不正确: $timeRaw")
            }
            if (rows.size >= BILL_MAX_ROWS) {
                bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "账单明细超过上限 $BILL_MAX_ROWS 行")
            }
            rows.add(
                ParsedBillRow(
                    channelTradeNo = channelTradeNo,
                    paymentNo = paymentNo,
                    amount = amount,
                    tradeType = tradeType,
                    tradeTime = tradeTime,
                )
            )
        }
        return rows
    }

    private fun parseCsvLine(line: String): List<String> {
        val result = mutableListOf<String>()
        val current = StringBuilder()
        var inQuotes = false
        var index = 0
        while (index < line.length) {
            val ch = line[index]
            if (inQuotes) {
                if (ch == '"') {
                    if (index + 1 < line.length && line[index + 1] == '"') {
                        current.append('"')
                        index++
                    } else {
                        inQuotes = false
                    }
                } else {
                    current.append(ch)
                }
            } else {
                when (ch) {
                    '"' -> inQuotes = true
                    ',' -> {
                        result.add(current.toString().trim())
                        current.setLength(0)
                    }
                    else -> current.append(ch)
                }
            }
            index++
        }
        result.add(current.toString().trim())
        return result
    }

    private fun parseFlexibleTime(raw: String): LocalDateTime? {
        val text = raw.trim()
        if (text.isEmpty()) return null
        val patterns = listOf(
            "yyyy-MM-dd HH:mm:ss",
            "yyyy-MM-dd HH:mm:ss.SSS",
            "yyyy/MM/dd HH:mm:ss",
            "yyyy-MM-dd HH:mm",
        )
        for (pattern in patterns) {
            val parsed = runCatching { LocalDateTime.parse(text, DateTimeFormatter.ofPattern(pattern)) }.getOrNull()
            if (parsed != null) return parsed
        }
        runCatching { LocalDateTime.parse(text, DateTimeFormatter.ISO_LOCAL_DATE_TIME) }.getOrNull()?.let { return it }
        runCatching { OffsetDateTime.parse(text).atZoneSameInstant(TimeUtils.ZONE).toLocalDateTime() }.getOrNull()?.let { return it }
        return null
    }

    private fun parseBillDate(raw: String): LocalDate {
        val text = raw.trim()
        if (text.isEmpty()) paramError("账单日期不能为空", "billDate")
        return try {
            LocalDate.parse(text, DateTimeFormatter.ISO_LOCAL_DATE)
        } catch (e: Exception) {
            paramError("账单日期格式不正确，应为 yyyy-MM-dd", "billDate")
        }
    }

    private fun findPaymentForBill(channel: Int, channelTradeNo: String, paymentNo: String): ResultRow? {
        val channelShort = channel.toShort()
        if (channelTradeNo.isNotEmpty()) {
            val byTradeNo = PayPaymentTable.selectAll().where {
                (PayPaymentTable.channel eq channelShort) and
                    (PayPaymentTable.transactionNo eq channelTradeNo) and
                    PayPaymentTable.notDeleted()
            }.orderBy(PayPaymentTable.id to SortOrder.ASC).limit(1).firstOrNull()
            if (byTradeNo != null) return byTradeNo
        }
        if (paymentNo.isNotEmpty()) {
            val byPaymentNo = PayPaymentTable.selectAll().where {
                (PayPaymentTable.channel eq channelShort) and
                    (PayPaymentTable.paymentNo eq paymentNo) and
                    PayPaymentTable.notDeleted()
            }.orderBy(PayPaymentTable.id to SortOrder.ASC).limit(1).firstOrNull()
            if (byPaymentNo != null) return byPaymentNo
        }
        return null
    }

    private fun findRefundForBill(channel: Int, channelTradeNo: String): ResultRow? {
        if (channelTradeNo.isEmpty()) return null
        return PayRefundTable.selectAll().where {
            (PayRefundTable.channel eq channel.toShort()) and
                ((PayRefundTable.channelRefundNo eq channelTradeNo) or (PayRefundTable.refundNo eq channelTradeNo)) and
                PayRefundTable.notDeleted()
        }.orderBy(PayRefundTable.id to SortOrder.ASC).limit(1).firstOrNull()
    }

    private fun insertReconciliationDiff(
        billId: Long,
        channel: Int,
        channelTradeNo: String,
        paymentNo: String,
        diffType: Int,
        systemAmount: BigDecimal,
        channelAmount: BigDecimal,
    ) {
        PayReconciliationDiffTable.insertAudited {
            it[PayReconciliationDiffTable.billId] = billId
            it[PayReconciliationDiffTable.channel] = channel.toShort()
            it[PayReconciliationDiffTable.channelTradeNo] = channelTradeNo.take(64)
            it[PayReconciliationDiffTable.paymentNo] = paymentNo.take(32)
            it[PayReconciliationDiffTable.diffType] = diffType.toShort()
            it[PayReconciliationDiffTable.systemAmount] = Money.of(systemAmount)
            it[PayReconciliationDiffTable.channelAmount] = Money.of(channelAmount)
            it[PayReconciliationDiffTable.status] = 0.toShort()
            it[PayReconciliationDiffTable.handleRemark] = ""
            it[PayReconciliationDiffTable.handledBy] = 0
            it[PayReconciliationDiffTable.handledAt] = null
        }
    }

    // ==================== 对账差异 ====================

    suspend fun listDiffs(billId: Long?, status: Int?, query: PageQuery): PageResult<DiffDto> =
        dbQuery {
            fun condition(): Op<Boolean> {
                var cond: Op<Boolean> = PayReconciliationDiffTable.notDeleted()
                if (billId != null) cond = cond and (PayReconciliationDiffTable.billId eq billId)
                if (status != null) cond = cond and (PayReconciliationDiffTable.status eq status.toShort())
                return cond
            }
            val total = PayReconciliationDiffTable.selectAll().where { condition() }.count()
            val list = PayReconciliationDiffTable.selectAll()
                .where { condition() }
                .orderBy(PayReconciliationDiffTable.createdAt to SortOrder.DESC, PayReconciliationDiffTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { it.toDiffDto() }
            PageResult.of(list, total, query)
        }

    suspend fun handleDiff(id: Long, req: DiffHandleRequest, adminId: Long): DiffDto {
        if (req.status != 1 && req.status != 2) {
            paramError("处理状态只能为 1（已处理）或 2（已忽略）", "status")
        }
        val remark = req.remark.trim().take(255)
        val now = TimeUtils.now()
        return dbTx {
            val exists = PayReconciliationDiffTable.selectAll()
                .where { (PayReconciliationDiffTable.id eq id) and PayReconciliationDiffTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.NOT_FOUND, "对账差异不存在")
            val statusBefore = exists[PayReconciliationDiffTable.status].toInt()
            if (statusBefore != 0) {
                // 已处理的差异允许重新标记（幂等更新备注与处理结果）
                log.info("重新处理对账差异 id={} 原状态={} 新状态={}", id, statusBefore, req.status)
            }
            val rows = PayReconciliationDiffTable.updateAudited({
                (PayReconciliationDiffTable.id eq id) and PayReconciliationDiffTable.notDeleted()
            }) {
                it[PayReconciliationDiffTable.status] = req.status.toShort()
                it[PayReconciliationDiffTable.handleRemark] = remark
                it[PayReconciliationDiffTable.handledBy] = adminId
                it[PayReconciliationDiffTable.handledAt] = now
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "对账差异不存在")
            PayReconciliationDiffTable.selectAll()
                .where { (PayReconciliationDiffTable.id eq id) and PayReconciliationDiffTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.toDiffDto()
                ?: bizError(ErrorCodes.NOT_FOUND, "对账差异不存在")
        }
    }

    // ==================== 发票 ====================

    suspend fun listInvoices(status: Int?, orderNo: String?, query: PageQuery): PageResult<InvoiceDto> {
        val orderFilter = orderNo?.trim()?.takeIf { it.isNotEmpty() }
        return dbQuery {
            fun condition(): Op<Boolean> {
                var cond: Op<Boolean> = FinInvoiceTable.notDeleted()
                if (status != null) cond = cond and (FinInvoiceTable.status eq status.toShort())
                if (orderFilter != null) cond = cond and (FinInvoiceTable.orderNo eq orderFilter)
                return cond
            }
            val total = FinInvoiceTable.selectAll().where { condition() }.count()
            val list = FinInvoiceTable.selectAll()
                .where { condition() }
                .orderBy(FinInvoiceTable.createdAt to SortOrder.DESC, FinInvoiceTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { it.toInvoiceSnapshot().toDto() }
            PageResult.of(list, total, query)
        }
    }

    suspend fun createInvoice(req: InvoiceCreateRequest): InvoiceDto {
        val type = req.type
        if (type != 1 && type != 2) bizError(ErrorCodes.INVOICE_INVALID, "发票类型不合法")
        val title = req.title.trim()
        if (title.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "发票抬头不能为空")
        if (title.length > 128) bizError(ErrorCodes.INVOICE_INVALID, "发票抬头不能超过 128 字")
        val taxNo = req.taxNo.trim()
        if (type == 2 && taxNo.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "企业发票必须填写税号")
        if (taxNo.length > 32) bizError(ErrorCodes.INVOICE_INVALID, "税号不能超过 32 位")
        val email = req.email.trim()
        if (email.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "接收邮箱不能为空")
        if (email.length > 128 || !INVOICE_EMAIL_REGEX.matches(email)) {
            bizError(ErrorCodes.INVOICE_INVALID, "邮箱格式不正确")
        }
        val orderNo = req.orderNo.trim()
        if (orderNo.length > 32) bizError(ErrorCodes.INVOICE_INVALID, "订单号过长")
        if (req.orderId < 0) bizError(ErrorCodes.INVOICE_INVALID, "订单ID不合法")
        if (req.userId < 0) bizError(ErrorCodes.INVOICE_INVALID, "会员ID不合法")
        val rawAmount: BigDecimal = try {
            BigDecimal(req.amount.trim())
        } catch (e: Exception) {
            bizError(ErrorCodes.INVOICE_INVALID, "开票金额格式不正确")
        }
        val amount = Money.of(rawAmount)
        if (amount.signum() <= 0) bizError(ErrorCodes.INVOICE_INVALID, "开票金额必须大于 0")
        val content = req.content.trim().ifBlank { "商品明细" }
        if (content.length > 128) bizError(ErrorCodes.INVOICE_INVALID, "发票内容不能超过 128 字")
        val remark = req.remark.trim().take(255)

        val invoiceNo = bizNoGenerator.next("INV").take(32)
        val id = dbTx {
            FinInvoiceTable.insertAudited {
                it[FinInvoiceTable.invoiceNo] = invoiceNo
                it[FinInvoiceTable.orderId] = req.orderId
                it[FinInvoiceTable.orderNo] = orderNo
                it[FinInvoiceTable.userId] = req.userId
                it[FinInvoiceTable.type] = type.toShort()
                it[FinInvoiceTable.title] = title
                it[FinInvoiceTable.taxNo] = taxNo
                it[FinInvoiceTable.email] = email
                it[FinInvoiceTable.amount] = amount
                it[FinInvoiceTable.content] = content
                it[FinInvoiceTable.status] = 0.toShort()
                it[FinInvoiceTable.invoicedAt] = null
                it[FinInvoiceTable.redFlushedAt] = null
                it[FinInvoiceTable.remark] = remark
            } get FinInvoiceTable.id
        }
        return loadInvoiceById(id)
    }

    suspend fun issueInvoice(id: Long, req: InvoiceRemarkRequest): InvoiceDto {
        val now = TimeUtils.now()
        val remarkInput = req.remark
        dbTx {
            val row = FinInvoiceTable.selectAll()
                .where { (FinInvoiceTable.id eq id) and FinInvoiceTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.NOT_FOUND, "发票不存在")
            if (row[FinInvoiceTable.status].toInt() != 0) {
                bizError(ErrorCodes.CONFLICT, "当前发票状态不可开具")
            }
            val rows = FinInvoiceTable.updateAudited({
                (FinInvoiceTable.id eq id) and
                    (FinInvoiceTable.status eq 0.toShort()) and
                    FinInvoiceTable.notDeleted()
            }) {
                it[FinInvoiceTable.status] = 1.toShort()
                it[FinInvoiceTable.invoicedAt] = now
                if (remarkInput != null) it[FinInvoiceTable.remark] = remarkInput.trim().take(255)
            }
            if (rows == 0) bizError(ErrorCodes.CONFLICT, "当前发票状态不可开具")
        }
        return loadInvoiceById(id)
    }

    suspend fun redFlushInvoice(id: Long, req: InvoiceRemarkRequest): InvoiceDto {
        val now = TimeUtils.now()
        val remarkInput = req.remark
        dbTx {
            val row = FinInvoiceTable.selectAll()
                .where { (FinInvoiceTable.id eq id) and FinInvoiceTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?: bizError(ErrorCodes.NOT_FOUND, "发票不存在")
            if (row[FinInvoiceTable.status].toInt() != 1) {
                bizError(ErrorCodes.CONFLICT, "当前发票状态不可红冲")
            }
            val rows = FinInvoiceTable.updateAudited({
                (FinInvoiceTable.id eq id) and
                    (FinInvoiceTable.status eq 1.toShort()) and
                    FinInvoiceTable.notDeleted()
            }) {
                it[FinInvoiceTable.status] = 2.toShort()
                it[FinInvoiceTable.redFlushedAt] = now
                if (remarkInput != null) it[FinInvoiceTable.remark] = remarkInput.trim().take(255)
            }
            if (rows == 0) bizError(ErrorCodes.CONFLICT, "当前发票状态不可红冲")
        }
        return loadInvoiceById(id)
    }

    private suspend fun loadInvoiceById(id: Long): InvoiceDto = dbQuery {
        FinInvoiceTable.selectAll()
            .where { (FinInvoiceTable.id eq id) and FinInvoiceTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.toInvoiceSnapshot()
            ?.toDto()
    } ?: bizError(ErrorCodes.NOT_FOUND, "发票不存在")

    // ==================== 日期过滤辅助 ====================

    private fun parseStartBound(raw: String?): LocalDateTime? {
        val text = raw?.trim().orEmpty()
        if (text.isEmpty()) return null
        return if (text.contains('T')) TimeUtils.parseIso(text) else TimeUtils.parseDateStart(text)
    }

    private fun parseEndBound(raw: String?): LocalDateTime? {
        val text = raw?.trim().orEmpty()
        if (text.isEmpty()) return null
        return if (text.contains('T')) TimeUtils.parseIso(text) else TimeUtils.parseDateEnd(text)
    }
}
