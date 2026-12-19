package com.sylvie.shop.platform.cache

import com.sylvie.shop.platform.common.BizNoGenerator
import io.lettuce.core.RedisClient
import io.lettuce.core.ScanArgs
import io.lettuce.core.ScanCursor
import io.lettuce.core.RedisURI
import io.lettuce.core.ScriptOutputType
import io.lettuce.core.api.StatefulRedisConnection
import io.lettuce.core.api.sync.RedisCommands
import org.redisson.Redisson
import org.redisson.api.RedissonClient
import org.redisson.config.Config
import org.slf4j.LoggerFactory
import java.time.Duration
import java.util.concurrent.TimeUnit

/**
 * Redis（Lettuce）缓存客户端实现。
 * - 普通 KV / 计数 / Lua 脚本走 Lettuce 同步命令；
 * - 分布式锁走 Redisson（看门狗续期）；
 * - Lua 脚本用于库存原子预占/释放，避免并发超卖。
 */
class RedisCacheClient(private val redis: ShopRedis) : CacheClient {
    private val sync: RedisCommands<String, String> get() = redis.commands

    override fun get(key: String): String? = sync.get(key)

    override fun set(key: String, value: String, ttlSeconds: Long) {
        require(ttlSeconds > 0) { "缓存写入必须指定大于 0 的 TTL" }
        sync.setex(key, ttlSeconds, value)
    }

    override fun setPersistent(key: String, value: String) {
        sync.set(key, value)
    }

    override fun setIfAbsent(key: String, value: String, ttlSeconds: Long): Boolean {
        val result = if (ttlSeconds > 0) sync.set(key, value, io.lettuce.core.SetArgs.Builder.nx().px(ttlSeconds * 1000)) else sync.set(key, value, io.lettuce.core.SetArgs.Builder.nx())
        return result == "OK"
    }

    override fun delete(key: String) {
        sync.del(key)
    }

    override fun delete(keys: Collection<String>) {
        if (keys.isEmpty()) return
        sync.del(*keys.toTypedArray())
    }

    override fun exists(key: String): Boolean = sync.exists(key) > 0

    override fun incr(key: String, ttlSeconds: Long): Long {
        val value = sync.incr(key)
        if (value == 1L && ttlSeconds > 0) sync.expire(key, ttlSeconds)
        return value
    }

    override fun decr(key: String): Long = sync.decr(key)

    override fun ttlSeconds(key: String): Long = sync.ttl(key)

    override fun deleteByPrefix(prefix: String): Long {
        val scanArgs = ScanArgs.Builder.matches("$prefix*").limit(200)
        var cursor: ScanCursor = ScanCursor.INITIAL
        var deleted = 0L
        do {
            val scan = sync.scan(cursor, scanArgs)
            val keys = scan.keys
            if (keys.isNotEmpty()) deleted += sync.del(*keys.toTypedArray())
            cursor = ScanCursor.of(scan.cursor)
        } while (!cursor.isFinished)
        return deleted
    }

    @Suppress("UNCHECKED_CAST")
    override fun evalLong(script: String, keys: List<String>, args: List<String>): Long {
        val result = sync.eval<List<Any?>>(script, ScriptOutputType.MULTI, keys.toTypedArray(), *args.toTypedArray())
        val first = result.firstOrNull() ?: return 0L
        return when (first) {
            is Long -> first
            is Int -> first.toLong()
            is String -> first.toLongOrNull() ?: 0L
            else -> 0L
        }
    }

    override fun evalList(script: String, keys: List<String>, args: List<String>): List<Any?> {
        val result: List<Any?> = sync.eval(script, ScriptOutputType.MULTI, keys.toTypedArray(), *args.toTypedArray())
        return result
    }

    override fun ping(): Boolean = try {
        sync.ping() == "PONG"
    } catch (e: Exception) {
        false
    }
}

/** Lettuce 连接封装。 */
class ShopRedis(private val config: CacheConfig) : AutoCloseable {
    private val log = LoggerFactory.getLogger(ShopRedis::class.java)
    private val client: RedisClient
    private val connection: StatefulRedisConnection<String, String>

