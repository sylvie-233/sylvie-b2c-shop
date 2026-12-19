package com.sylvie.shop.payment.application

import com.sylvie.shop.payment.api.CreatePaymentCommand
import com.sylvie.shop.payment.api.InvoiceApplyCommand
import com.sylvie.shop.payment.api.InvoiceSnapshot
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.PaymentSnapshot
import com.sylvie.shop.payment.api.PaymentSucceededEvent
import com.sylvie.shop.payment.api.RefundCommand
import com.sylvie.shop.payment.api.RefundFailedEvent
import com.sylvie.shop.payment.api.RefundResult
import com.sylvie.shop.payment.api.RefundSnapshot
import com.sylvie.shop.payment.api.RefundSucceededEvent
import com.sylvie.shop.payment.infrastructure.FinInvoiceTable
import com.sylvie.shop.payment.infrastructure.PayCallbackLogTable
import com.sylvie.shop.payment.infrastructure.PayPaymentTable
import com.sylvie.shop.payment.infrastructure.PayRefundTable
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.mq.EventPayloads
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.mq.Topics
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.support.PayChannelAdapter
import com.sylvie.shop.platform.support.PayCreateRequest
import com.sylvie.shop.platform.support.RefundChannelRequest
import com.sylvie.shop.platform.support.RefundChannelResult
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import java.math.BigDecimal
import java.time.LocalDateTime

private val EMAIL_REGEX = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")

internal data class RefundReservation(
    val refundId: Long,
    val refundNo: String,
    val paymentNo: String,
    val paymentChannel: Int,
    val paymentTransactionNo: String,
    val orderNo: String,
    val userId: Long,
    val amount: BigDecimal,
    val afterSaleNo: String,
    val reason: String,
)

internal sealed interface ReserveOutcome {
    data class Reserved(val data: RefundReservation) : ReserveOutcome
    data class Existing(val snapshot: RefundSnapshot) : ReserveOutcome
}

/**
 * 支付核心服务：支付单创建/模拟支付/回调处理/退款/发票，同时实现对外端口 PaymentApi。
 * 说明：PaymentApi 为同步接口（订单/售后模块在协程中调用），因此数据库操作使用 dbTxBlocking；
 * 管理后台查询/导入服务（FinanceAdminService）为挂起函数，使用 dbTx/dbQuery。
 */
