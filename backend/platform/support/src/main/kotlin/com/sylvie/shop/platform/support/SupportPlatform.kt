package com.sylvie.shop.platform.support

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import kotlinx.serialization.Serializable
import org.slf4j.LoggerFactory
import java.math.BigDecimal
import java.time.LocalDateTime
import java.util.concurrent.ConcurrentHashMap

// ===================== 短信 =====================

interface SmsSender {
    val provider: String
    /** 发送模板短信；返回是否提交成功（验证码实际存 Redis，由业务模块校验）。 */
    fun send(mobile: String, templateCode: String, params: Map<String, String>): Boolean
}

/** 开发/Mock 短信：只记录日志，不实际发送；便于本地联调验证码。 */
class MockSmsSender : SmsSender {
    private val log = LoggerFactory.getLogger(MockSmsSender::class.java)
    private val lastMessages = ConcurrentHashMap<String, String>()

    override val provider: String = "mock"

    override fun send(mobile: String, templateCode: String, params: Map<String, String>): Boolean {
        val text = params.entries.joinToString(", ") { "${it.key}=${it.value}" }
        log.info("[MOCK-SMS] mobile={} template={} params=[{}]", mobile, templateCode, text)
        lastMessages[mobile] = params["code"] ?: text
        return true
    }

    fun lastCode(mobile: String): String? = lastMessages[mobile]
}

/** 未配置真实短信服务商时的兜底：明确报错，避免静默丢验证码。 */
class UnavailableSmsSender(override val provider: String) : SmsSender {
    override fun send(mobile: String, templateCode: String, params: Map<String, String>): Boolean {
        throw BizException(ErrorCodes.SERVICE_UNAVAILABLE, "短信服务商 $provider 尚未配置")
    }
}

// ===================== 物流 =====================

@Serializable
data class LogisticsTrace(
    val time: String,
    val description: String,
    val location: String = "",
)

@Serializable
data class LogisticsTrack(
    val companyCode: String,
    val companyName: String,
    val trackingNo: String,
    val state: String,           // 已揽收/运输中/派送中/已签收
    val traces: List<LogisticsTrace> = emptyList(),
)

interface LogisticsProvider {
    val provider: String
    fun query(companyCode: String, companyName: String, trackingNo: String): LogisticsTrack?
}

/** Mock 物流：根据单号与当前时间生成稳定可复现的时间轴，用于前端联调。 */
class MockLogisticsProvider : LogisticsProvider {
    override val provider: String = "mock"

    override fun query(companyCode: String, companyName: String, trackingNo: String): LogisticsTrack? {
        if (trackingNo.isBlank()) return null
        val base = TimeUtils.now().minusHours(30)
        val traces = listOf(
            LogisticsTrace(TimeUtils.formatIsoRequired(base), "包裹已由【${companyName.ifBlank { "快递" }}】揽收", "始发仓"),
            LogisticsTrace(TimeUtils.formatIsoRequired(base.plusHours(3)), "快件已发出，下一站【上海转运中心】", "始发仓"),
            LogisticsTrace(TimeUtils.formatIsoRequired(base.plusHours(10)), "快件到达【上海转运中心】", "上海"),
            LogisticsTrace(TimeUtils.formatIsoRequired(base.plusHours(16)), "快件已发出，派送员正在派件", "上海"),
            LogisticsTrace(TimeUtils.formatIsoRequired(base.plusHours(20)), "快件已签收，感谢使用，期待再次为您服务", "收货地"),
        )
        return LogisticsTrack(
            companyCode = companyCode.ifBlank { "SF" },
            companyName = companyName.ifBlank { "顺丰速运" },
            trackingNo = trackingNo,
            state = "已签收",
            traces = traces.reversed(),
        )
    }
}

class UnavailableLogisticsProvider(override val provider: String) : LogisticsProvider {
    override fun query(companyCode: String, companyName: String, trackingNo: String): LogisticsTrack? {
        throw BizException(ErrorCodes.SERVICE_UNAVAILABLE, "物流服务商 $provider 尚未配置")
    }
}

// ===================== 支付渠道 =====================

data class PayCreateRequest(
    val paymentNo: String,
    val orderNo: String,
    val amount: BigDecimal,
    val subject: String,
    val channel: Int,            // 1微信 2支付宝
    val tradeType: Int,          // 0 H5/Web 1 JSAPI 2 NATIVE(扫码) 3 APP
    val clientIp: String = "",
    val notifyUrl: String = "",
    val returnUrl: String = "",
    val expireAt: LocalDateTime,
)

data class PayCreateResponse(
    val payUrl: String,
    val prepayId: String = "",
    val provider: String,
)

data class PayCallbackResult(
    val paymentNo: String,
    val transactionNo: String,
    val amount: BigDecimal,
    val paidAt: LocalDateTime,
    val success: Boolean = true,
)