    val commands: RedisCommands<String, String>

    init {
        val uriBuilder = RedisURI.builder()
            .withHost(config.host)
            .withPort(config.port)
            .withDatabase(config.database)
            .withTimeout(Duration.ofSeconds(5))
        if (config.password.isNotBlank()) uriBuilder.withPassword(config.password.toCharArray())
        client = RedisClient.create(uriBuilder.build())
        connection = client.connect()
        commands = connection.sync()
        log.info("Redis 连接已建立 {}:{} db={}", config.host, config.port, config.database)
    }

    fun ping(): Boolean = try {
        commands.ping() == "PONG"
    } catch (e: Exception) {
        false
    }

    override fun close() {
        runCatching { connection.close() }
        runCatching { client.shutdown() }
    }
}

/** Redisson 分布式锁执行器。 */
class RedissonLockExecutor(private val redisson: RedissonClient) : LockExecutor {
    override fun <T> withLock(name: String, waitSeconds: Long, leaseSeconds: Long, block: () -> T): T? {
        val lock = redisson.getLock("sylvie:lock:$name")
        val acquired = lock.tryLock(waitSeconds.coerceAtLeast(0), leaseSeconds.coerceAtLeast(1), TimeUnit.SECONDS)
        if (!acquired) return null
        return try {
            block()
        } finally {
            if (lock.isHeldByCurrentThread) runCatching { lock.unlock() }
        }
    }
}

/** 基于 INCR + EXPIRE 的固定窗口限流器。 */
class RedisRateLimiter(private val cache: CacheClient) : RateLimiter {
    override fun tryAcquire(key: String, limit: Int, windowSeconds: Long): Boolean {
        if (limit <= 0) return false
        val count = cache.incr(key, windowSeconds)
        return count <= limit
    }

    override fun currentCount(key: String): Long = cache.get(key)?.toLongOrNull() ?: 0L
}

/**
 * 缓存平台聚合对象：一次性创建 Redis 连接、Redisson 客户端与各项抽象，便于 app 装配与优雅关闭。
 */
class CachePlatform(private val config: CacheConfig) : AutoCloseable {
    private val log = LoggerFactory.getLogger(CachePlatform::class.java)
    val redis: ShopRedis = ShopRedis(config)
    val cache: CacheClient = RedisCacheClient(redis)
    val lockExecutor: LockExecutor
    val rateLimiter: RateLimiter = RedisRateLimiter(cache)
    val bizNoGenerator: BizNoGenerator = RedisBizNoGenerator(cache)
    private val redisson: RedissonClient?

    init {
        redisson = runCatching {
            val rc = Config()
            rc.useSingleServer()
                .setAddress("redis://${config.host}:${config.port}")
                .setDatabase(config.database)
                .setConnectTimeout(5000)
                .setTimeout(3000)
                .also { server -> if (config.password.isNotBlank()) server.setPassword(config.password) }
            Redisson.create(rc)
        }.onFailure { log.warn("Redisson 初始化失败，锁降级为本地单实例模式: ${it.message}") }.getOrNull()
        lockExecutor = if (redisson != null) RedissonLockExecutor(redisson) else LocalLockExecutor()
    }

    fun ping(): Boolean = redis.ping()

    override fun close() {
        runCatching { redisson?.shutdown() }
        runCatching { redis.close() }
    }
}

/** Redisson 不可用时的进程内锁（仅开发/单实例兜底）。 */
class LocalLockExecutor : LockExecutor {
    private val locks = java.util.concurrent.ConcurrentHashMap<String, java.util.concurrent.locks.ReentrantLock>()

    override fun <T> withLock(name: String, waitSeconds: Long, leaseSeconds: Long, block: () -> T): T? {
        val lock = locks.computeIfAbsent(name) { java.util.concurrent.locks.ReentrantLock() }
        val acquired = try {
            lock.tryLock(waitSeconds.coerceAtLeast(0), TimeUnit.SECONDS)
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            false
        }
        if (!acquired) return null
        return try {
            block()
        } finally {
            lock.unlock()
        }
    }
}
