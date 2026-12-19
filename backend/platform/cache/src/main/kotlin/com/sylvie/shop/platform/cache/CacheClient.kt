package com.sylvie.shop.platform.cache

import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.TimeUtils

/** 缓存配置项。 */
data class CacheConfig(
    val host: String = "127.0.0.1",
    val port: Int = 6379,
    val password: String = "",
    val database: Int = 0,
)

/**
 * 缓存抽象。约定：普通 set 必须显式带 TTL（禁止无 TTL 缓存业务数据）；
 * 仅库存计数等需要常驻的状态使用 [setPersistent]。
 */
interface CacheClient {
    fun get(key: String): String?
    fun set(key: String, value: String, ttlSeconds: Long = 300)
    fun setPersistent(key: String, value: String)
    fun setIfAbsent(key: String, value: String, ttlSeconds: Long = 300): Boolean
    fun delete(key: String)
    fun delete(keys: Collection<String>)
    fun exists(key: String): Boolean
    fun incr(key: String, ttlSeconds: Long = 86400): Long
    fun decr(key: String): Long
    fun ttlSeconds(key: String): Long
    fun deleteByPrefix(prefix: String): Long
    fun evalLong(script: String, keys: List<String>, args: List<String> = emptyList()): Long
    fun evalList(script: String, keys: List<String>, args: List<String> = emptyList()): List<Any?>
    fun ping(): Boolean
}

interface LockExecutor {
    /** 获取 name 对应的分布式锁执行 block；获取失败返回 null。 */
    fun <T> withLock(name: String, waitSeconds: Long = 5, leaseSeconds: Long = 10, block: () -> T): T?
}

interface RateLimiter {
    /** 滑动窗口简化为固定窗口计数：windowSeconds 内最多 limit 次。 */
    fun tryAcquire(key: String, limit: Int, windowSeconds: Long): Boolean
    fun currentCount(key: String): Long
}

/** 常用缓存 Key 规范（统一集中，避免散落硬编码）。 */
object CacheKeys {
    const val PREFIX = "sylvie"
    fun smsCode(scene: String, mobile: String) = "$PREFIX:sms:$scene:$mobile"
    fun smsDailyLimit(mobile: String) = "$PREFIX:sms:daily:$mobile:${TimeUtils.today()}"
    fun smsInterval(mobile: String) = "$PREFIX:sms:interval:$mobile"
    fun loginFail(account: String) = "$PREFIX:login:fail:$account"
    fun rateLimit(action: String, target: String) = "$PREFIX:rl:$action:$target"
    fun idempotency(userId: Long, key: String) = "$PREFIX:idem:$userId:$key"
    fun memberSessionRevoke(userId: Long) = "$PREFIX:session:revoke:$userId"
    fun orderLock(orderNo: String) = "$PREFIX:lock:order:$orderNo"
    fun stockKey(skuId: Long) = "$PREFIX:inv:stock:$skuId"
    fun homeFloors() = "$PREFIX:cms:home:floors"
    fun hotKeywords() = "$PREFIX:search:hot"
    fun settingValue(key: String) = "$PREFIX:cfg:$key"
    fun payCallbackLock(channel: String, notifyId: String) = "$PREFIX:pay:cb:$channel:$notifyId"
}

/** 基于 Redis 的业务编号生成器：按 `{prefix}{yyyyMMdd}{8位序列}` 生成，当日序列原子递增。 */
class RedisBizNoGenerator(private val cache: CacheClient) : BizNoGenerator {
    override fun next(prefix: String): String {
        val date = TimeUtils.today().format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE)
        val key = "sylvie:seq:${prefix.ifEmpty { "no" }}:$date"
        val seq = cache.incr(key, ttlSeconds = 2 * 24 * 3600)
        val padded = (seq % 100_000_000L).toString().padStart(8, '0')
        return prefix + date + padded
    }
}
