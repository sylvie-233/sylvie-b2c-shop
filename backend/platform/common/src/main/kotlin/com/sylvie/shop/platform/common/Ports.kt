package com.sylvie.shop.platform.common

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.util.concurrent.atomic.AtomicLong

/**
 * 系统参数读取端口（由 system 模块实现，绑定 sys_config）。
 * 业务模块通过该端口读取运费、积分、超时时长等可配置参数。
 */
interface SettingProvider {
    fun getString(key: String, default: String = ""): String
    fun getInt(key: String, default: Int = 0): Int
    fun getLong(key: String, default: Long = 0L): Long
    fun getBoolean(key: String, default: Boolean = false): Boolean
    fun getBigDecimal(key: String, default: BigDecimal = BigDecimal.ZERO): BigDecimal
}

/** 空实现：单元测试与未装配时兜底。 */
object DefaultSettingProvider : SettingProvider {
    override fun getString(key: String, default: String): String = default
    override fun getInt(key: String, default: Int): Int = default
    override fun getLong(key: String, default: Long): Long = default
    override fun getBoolean(key: String, default: Boolean): Boolean = default
    override fun getBigDecimal(key: String, default: BigDecimal): BigDecimal = default
}

/**
 * 业务编号生成器：默认格式 `{prefix}{yyyyMMdd}{8位当日序列}`。
 * 生产实现由 platform/cache 的 Redis INCR 提供，测试使用本地内存实现。
 */
interface BizNoGenerator {
    fun next(prefix: String = ""): String
}

class LocalBizNoGenerator : BizNoGenerator {
    private val counter = AtomicLong(0)

    override fun next(prefix: String): String {
        val date = LocalDate.now(TimeUtils.ZONE).format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE)
        val seq = counter.incrementAndGet() % 100_000_000L
        return prefix + date + seq.toString().padStart(8, '0')
    }
}

/** 简单金额展示/解析辅助，供配置读取。 */
fun BigDecimal.asMoney(): String = Money.format(this)

fun String.toMoneyOrDefault(default: BigDecimal = Money.ZERO): BigDecimal =
    runCatching { BigDecimal(this).setScale(2, RoundingMode.HALF_UP) }.getOrDefault(default)
