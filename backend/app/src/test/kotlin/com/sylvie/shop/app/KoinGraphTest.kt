package com.sylvie.shop.app

import com.sylvie.shop.cart.api.CartApi
import com.sylvie.shop.content.api.ContentQuery
import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.inventory.api.InventoryQuery
import com.sylvie.shop.marketing.api.MarketingAdminQuery
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.marketing.api.MarketingStatQuery
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.member.api.spi.MemberTagRulePort
import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.PaymentReportApi
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.LocalLockExecutor
import com.sylvie.shop.platform.cache.LockExecutor
import com.sylvie.shop.platform.cache.RateLimiter
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.LocalBizNoGenerator
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.mq.OutboxDispatcher
import com.sylvie.shop.platform.mq.OutboxEventPublisher
import com.sylvie.shop.platform.security.AdminAuthorizer
import com.sylvie.shop.platform.security.AesGcmCipher
import com.sylvie.shop.platform.security.JwtConfig
import com.sylvie.shop.platform.security.JwtService
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.TokenRepository
import com.sylvie.shop.platform.security.TokenService
import com.sylvie.shop.platform.storage.ObjectStorage
import com.sylvie.shop.platform.storage.PresignResult
import com.sylvie.shop.platform.storage.StoredObject
import com.sylvie.shop.platform.support.LogisticsProvider
import com.sylvie.shop.platform.support.MockLogisticsProvider
import com.sylvie.shop.platform.support.MockPayChannelAdapter
import com.sylvie.shop.platform.support.MockSmsSender
import com.sylvie.shop.platform.support.PayChannelAdapter
import com.sylvie.shop.platform.support.SmsSender
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.OperationLogRecorder
import com.sylvie.shop.product.api.ArrivalNotifyPort
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.ProductReviewCommand
import com.sylvie.shop.product.api.spi.ActivityOfferPort
import com.sylvie.shop.product.api.spi.ProductOrderUsagePort
import com.sylvie.shop.product.api.spi.SkuStockPort
import com.sylvie.shop.system.api.AdminDirectory
import com.sylvie.shop.system.api.NotificationService
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import java.io.File
import org.koin.core.context.GlobalContext
import org.koin.core.context.startKoin

/**
 * Koin 运行期依赖图冒烟测试（无 Spring/无外部中间件）：
 * 使用 fake 平台实现加载生产环境完整模块清单，解析全部 ApiModule / EventHandler / ScheduledJob
 * 与所有跨模块端口；任何 Koin 构造循环或缺失绑定都会在此失败。
 */
class KoinGraphTest {

    companion object {
        private lateinit var koin: org.koin.core.Koin

        @JvmStatic
        @BeforeAll
        fun setUp() {
            stopExistingKoin()
            val platformFake = platformKoinModule(
                PlatformKoinDependencies(
                    jwtConfig = JwtConfig(portalSecret = "test-portal-secret", adminSecret = "test-admin-secret"),
                    accessTtlSeconds = 1800,
                    refreshTtlDays = 7,
                    cacheClient = InMemoryCacheClient(),
                    shopRedis = null,
                    lockExecutor = LocalLockExecutor(),
                    rateLimiter = InMemoryRateLimiter(),
                    bizNoGenerator = LocalBizNoGenerator(),
                    objectStorage = FakeObjectStorage(),
                    smsSender = MockSmsSender(),
                    logisticsProvider = MockLogisticsProvider(),
                    payChannelAdapter = MockPayChannelAdapter(),
                    aesKey = "test-aes-key",
                ),
            )
            val app = startKoin { modules(*productionKoinModules(platformFake).toTypedArray()) }
            koin = app.koin
        }

        @JvmStatic
        @AfterAll
        fun tearDown() {
            stopExistingKoin()
        }

        private fun stopExistingKoin() {
            runCatching { GlobalContext.stopKoin() }
        }
    }

    @Test
    fun `resolves all api modules event handlers and scheduled jobs without cycles`() {
        val apiModules = koin.getAll<ApiModule>()
        val handlers = koin.getAll<EventHandler>()
        val jobs = koin.getAll<ScheduledJob>()
        assertTrue(apiModules.size >= 20, "ApiModule 数量异常: ${apiModules.size}")
        assertTrue(handlers.size >= 3, "EventHandler 数量异常: ${handlers.size}")
        assertTrue(jobs.size >= 5, "ScheduledJob 数量异常: ${jobs.size}")
    }

    @Test
    fun `resolves all registered cross-module ports and provider apis`() {
        val beans = listOf(
            /* consumer-side SPI */
            koin.get<SkuStockPort>(),
            koin.get<ActivityOfferPort>(),
            koin.get<ProductOrderUsagePort>(),
            koin.get<MemberTagRulePort>(),
            /* provider-owned APIs / ports */
            koin.get<ArrivalNotifyPort>(),
            koin.get<ProductQuery>(),
            koin.get<ProductReviewCommand>(),
            koin.get<MemberQuery>(),
            koin.get<InventoryCommand>(),
            koin.get<InventoryQuery>(),
            koin.get<CartApi>(),
            koin.get<MarketingQuery>(),
            koin.get<MarketingAdminQuery>(),
            koin.get<MarketingStatQuery>(),
            koin.get<OrderAftersaleApi>(),
            koin.get<OrderReportApi>(),
            koin.get<PaymentApi>(),
            koin.get<PaymentReportApi>(),
            koin.get<ContentQuery>(),
            /* system / platform SPI */
            koin.get<NotificationService>(),
            koin.get<AdminDirectory>(),
            koin.get<TokenRepository>(),
            koin.get<AdminAuthorizer>(),
            koin.get<OperationLogRecorder>(),
            /* 启动引导服务 */
            koin.get<com.sylvie.shop.system.application.AdminAuthService>(),
            koin.get<com.sylvie.shop.member.MemberAuthService>(),
        )
        beans.forEach { assertNotNull(it) }
    }