data class RefundChannelRequest(
    val refundNo: String,
    val paymentNo: String,
    val transactionNo: String,
    val amount: BigDecimal,
    val reason: String,
    val channel: Int,
)

data class RefundChannelResult(
    val success: Boolean,
    val channelRefundNo: String = "",
    val message: String = "",
)

/**
 * 支付渠道适配端口（平台/support 只做渠道协议封装，不做业务状态流转）。
 * 默认 MockPayChannelAdapter 支撑本地全链路联调；真实微信/支付宝适配器接入凭证后启用。
 */
interface PayChannelAdapter {
    val provider: String
    fun createPayment(request: PayCreateRequest): PayCreateResponse
    /** 解析并验签异步回调；验签失败返回 null。 */
    fun parseCallback(channel: Int, headers: Map<String, String>, body: String): PayCallbackResult?
    fun refund(request: RefundChannelRequest): RefundChannelResult
}

@Serializable
private data class MockNotify(
    val paymentNo: String,
    val transactionNo: String = "",
    val amount: String,
    val success: Boolean = true,
    val sign: String = "mock",
)

/** Mock 支付渠道：渠道号 1/2 均可；返回 mock:// 收银台地址，由前端展示"模拟支付成功"。 */
class MockPayChannelAdapter : PayChannelAdapter {
    override val provider: String = "mock"

    override fun createPayment(request: PayCreateRequest): PayCreateResponse {
        val query = "paymentNo=${request.paymentNo}&orderNo=${request.orderNo}&amount=${Money.format(request.amount)}&channel=${request.channel}"
        return PayCreateResponse(
            payUrl = "mock://pay?$query",
            prepayId = "MOCKPREPAY${request.paymentNo}",
            provider = provider,
        )
    }

    override fun parseCallback(channel: Int, headers: Map<String, String>, body: String): PayCallbackResult? {
        return try {
            val notify = ShopJson.decodeFromString<MockNotify>(body)
            if (notify.sign != "mock") return null
            PayCallbackResult(
                paymentNo = notify.paymentNo,
                transactionNo = notify.transactionNo.ifBlank { "MOCKTX${notify.paymentNo}" },
                amount = Money.of(notify.amount),
                paidAt = TimeUtils.now(),
                success = notify.success,
            )
        } catch (e: Exception) {
            null
        }
    }

    override fun refund(request: RefundChannelRequest): RefundChannelResult {
        return RefundChannelResult(
            success = true,
            channelRefundNo = "MOCKREF${request.refundNo}",
        )
    }
}

/** 真实渠道占位：未配置商户凭证时明确拒绝，避免假装成功。 */
class UnavailablePayChannelAdapter(override val provider: String, private val reason: String) : PayChannelAdapter {
    private fun fail(): Nothing = throw BizException(ErrorCodes.PAYMENT_CHANNEL_UNSUPPORTED, reason)
    override fun createPayment(request: PayCreateRequest): PayCreateResponse = fail()
    override fun parseCallback(channel: Int, headers: Map<String, String>, body: String): PayCallbackResult? = fail()
    override fun refund(request: RefundChannelRequest): RefundChannelResult = fail()
}

data class SupportConfig(
    val smsProvider: String = "mock",
    val logisticsProvider: String = "mock",
    val payProvider: String = "mock",
)

/**
 * 外部能力聚合：按配置选择 Mock / 真实适配器。
 * 真实渠道（微信支付、支付宝、快递 100、阿里云短信）在取得商户凭证后通过新增适配器接入，
 * 业务模块不感知具体渠道 SDK。
 */
class SupportPlatform(config: SupportConfig) {
    private val log = LoggerFactory.getLogger(SupportPlatform::class.java)

    val smsSender: SmsSender = when (config.smsProvider.lowercase()) {
        "mock", "" -> MockSmsSender()
        else -> UnavailableSmsSender(config.smsProvider)
    }

    val logisticsProvider: LogisticsProvider = when (config.logisticsProvider.lowercase()) {
        "mock", "" -> MockLogisticsProvider()
        else -> UnavailableLogisticsProvider(config.logisticsProvider)
    }

    val payChannelAdapter: PayChannelAdapter = when (config.payProvider.lowercase()) {
        "mock", "" -> MockPayChannelAdapter()
        "wechat" -> UnavailablePayChannelAdapter("wechat", "微信支付真实通道未配置商户凭证，请设置 PAY_PROVIDER=mock 或补齐配置")
        "alipay" -> UnavailablePayChannelAdapter("alipay", "支付宝真实通道未配置商户凭证，请设置 PAY_PROVIDER=mock 或补齐配置")
        else -> UnavailablePayChannelAdapter(config.payProvider, "不支持的支付渠道配置: ${config.payProvider}")
    }

    init {
        log.info("外部能力装配完成：sms={} logistics={} pay={}", smsSender.provider, logisticsProvider.provider, payChannelAdapter.provider)
    }
}