class PaymentService(
    private val payChannelAdapter: PayChannelAdapter,
    private val eventPublisher: EventPublisher,
    private val bizNoGenerator: BizNoGenerator,
) : PaymentApi {

    private val log = LoggerFactory.getLogger(PaymentService::class.java)

    // ==================== 支付单 ====================

    override fun createPayment(cmd: CreatePaymentCommand): PaymentSnapshot {
        if (cmd.channel != 1 && cmd.channel != 2) {
            bizError(ErrorCodes.PAYMENT_CHANNEL_UNSUPPORTED, "不支持的支付渠道")
        }
        if (cmd.tradeType !in 0..3) paramError("不支持的交易类型", "tradeType")
        val orderNo = cmd.orderNo.trim()
        if (orderNo.isEmpty()) paramError("订单号不能为空", "orderNo")
        if (orderNo.length > 32) paramError("订单号过长", "orderNo")
        val amount = Money.of(cmd.amount)
        if (amount.signum() <= 0) paramError("支付金额必须大于 0", "amount")
        val subject = cmd.subject.trim().ifBlank { "订单支付 $orderNo" }.take(128)

        // 先校验重复支付并关闭旧待支付单，避免旧收银台继续可付
        dbTxBlocking {
            val paidCount = PayPaymentTable.selectAll().where {
                (PayPaymentTable.orderNo eq orderNo) and
                    (PayPaymentTable.status eq 1.toShort()) and
                    PayPaymentTable.notDeleted()
            }.count()
            if (paidCount > 0) bizError(ErrorCodes.DUPLICATE_PAYMENT, "订单已支付")
            PayPaymentTable.updateAudited({
                (PayPaymentTable.orderNo eq orderNo) and
                    (PayPaymentTable.status eq 0.toShort()) and
                    PayPaymentTable.notDeleted()
            }) {
                it[PayPaymentTable.status] = 2.toShort()
            }
        }

        val paymentNo = bizNoGenerator.next("PAY").take(32)
        val response = try {
            payChannelAdapter.createPayment(
                PayCreateRequest(
                    paymentNo = paymentNo,
                    orderNo = orderNo,
                    amount = amount,
                    subject = subject,
                    channel = cmd.channel,
                    tradeType = cmd.tradeType,
                    clientIp = cmd.clientIp.take(45),
                    notifyUrl = cmd.notifyUrl,
                    returnUrl = cmd.returnUrl,
                    expireAt = cmd.expireAt,
                )
            )
        } catch (e: BizException) {
            throw e
        } catch (e: Exception) {
            log.error("发起支付失败 paymentNo={} orderNo={}: {}", paymentNo, orderNo, e.message)
            throw BizException(ErrorCodes.PAYMENT_CHANNEL_ERROR, "发起支付失败: ${e.message ?: "渠道异常"}")
        }

        dbTxBlocking {
            val paidCount = PayPaymentTable.selectAll().where {
                (PayPaymentTable.orderNo eq orderNo) and
                    (PayPaymentTable.status eq 1.toShort()) and
                    PayPaymentTable.notDeleted()
            }.count()
            if (paidCount > 0) bizError(ErrorCodes.DUPLICATE_PAYMENT, "订单已支付")
            val newId = PayPaymentTable.insertAudited {
                it[PayPaymentTable.paymentNo] = paymentNo
                it[PayPaymentTable.orderId] = cmd.orderId
                it[PayPaymentTable.orderNo] = orderNo
                it[PayPaymentTable.userId] = cmd.userId
                it[PayPaymentTable.channel] = cmd.channel.toShort()
                it[PayPaymentTable.tradeType] = cmd.tradeType.toShort()
                it[PayPaymentTable.amount] = amount
                it[PayPaymentTable.status] = 0.toShort()
                it[PayPaymentTable.refundedAmount] = Money.ZERO
                it[PayPaymentTable.transactionNo] = null
                it[PayPaymentTable.payUrl] = response.payUrl.take(1024)
                it[PayPaymentTable.provider] = payChannelAdapter.provider.take(16)
                it[PayPaymentTable.paidAt] = null
                it[PayPaymentTable.expireAt] = cmd.expireAt
                it[PayPaymentTable.clientIp] = cmd.clientIp.take(45)
                it[PayPaymentTable.callbackJson] = null
                it[PayPaymentTable.errorMsg] = ""
            } get PayPaymentTable.id
            // 并发场景下，确保同订单仅保留当前这一笔待支付单
            PayPaymentTable.updateAudited({
                (PayPaymentTable.orderNo eq orderNo) and
                    (PayPaymentTable.status eq 0.toShort()) and
                    (PayPaymentTable.id neq newId) and
                    PayPaymentTable.notDeleted()
            }) {
                it[PayPaymentTable.status] = 2.toShort()
            }
        }
        return getPayment(paymentNo) ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
    }

    override fun getPayment(paymentNo: String): PaymentSnapshot? {
        val no = paymentNo.trim()
        if (no.isEmpty()) return null
        return dbTxBlocking {
            PayPaymentTable.selectAll()
                .where { (PayPaymentTable.paymentNo eq no) and PayPaymentTable.notDeleted() }
                .orderBy(PayPaymentTable.id to SortOrder.DESC)
                .limit(1)
                .firstOrNull()
                ?.toPaymentSnapshot()
        }
    }

    override fun getPaymentByOrder(orderNo: String): PaymentSnapshot? {
        val no = orderNo.trim()
        if (no.isEmpty()) return null
        return dbTxBlocking {
            val paid = PayPaymentTable.selectAll()
                .where {
                    (PayPaymentTable.orderNo eq no) and
                        (PayPaymentTable.status eq 1.toShort()) and
                        PayPaymentTable.notDeleted()
                }
                .orderBy(PayPaymentTable.id to SortOrder.DESC)
                .limit(1)
                .firstOrNull()
            if (paid != null) {
                paid.toPaymentSnapshot()
            } else {
                PayPaymentTable.selectAll()
                    .where { (PayPaymentTable.orderNo eq no) and PayPaymentTable.notDeleted() }
                    .orderBy(PayPaymentTable.id to SortOrder.DESC)
                    .limit(1)
                    .firstOrNull()
                    ?.toPaymentSnapshot()
            }
        }
    }

    override fun queryPayment(paymentNo: String): PaymentSnapshot =
        getPayment(paymentNo) ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")

    override fun mockPay(paymentNo: String): PaymentSnapshot {
        if (payChannelAdapter.provider != "mock") {
            bizError(ErrorCodes.PAYMENT_CHANNEL_UNSUPPORTED, "当前支付渠道不支持模拟支付")
        }
        val payment = getPayment(paymentNo) ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
        if (payment.status == 1) return payment
        if (payment.status != 0) bizError(ErrorCodes.PAYMENT_STATUS_INVALID, "当前支付单状态不可支付")
        val txNo = "MOCKTX${payment.paymentNo}"
        markSuccess(payment, txNo, TimeUtils.now(), "mock-pay", allowClosed = false)
        val latest = getPayment(payment.paymentNo) ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
        if (latest.status != 1) bizError(ErrorCodes.PAYMENT_STATUS_INVALID, "当前支付单状态不可支付")
        return latest
    }

    /**
     * 将支付单置为成功并在同一事务写 Outbox 事件。
     * @return true 表示本次实际更新并发布了事件；false 表示幂等命中（已处理或渠道流水号冲突）。
     */
    internal fun markSuccess(
        payment: PaymentSnapshot,
        txNo: String,
        paidAt: LocalDateTime,
        raw: String,
        allowClosed: Boolean = true,
    ): Boolean {
        val safeTxNo = txNo.trim().take(64)
        return try {
            dbTxBlocking {
                val duplicate = PayPaymentTable.selectAll().where {
                    (PayPaymentTable.channel eq payment.channel.toShort()) and
                        (PayPaymentTable.transactionNo eq safeTxNo) and
                        (PayPaymentTable.id neq payment.id) and
                        PayPaymentTable.notDeleted()
                }.limit(1).firstOrNull()
                if (duplicate != null) {
                    log.warn(
                        "渠道流水号 {} 已被支付单 {} 占用，支付单 {} 视为已处理",
                        safeTxNo, duplicate[PayPaymentTable.paymentNo], payment.paymentNo,
                    )
                    return@dbTxBlocking false
                }
                val statusCondition: Op<Boolean> = if (allowClosed) {
                    PayPaymentTable.status inList listOf(0.toShort(), 2.toShort())
                } else {
                    PayPaymentTable.status eq 0.toShort()
                }
                val rows = PayPaymentTable.updateAudited({
                    (PayPaymentTable.id eq payment.id) and statusCondition and PayPaymentTable.notDeleted()
                }) {
                    it[PayPaymentTable.status] = 1.toShort()
                    it[PayPaymentTable.transactionNo] = safeTxNo
                    it[PayPaymentTable.paidAt] = paidAt
                    it[PayPaymentTable.callbackJson] = raw.take(15000)
                    it[PayPaymentTable.errorMsg] = ""
                }
                if (rows == 0) {
                    log.info("支付单 {} 已处理，跳过重复置成功", payment.paymentNo)
                    return@dbTxBlocking false
                }
                eventPublisher.publish(
                    Topics.PAYMENT_SUCCEEDED,
                    EventPayloads.encode(
                        PaymentSucceededEvent(
                            paymentNo = payment.paymentNo,
                            orderNo = payment.orderNo,
                            userId = payment.userId,
                            amount = Money.format(payment.amount),
                            channel = payment.channel,
                            transactionNo = safeTxNo,
                            paidAt = TimeUtils.formatIsoRequired(paidAt),
                        )
                    ),
                )
                true
            }
        } catch (e: Exception) {
            if (isDuplicateKeyError(e)) {
                log.warn("支付单 {} 置成功时渠道流水号 {} 冲突，视为已处理", payment.paymentNo, safeTxNo)
                false
            } else {
                throw e
            }
        }
    }

    // ==================== 回调 ====================

    /**
     * 处理渠道异步回调：验签 → 校验金额/渠道 → 幂等推进支付单 → 写回调日志。
     * 验签失败严禁修改支付单状态。
     */
    fun handleCallback(channel: Int, headers: Map<String, String>, body: String): Boolean {
        if (channel != 1 && channel != 2) {
            bizError(ErrorCodes.PAYMENT_CHANNEL_UNSUPPORTED, "不支持的支付渠道")
        }
        val notifyId = extractNotifyId(headers)
        val parsed = try {
            payChannelAdapter.parseCallback(channel, headers, body)
        } catch (e: BizException) {
            writeCallbackLog(channel, notifyId, "", body, headers, 0, "验签异常: ${e.message ?: "渠道解析失败"}")
            throw e
        } catch (e: Exception) {
            writeCallbackLog(channel, notifyId, "", body, headers, 0, "验签异常: ${e.message ?: "渠道解析失败"}")
            throw BizException(ErrorCodes.CALLBACK_SIGNATURE_INVALID, "回调验签失败")
        }
        if (parsed == null) {
            writeCallbackLog(channel, notifyId, "", body, headers, 0, "验签失败")
            bizError(ErrorCodes.CALLBACK_SIGNATURE_INVALID, "回调验签失败")
        }

        val paymentNo = parsed.paymentNo.trim()
        val payment = getPayment(paymentNo)
        if (payment == null) {
            writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "支付单不存在")
            bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
        }
        if (payment.channel != channel) {
            writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "支付渠道与支付单不一致")
            bizError(ErrorCodes.PAYMENT_AMOUNT_MISMATCH, "回调渠道与支付单不一致")
        }
        val callbackAmount = Money.of(parsed.amount)
        if (payment.amount.compareTo(callbackAmount) != 0) {
            writeCallbackLog(
                channel, notifyId, paymentNo, body, headers, 1,
                "回调金额不一致 system=${Money.format(payment.amount)} channel=${Money.format(callbackAmount)}",
            )
            bizError(ErrorCodes.PAYMENT_AMOUNT_MISMATCH, "回调金额与支付单不一致")
        }

        when (payment.status) {
            1 -> {
                writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "重复回调")
                return true
            }
            3, 4 -> {
                writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "重复回调（支付单已退款）")
                return true
            }
            2 -> {
                if (!parsed.success) {
                    writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "支付未成功")
                    return true
                }
                val txNo = parsed.transactionNo.trim().ifBlank { "CB$paymentNo" }
                return try {
                    val updated = markSuccess(payment, txNo, parsed.paidAt, body, allowClosed = true)
                    writeCallbackLog(
                        channel, notifyId, paymentNo, body, headers, 1,
                        if (updated) "支付成功（关单后回调）" else "重复回调",
                    )
                    true
                } catch (e: Exception) {
                    writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "处理失败: ${e.message ?: e.javaClass.simpleName}")
                    throw e
                }
            }
            0 -> {
                if (!parsed.success) {
                    writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "支付未成功")
                    return true
                }
                val txNo = parsed.transactionNo.trim().ifBlank { "CB$paymentNo" }
                return try {
                    val updated = markSuccess(payment, txNo, parsed.paidAt, body, allowClosed = true)
                    writeCallbackLog(
                        channel, notifyId, paymentNo, body, headers, 1,
                        if (updated) "支付成功" else "重复回调",
                    )
                    true
                } catch (e: Exception) {
                    writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "处理失败: ${e.message ?: e.javaClass.simpleName}")
                    throw e
                }
            }
            else -> {
                writeCallbackLog(channel, notifyId, paymentNo, body, headers, 1, "未知支付状态: ${payment.status}")
                return true
            }
        }
    }

    private fun extractNotifyId(headers: Map<String, String>): String {
        val names = listOf("wechatpay-notify-id", "x-alipay-notify-id", "x-notify-id", "notify-id")
        for (name in names) {
            val hit = headers.entries.firstOrNull { it.key.equals(name, ignoreCase = true) }?.value?.trim()
            if (!hit.isNullOrEmpty()) return hit.take(64)
        }
        return ""
    }

    private fun writeCallbackLog(
        channel: Int,
        notifyId: String,
        paymentNo: String,
        body: String,
        headers: Map<String, String>,
        verifyResult: Int,
        processResult: String,
    ) {
        val headersJson = runCatching {
            ShopJson.encodeToString(MapSerializer(String.serializer(), String.serializer()), headers)
        }.getOrDefault("{}")
        runCatching {
            dbTxBlocking {
                PayCallbackLogTable.insertAudited {
                    it[PayCallbackLogTable.channel] = channel.toShort()
                    it[PayCallbackLogTable.notifyId] = notifyId.take(64)
                    it[PayCallbackLogTable.paymentNo] = paymentNo.take(32)
                    it[PayCallbackLogTable.body] = body.take(15000)
                    it[PayCallbackLogTable.headersJson] = headersJson.take(15000)
                    it[PayCallbackLogTable.verifyResult] = verifyResult.toShort()
                    it[PayCallbackLogTable.processResult] = processResult.take(255)
                }
            }
        }.onFailure { log.warn("写支付回调日志失败 paymentNo={}: {}", paymentNo, it.message) }
    }

    private fun isDuplicateKeyError(error: Throwable): Boolean {
        var current: Throwable? = error
        var depth = 0
        while (current != null && depth < 8) {
            if (current is java.sql.SQLIntegrityConstraintViolationException) return true
            if (current is java.sql.SQLException && current.sqlState?.startsWith("23") == true) return true
            val message = current.message
            if (message != null &&
                (message.contains("Duplicate entry", ignoreCase = true) ||
                    message.contains("UNIQUE constraint failed", ignoreCase = true))
            ) {
                return true
            }
            current = current.cause
            depth++
        }
        return false
    }

    // ==================== 退款 ====================

    override fun createRefund(cmd: RefundCommand): RefundResult {
        val amount = Money.of(cmd.amount)
        if (amount.signum() <= 0) paramError("退款金额必须大于 0", "amount")
        val reason = cmd.reason.trim().ifBlank { "退款" }.take(255)
        val afterSaleNo = cmd.afterSaleNo.trim().take(32)
        val operatorType = if (cmd.operatorType in 0..2) cmd.operatorType else 0
        val paymentNoInput = cmd.paymentNo.trim()
        val orderNoInput = cmd.orderNo.trim()

        val payment = if (paymentNoInput.isNotEmpty()) {
            getPayment(paymentNoInput) ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
        } else {
            getPaymentByOrder(orderNoInput) ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "订单无可用支付单")
        }
        if (orderNoInput.isNotEmpty() && payment.orderNo != orderNoInput) {
            paramError("支付单与订单不匹配", "paymentNo")
        }
        val paymentId = payment.id
        val refundNo = bizNoGenerator.next("REF").take(32)

        val outcome = dbTxBlocking {
            // 先锁定支付单，串行化同一支付单的退款判定
            val lockedPay = PayPaymentTable.selectAll().where {
                (PayPaymentTable.id eq paymentId) and PayPaymentTable.notDeleted()
            }.forUpdate(ForUpdateOption.ForUpdate).firstOrNull()
                ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")

            // 同售后单幂等：先于支付状态校验，避免已全额退款后重复调用被误判失败
            if (afterSaleNo.isNotEmpty()) {
                var existingCond: Op<Boolean> = (PayRefundTable.afterSaleNo eq afterSaleNo) and
                    (PayRefundTable.status inList listOf(0.toShort(), 1.toShort(), 2.toShort())) and
                    PayRefundTable.notDeleted()
                if (orderNoInput.isNotEmpty()) {
                    existingCond = existingCond and (PayRefundTable.orderNo eq orderNoInput)
                }
                val existing = PayRefundTable.selectAll().where { existingCond }
                    .orderBy(PayRefundTable.id to SortOrder.DESC)
                    .limit(1)
                    .firstOrNull()
                if (existing != null) {
                    return@dbTxBlocking ReserveOutcome.Existing(existing.toRefundSnapshot())
                }
            }

            val payStatus = lockedPay[PayPaymentTable.status].toInt()
            if (payStatus != 1 && payStatus != 4) bizError(ErrorCodes.REFUND_FAILED, "当前支付状态不可退款")
            val payAmount = Money.of(lockedPay[PayPaymentTable.amount])
            val refunded = Money.of(lockedPay[PayPaymentTable.refundedAmount])
            if (refunded.add(amount).compareTo(payAmount) > 0) {
                bizError(ErrorCodes.REFUND_FAILED, "退款金额超过可退余额")
            }
            val pendingCount = PayRefundTable.selectAll().where {
                (PayRefundTable.orderNo eq lockedPay[PayPaymentTable.orderNo]) and
                    (PayRefundTable.status inList listOf(0.toShort(), 1.toShort())) and
                    PayRefundTable.notDeleted()
            }.count()
            if (pendingCount > 0) bizError(ErrorCodes.REFUND_STATUS_INVALID, "存在处理中的退款单")

            val newId = PayRefundTable.insertAudited {
                it[PayRefundTable.refundNo] = refundNo
                it[PayRefundTable.paymentId] = paymentId
                it[PayRefundTable.paymentNo] = lockedPay[PayPaymentTable.paymentNo]
                it[PayRefundTable.orderId] = lockedPay[PayPaymentTable.orderId]
                it[PayRefundTable.orderNo] = lockedPay[PayPaymentTable.orderNo]
                it[PayRefundTable.afterSaleId] = 0
                it[PayRefundTable.afterSaleNo] = afterSaleNo
                it[PayRefundTable.userId] = lockedPay[PayPaymentTable.userId]
                it[PayRefundTable.channel] = lockedPay[PayPaymentTable.channel].toShort()
                it[PayRefundTable.amount] = amount
                it[PayRefundTable.reason] = reason
                it[PayRefundTable.status] = 0.toShort()
                it[PayRefundTable.channelRefundNo] = null
                it[PayRefundTable.errorMsg] = ""
                it[PayRefundTable.retryCount] = 0
                it[PayRefundTable.operatorType] = operatorType.toShort()
                it[PayRefundTable.operatorId] = cmd.operatorId
                it[PayRefundTable.processedAt] = null
                it[PayRefundTable.finishedAt] = null
            } get PayRefundTable.id
            ReserveOutcome.Reserved(
                RefundReservation(
                    refundId = newId,
                    refundNo = refundNo,
                    paymentNo = lockedPay[PayPaymentTable.paymentNo],
                    paymentChannel = lockedPay[PayPaymentTable.channel].toInt(),
                    paymentTransactionNo = lockedPay[PayPaymentTable.transactionNo] ?: "",
                    orderNo = lockedPay[PayPaymentTable.orderNo],
                    userId = lockedPay[PayPaymentTable.userId],
                    amount = amount,
                    afterSaleNo = afterSaleNo,
                    reason = reason,
                )
            )
        }

        when (outcome) {
            is ReserveOutcome.Existing -> {
                val snapshot = outcome.snapshot
                val success = snapshot.status == 2
                val message = when {
                    success -> "退款已完成"
                    snapshot.status == 3 -> snapshot.errorMsg.ifBlank { "退款失败" }
                    else -> "退款处理中"
                }
                return RefundResult(success = success, refund = snapshot, message = message)
            }
            is ReserveOutcome.Reserved -> {
                val res = outcome.data
                val channelResult = callChannelRefund(
                    res.refundNo, res.paymentNo, res.paymentTransactionNo,
                    res.amount, res.reason, res.paymentChannel,
                )
                if (channelResult.success) {
                    dbTxBlocking {
                        val lockedPay = PayPaymentTable.selectAll().where {
                            (PayPaymentTable.id eq paymentId) and PayPaymentTable.notDeleted()
                        }.forUpdate(ForUpdateOption.ForUpdate).firstOrNull()
                        val now = TimeUtils.now()
                        val rows = PayRefundTable.updateAudited({
                            (PayRefundTable.id eq res.refundId) and
                                (PayRefundTable.status inList listOf(0.toShort(), 1.toShort())) and
                                PayRefundTable.notDeleted()
                        }) {
                            it[PayRefundTable.status] = 2.toShort()
                            it[PayRefundTable.channelRefundNo] = channelResult.channelRefundNo.trim().take(64).ifEmpty { null }
                            it[PayRefundTable.errorMsg] = ""
                            it[PayRefundTable.processedAt] = now
                            it[PayRefundTable.finishedAt] = now
                        }
                        if (rows == 0) {
                            log.warn("退款单 {} 状态已变更，跳过成功状态回写", res.refundNo)
                            return@dbTxBlocking
                        }
                        applyRefundToPayment(lockedPay, res.amount)
                        eventPublisher.publish(
                            Topics.PAYMENT_REFUND_SUCCEEDED,
                            EventPayloads.encode(
                                RefundSucceededEvent(
                                    refundNo = res.refundNo,
                                    paymentNo = res.paymentNo,
                                    orderNo = res.orderNo,
                                    afterSaleNo = res.afterSaleNo,
                                    userId = res.userId,
                                    amount = Money.format(res.amount),
                                    finishedAt = TimeUtils.formatIsoRequired(now),
                                )
                            ),
                        )
                    }
                    val snapshot = getRefundSnapshotById(res.refundId)
                        ?: bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
                    val success = snapshot.status == 2
                    val message = when {
                        success -> channelResult.message.ifBlank { "退款成功" }
                        snapshot.status == 3 -> snapshot.errorMsg.ifBlank { "退款失败" }
                        else -> "退款处理中"
                    }
                    return RefundResult(success = success, refund = snapshot, message = message)
                } else {
                    val message = channelResult.message.trim().ifBlank { "渠道退款失败" }.take(255)
                    dbTxBlocking {
                        val now = TimeUtils.now()
                        val rows = PayRefundTable.updateAudited({
                            (PayRefundTable.id eq res.refundId) and
                                (PayRefundTable.status inList listOf(0.toShort(), 1.toShort())) and
                                PayRefundTable.notDeleted()
                        }) {
                            it[PayRefundTable.status] = 3.toShort()
                            it[PayRefundTable.errorMsg] = message
                            it[PayRefundTable.retryCount] = 1
                            it[PayRefundTable.processedAt] = now
                            it[PayRefundTable.finishedAt] = now
                        }
                        if (rows == 0) {
                            log.warn("退款单 {} 状态已变更，跳过失败状态回写", res.refundNo)
                            return@dbTxBlocking
                        }
                        eventPublisher.publish(
                            Topics.PAYMENT_REFUND_FAILED,
                            EventPayloads.encode(
                                RefundFailedEvent(
                                    refundNo = res.refundNo,
                                    paymentNo = res.paymentNo,
                                    orderNo = res.orderNo,
                                    afterSaleNo = res.afterSaleNo,
                                    userId = res.userId,
                                    amount = Money.format(res.amount),
                                    reason = message,
                                )
                            ),
                        )
                    }
                    val snapshot = getRefundSnapshotById(res.refundId)
                        ?: bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
                    val success = snapshot.status == 2
                    val resultMessage = when {
                        success -> "退款已完成"
                        snapshot.status == 3 -> snapshot.errorMsg.ifBlank { message }
                        else -> "退款处理中"
                    }
                    return RefundResult(success = success, refund = snapshot, message = resultMessage)
                }
            }
        }
        throw IllegalStateException("unexpected refund outcome")
    }

    override fun retryRefund(refundNo: String): RefundResult {
        val no = refundNo.trim()
        if (no.isEmpty()) bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
        val located = dbTxBlocking {
            PayRefundTable.selectAll()
                .where { (PayRefundTable.refundNo eq no) and PayRefundTable.notDeleted() }
                .orderBy(PayRefundTable.id to SortOrder.DESC)
                .limit(1)
                .firstOrNull()
        } ?: bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
        val refundId = located[PayRefundTable.id]
        val paymentId = located[PayRefundTable.paymentId]

        // 整段在单事务内持行锁完成：并发重试会串行化，后到者看到最终状态而非重复调用渠道
        return dbTxBlocking {
            // 统一锁顺序：先支付单后退款单，避免与创建退款流程死锁
            val lockedPay = PayPaymentTable.selectAll().where {
                (PayPaymentTable.id eq paymentId) and PayPaymentTable.notDeleted()
            }.forUpdate(ForUpdateOption.ForUpdate).firstOrNull()
                ?: bizError(ErrorCodes.PAYMENT_NOT_FOUND, "支付单不存在")
            val row = PayRefundTable.selectAll().where {
                (PayRefundTable.id eq refundId) and PayRefundTable.notDeleted()
            }.forUpdate(ForUpdateOption.ForUpdate).firstOrNull()
                ?: bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
            val currentStatus = row[PayRefundTable.status].toInt()
            if (currentStatus != 3 && currentStatus != 1) {
                bizError(ErrorCodes.REFUND_STATUS_INVALID, "当前退款状态不可重试")
            }
            val payStatus = lockedPay[PayPaymentTable.status].toInt()
            if (payStatus != 1 && payStatus != 4) bizError(ErrorCodes.REFUND_FAILED, "当前支付状态不可退款")
            val refundAmount = Money.of(row[PayRefundTable.amount])
            val payAmount = Money.of(lockedPay[PayPaymentTable.amount])
            val refunded = Money.of(lockedPay[PayPaymentTable.refundedAmount])
            if (refunded.add(refundAmount).compareTo(payAmount) > 0) {
                bizError(ErrorCodes.REFUND_FAILED, "退款金额超过可退余额")
            }
            val otherPending = PayRefundTable.selectAll().where {
                (PayRefundTable.orderNo eq row[PayRefundTable.orderNo]) and
                    (PayRefundTable.status inList listOf(0.toShort(), 1.toShort())) and
                    (PayRefundTable.id neq refundId) and
                    PayRefundTable.notDeleted()
            }.count()
            if (otherPending > 0) bizError(ErrorCodes.REFUND_STATUS_INVALID, "存在处理中的退款单")

            val oldRetry = row[PayRefundTable.retryCount]
            val newRetry = oldRetry + 1
            val claimNow = TimeUtils.now()
            val claimed = PayRefundTable.updateAudited({
                (PayRefundTable.id eq refundId) and
                    (PayRefundTable.status inList listOf(3.toShort(), 1.toShort())) and
                    (PayRefundTable.retryCount eq oldRetry) and
                    PayRefundTable.notDeleted()
            }) {
                it[PayRefundTable.status] = 1.toShort()
                it[PayRefundTable.retryCount] = newRetry
                it[PayRefundTable.errorMsg] = ""
                it[PayRefundTable.processedAt] = claimNow
                it[PayRefundTable.finishedAt] = null
            }
            if (claimed == 0) bizError(ErrorCodes.REFUND_STATUS_INVALID, "退款状态已变更，请刷新后重试")

            val refundNoValue = row[PayRefundTable.refundNo]
            val paymentNoValue = row[PayRefundTable.paymentNo]
            val orderNoValue = row[PayRefundTable.orderNo]
            val afterSaleNoValue = row[PayRefundTable.afterSaleNo]
            val userIdValue = row[PayRefundTable.userId]
            val reasonValue = row[PayRefundTable.reason]
            val channelValue = lockedPay[PayPaymentTable.channel].toInt()
            val txNoValue = lockedPay[PayPaymentTable.transactionNo] ?: ""

            val channelResult = callChannelRefund(
                refundNoValue, paymentNoValue, txNoValue,
                refundAmount, reasonValue, channelValue,
            )
            if (channelResult.success) {
                val finishNow = TimeUtils.now()
                val rows = PayRefundTable.updateAudited({
                    (PayRefundTable.id eq refundId) and
                        (PayRefundTable.status eq 1.toShort()) and
                        PayRefundTable.notDeleted()
                }) {
                    it[PayRefundTable.status] = 2.toShort()
                    it[PayRefundTable.channelRefundNo] = channelResult.channelRefundNo.trim().take(64).ifEmpty { null }
                    it[PayRefundTable.errorMsg] = ""
                    it[PayRefundTable.processedAt] = finishNow
                    it[PayRefundTable.finishedAt] = finishNow
                }
                if (rows > 0) {
                    applyRefundToPayment(lockedPay, refundAmount)
                    eventPublisher.publish(
                        Topics.PAYMENT_REFUND_SUCCEEDED,
                        EventPayloads.encode(
                            RefundSucceededEvent(
                                refundNo = refundNoValue,
                                paymentNo = paymentNoValue,
                                orderNo = orderNoValue,
                                afterSaleNo = afterSaleNoValue,
                                userId = userIdValue,
                                amount = Money.format(refundAmount),
                                finishedAt = TimeUtils.formatIsoRequired(finishNow),
                            )
                        ),
                    )
                } else {
                    log.warn("退款单 {} 重试成功时状态已变更，跳过状态回写", refundNoValue)
                }
                val snapshot = PayRefundTable.selectAll()
                    .where { (PayRefundTable.id eq refundId) and PayRefundTable.notDeleted() }
                    .limit(1)
                    .firstOrNull()
                    ?.toRefundSnapshot()
                    ?: bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
                val success = snapshot.status == 2
                val message = when {
                    success -> channelResult.message.ifBlank { "退款成功" }
                    snapshot.status == 3 -> snapshot.errorMsg.ifBlank { "退款失败" }
                    else -> "退款处理中"
                }
                RefundResult(success = success, refund = snapshot, message = message)
            } else {
                val message = channelResult.message.trim().ifBlank { "渠道退款失败" }.take(255)
                val finishNow = TimeUtils.now()
                val rows = PayRefundTable.updateAudited({
                    (PayRefundTable.id eq refundId) and
                        (PayRefundTable.status eq 1.toShort()) and
                        PayRefundTable.notDeleted()
                }) {
                    it[PayRefundTable.status] = 3.toShort()
                    it[PayRefundTable.errorMsg] = message
                    it[PayRefundTable.finishedAt] = finishNow
                }
                if (rows > 0) {
                    eventPublisher.publish(
                        Topics.PAYMENT_REFUND_FAILED,
                        EventPayloads.encode(
                            RefundFailedEvent(
                                refundNo = refundNoValue,
                                paymentNo = paymentNoValue,
                                orderNo = orderNoValue,
                                afterSaleNo = afterSaleNoValue,
                                userId = userIdValue,
                                amount = Money.format(refundAmount),
                                reason = message,
                            )
                        ),
                    )
                } else {
                    log.warn("退款单 {} 重试失败时状态已变更，跳过失败状态回写", refundNoValue)
                }
                val snapshot = PayRefundTable.selectAll()
                    .where { (PayRefundTable.id eq refundId) and PayRefundTable.notDeleted() }
                    .limit(1)
                    .firstOrNull()
                    ?.toRefundSnapshot()
                    ?: bizError(ErrorCodes.REFUND_NOT_FOUND, "退款单不存在")
                val success = snapshot.status == 2
                val resultMessage = when {
                    success -> "退款已完成"
                    snapshot.status == 3 -> snapshot.errorMsg.ifBlank { message }
                    else -> "退款处理中"
                }
                RefundResult(success = success, refund = snapshot, message = resultMessage)
            }
        }
    }

    private fun callChannelRefund(
        refundNo: String,
        paymentNo: String,
        transactionNo: String,
        amount: BigDecimal,
        reason: String,
        channel: Int,
    ): RefundChannelResult {
        return try {
            payChannelAdapter.refund(
                RefundChannelRequest(
                    refundNo = refundNo,
                    paymentNo = paymentNo,
                    transactionNo = transactionNo,
                    amount = amount,
                    reason = reason,
                    channel = channel,
                )
            )
        } catch (e: BizException) {
            log.warn("渠道退款失败 refundNo={}: {}", refundNo, e.message)
            RefundChannelResult(success = false, message = e.message ?: "渠道退款失败")
        } catch (e: Exception) {
            log.error("渠道退款异常 refundNo={}: {}", refundNo, e.message)
            RefundChannelResult(success = false, message = e.message ?: "渠道退款异常")
        }
    }

    private fun applyRefundToPayment(lockedPay: ResultRow?, amount: BigDecimal) {
        if (lockedPay == null) {
            log.warn("退款成功但支付单记录不存在，跳过退款累计回写")
            return
        }
        val payNo = lockedPay[PayPaymentTable.paymentNo]
        val payStatus = lockedPay[PayPaymentTable.status].toInt()
        if (payStatus != 1 && payStatus != 4) {
            log.warn("支付单 {} 当前状态 {} 非可退款状态，跳过退款累计回写", payNo, payStatus)
            return
        }
        val total = Money.of(lockedPay[PayPaymentTable.amount])
        val refunded = Money.of(lockedPay[PayPaymentTable.refundedAmount].add(amount))
        val newStatus = if (refunded.compareTo(total) >= 0) 3 else 4
        val rows = PayPaymentTable.updateAudited({
            (PayPaymentTable.id eq lockedPay[PayPaymentTable.id]) and
                (PayPaymentTable.status inList listOf(1.toShort(), 4.toShort())) and
                PayPaymentTable.notDeleted()
        }) {
            it[PayPaymentTable.refundedAmount] = refunded
            it[PayPaymentTable.status] = newStatus.toShort()
        }
        if (rows == 0) log.warn("支付单 {} 退款累计回写失败（状态可能已变化）", payNo)
    }

    private fun getRefundSnapshotById(id: Long): RefundSnapshot? = dbTxBlocking {
        PayRefundTable.selectAll()
            .where { (PayRefundTable.id eq id) and PayRefundTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.toRefundSnapshot()
    }

    override fun cancelPendingPayments(orderNo: String) {
        val no = orderNo.trim()
        if (no.isEmpty()) return
        dbTxBlocking {
            PayPaymentTable.updateAudited({
                (PayPaymentTable.orderNo eq no) and
                    (PayPaymentTable.status eq 0.toShort()) and
                    PayPaymentTable.notDeleted()
            }) {
                it[PayPaymentTable.status] = 2.toShort()
            }
        }
    }

    // ==================== 发票 ====================

    override fun applyInvoice(cmd: InvoiceApplyCommand): InvoiceSnapshot {
        val type = cmd.type
        if (type != 1 && type != 2) bizError(ErrorCodes.INVOICE_INVALID, "发票类型不合法")
        val title = cmd.title.trim()
        if (title.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "发票抬头不能为空")
        if (title.length > 128) bizError(ErrorCodes.INVOICE_INVALID, "发票抬头不能超过 128 字")
        val taxNo = cmd.taxNo.trim()
        if (type == 2 && taxNo.isEmpty()) bizError(ErrorCodes.INVOICE_INVALID, "企业发票必须填写税号")
        if (taxNo.length > 32) bizError(ErrorCodes.INVOICE_INVALID, "税号不能超过 32 位")
        val email = cmd.email.trim()
        if (email.isNotEmpty() && (email.length > 128 || !EMAIL_REGEX.matches(email))) {
            bizError(ErrorCodes.INVOICE_INVALID, "邮箱格式不正确")
        }
        val amount = Money.of(cmd.amount)
        if (amount.signum() < 0) bizError(ErrorCodes.INVOICE_INVALID, "开票金额不能为负数")
        val content = cmd.content.trim().ifBlank { "商品明细" }
        if (content.length > 128) bizError(ErrorCodes.INVOICE_INVALID, "发票内容不能超过 128 字")
        val orderNo = cmd.orderNo.trim()
        if (orderNo.isEmpty() && cmd.orderId <= 0) paramError("订单信息不能为空", "orderNo")
        if (orderNo.length > 32) bizError(ErrorCodes.INVOICE_INVALID, "订单号过长")

        val invoiceNo = bizNoGenerator.next("INV").take(32)
        val id = dbTxBlocking {
            val orderCond: Op<Boolean> = when {
                orderNo.isNotEmpty() && cmd.orderId > 0 ->
                    (FinInvoiceTable.orderNo eq orderNo) or (FinInvoiceTable.orderId eq cmd.orderId)
                orderNo.isNotEmpty() -> FinInvoiceTable.orderNo eq orderNo
                else -> FinInvoiceTable.orderId eq cmd.orderId
            }
            val cond: Op<Boolean> = (FinInvoiceTable.status inList listOf(0.toShort(), 1.toShort())) and
                orderCond and FinInvoiceTable.notDeleted()
            val exists = FinInvoiceTable.selectAll().where { cond }.count() > 0
            if (exists) bizError(ErrorCodes.CONFLICT, "该订单已申请发票")
            FinInvoiceTable.insertAudited {
                it[FinInvoiceTable.invoiceNo] = invoiceNo
                it[FinInvoiceTable.orderId] = cmd.orderId
                it[FinInvoiceTable.orderNo] = orderNo
                it[FinInvoiceTable.userId] = cmd.userId
                it[FinInvoiceTable.type] = type.toShort()
                it[FinInvoiceTable.title] = title
                it[FinInvoiceTable.taxNo] = taxNo
                it[FinInvoiceTable.email] = email
                it[FinInvoiceTable.amount] = amount
                it[FinInvoiceTable.content] = content
                it[FinInvoiceTable.status] = 0.toShort()
                it[FinInvoiceTable.invoicedAt] = null
                it[FinInvoiceTable.redFlushedAt] = null
                it[FinInvoiceTable.remark] = ""
            } get FinInvoiceTable.id
        }
        return getInvoiceSnapshotById(id) ?: bizError(ErrorCodes.NOT_FOUND, "发票不存在")
    }

    override fun getInvoiceByOrder(orderNo: String): InvoiceSnapshot? {
        val no = orderNo.trim()
        if (no.isEmpty()) return null
        return dbTxBlocking {
            FinInvoiceTable.selectAll()
                .where { (FinInvoiceTable.orderNo eq no) and FinInvoiceTable.notDeleted() }
                .orderBy(FinInvoiceTable.id to SortOrder.DESC)
                .limit(1)
                .firstOrNull()
                ?.toInvoiceSnapshot()
        }
    }

    private fun getInvoiceSnapshotById(id: Long): InvoiceSnapshot? = dbTxBlocking {
        FinInvoiceTable.selectAll()
            .where { (FinInvoiceTable.id eq id) and FinInvoiceTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.toInvoiceSnapshot()
    }
}