    @Test
    fun `production platform bindings are registered and production module list covers all business modules`() {
        assertNotNull(koin.get<AesGcmCipher>())
        assertNotNull(koin.get<LockExecutor>())
        assertNotNull(koin.get<RateLimiter>())
        assertNotNull(koin.get<BizNoGenerator>())
        val modules = productionKoinModules(platformKoinModule(PlatformKoinDependencies(
            jwtConfig = JwtConfig("a", "b"),
            accessTtlSeconds = 60,
            refreshTtlDays = 1,
            cacheClient = InMemoryCacheClient(),
            shopRedis = null,
            lockExecutor = LocalLockExecutor(),
            rateLimiter = InMemoryRateLimiter(),
            bizNoGenerator = LocalBizNoGenerator(),
            objectStorage = FakeObjectStorage(),
            smsSender = MockSmsSender(),
            logisticsProvider = MockLogisticsProvider(),
            payChannelAdapter = MockPayChannelAdapter(),
            aesKey = "test-aes-key",
        )))
        val expected = listOf(
            com.sylvie.shop.system.systemKoinModule,
            com.sylvie.shop.member.memberKoinModule,
            com.sylvie.shop.product.productKoinModule,
            com.sylvie.shop.inventory.inventoryKoinModule,
            com.sylvie.shop.cart.cartKoinModule,
            com.sylvie.shop.order.orderKoinModule,
            com.sylvie.shop.payment.paymentKoinModule,
            com.sylvie.shop.aftersale.aftersaleKoinModule,
            com.sylvie.shop.marketing.marketingKoinModule,
            com.sylvie.shop.content.contentKoinModule,
            com.sylvie.shop.report.reportKoinModule,
            com.sylvie.shop.csc.cscKoinModule,
        )
        assertEquals(14, modules.size, "productionKoinModules 数量异常")
        expected.forEach { unit ->
            assertTrue(modules.any { it === unit }, "productionKoinModules 缺少模块: $unit")
        }
    }

    @Test
    fun `resolves every port registered in gradle port-rules`() {
        val portFile = findPortRulesFile()
        assertNotNull(portFile, "未找到 gradle/port-rules.txt")
        val ports = portFile!!.readLines()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") }
            .map { it.split("=", limit = 2)[0].trim() }
        assertTrue(ports.size >= 7, "端口登记数量异常: $ports")
        ports.forEach { fqn ->
            val type = Class.forName(fqn)
            @Suppress("UNCHECKED_CAST")
            val kClass = type.kotlin as kotlin.reflect.KClass<Any>
            val bean = koin.get<Any>(kClass)
            assertNotNull(bean, "端口 $fqn 未解析到 Bean")
        }
    }
}

private fun findPortRulesFile(): File? {
    var dir: File? = File("").absoluteFile
    repeat(6) {
        val candidate = File(dir, "gradle/port-rules.txt")
        if (candidate.exists()) return candidate
        dir = dir?.parentFile
    }
    return null
}

private class InMemoryRateLimiter : RateLimiter {
    private val counts = mutableMapOf<String, Long>()
    override fun tryAcquire(key: String, limit: Int, windowSeconds: Long): Boolean {
        val next = (counts[key] ?: 0L) + 1
        counts[key] = next
        return next <= limit
    }
    override fun currentCount(key: String): Long = counts[key] ?: 0L
}

private class InMemoryCacheClient : CacheClient {
    private val store = LinkedHashMap<String, String>()

    override fun get(key: String): String? = store[key]
    override fun set(key: String, value: String, ttlSeconds: Long) { store[key] = value }
    override fun setPersistent(key: String, value: String) { store[key] = value }
    override fun setIfAbsent(key: String, value: String, ttlSeconds: Long): Boolean {
        if (store.containsKey(key)) return false
        store[key] = value
        return true
    }
    override fun delete(key: String) { store.remove(key) }
    override fun delete(keys: Collection<String>) { keys.forEach { store.remove(it) } }
    override fun exists(key: String): Boolean = store.containsKey(key)
    override fun incr(key: String, ttlSeconds: Long): Long {
        val next = (store[key]?.toLongOrNull() ?: 0L) + 1
        store[key] = next.toString()
        return next
    }
    override fun decr(key: String): Long {
        val next = (store[key]?.toLongOrNull() ?: 0L) - 1
        store[key] = next.toString()
        return next
    }
    override fun ttlSeconds(key: String): Long = -1
    override fun deleteByPrefix(prefix: String): Long {
        val keys = store.keys.filter { it.startsWith(prefix) }
        keys.forEach { store.remove(it) }
        return keys.size.toLong()
    }
    override fun evalLong(script: String, keys: List<String>, args: List<String>): Long = 0
    override fun evalList(script: String, keys: List<String>, args: List<String>): List<Any?> = emptyList()
    override fun ping(): Boolean = true
}

private class FakeObjectStorage : ObjectStorage {
    override fun ensureBucket() {}
    override fun presignUpload(fileKey: String, contentType: String, ttlSeconds: Long): PresignResult =
        PresignResult("http://test/upload/$fileKey", fileKey, "http://test/public/$fileKey", ttlSeconds)
    override fun presignDownload(fileKey: String, ttlSeconds: Long): String = "http://test/download/$fileKey"
    override fun put(fileKey: String, bytes: ByteArray, contentType: String): StoredObject =
        StoredObject(fileKey, bytes.size.toLong(), contentType)
    override fun delete(fileKey: String) {}
    override fun publicUrl(fileKey: String): String = "http://test/public/$fileKey"
    override fun ping(): Boolean = true
}
