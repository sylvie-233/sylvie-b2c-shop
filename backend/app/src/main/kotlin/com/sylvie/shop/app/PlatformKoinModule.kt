package com.sylvie.shop.app

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CachePlatform
import com.sylvie.shop.platform.cache.LockExecutor
import com.sylvie.shop.platform.cache.RateLimiter
import com.sylvie.shop.platform.cache.ShopRedis
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.mq.OutboxDispatcher
import com.sylvie.shop.platform.mq.OutboxEventPublisher
import com.sylvie.shop.platform.security.AesGcmCipher
import com.sylvie.shop.platform.security.JwtConfig
import com.sylvie.shop.platform.security.JwtService
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.TokenService
import com.sylvie.shop.platform.storage.ObjectStorage
import com.sylvie.shop.platform.support.LogisticsProvider
import com.sylvie.shop.platform.support.PayChannelAdapter
import com.sylvie.shop.platform.support.SmsSender
import com.sylvie.shop.platform.support.SupportPlatform
import org.koin.dsl.module

/**
 * 平台基础单例装配的依赖输入。
 * 生产由 AppConfig/CachePlatform/SupportPlatform/ObjectStorage 构造；
 * 测试可注入 fake 平台依赖并复用同一份生产 Koin 装配定义（见 KoinGraphTest）。
 */
data class PlatformKoinDependencies(
    val jwtConfig: JwtConfig,
    val accessTtlSeconds: Long,
    val refreshTtlDays: Long,
    val cacheClient: CacheClient,
    val shopRedis: ShopRedis?,
    val lockExecutor: LockExecutor,
    val rateLimiter: RateLimiter,
    val bizNoGenerator: BizNoGenerator,
    val objectStorage: ObjectStorage,
    val smsSender: SmsSender,
    val logisticsProvider: LogisticsProvider,
    val payChannelAdapter: PayChannelAdapter,
    val aesKey: String,
)

/**
 * 平台基础单例装配（app 负责创建并在 Koin 中暴露）。
 * 系统模块（systemKoinModule）提供 TokenRepository / SettingProvider / AdminAuthorizer /
 * OperationLogRecorder / NotificationService；TokenService 依赖 TokenRepository，由 Koin 延迟解析。
 */
fun platformKoinModule(deps: PlatformKoinDependencies) = module {
    single { JwtService(deps.jwtConfig) }
    single { PasswordHasher() }
    single { TokenService(get(), get(), deps.accessTtlSeconds, deps.refreshTtlDays) }

    single<CacheClient> { deps.cacheClient }
    single<ShopRedis> { deps.shopRedis ?: error("ShopRedis 未在平台依赖中提供") }
    single<LockExecutor> { deps.lockExecutor }
    single<RateLimiter> { deps.rateLimiter }
    single<BizNoGenerator> { deps.bizNoGenerator }

    single<EventPublisher> { OutboxEventPublisher() }
    single { OutboxDispatcher(getAll<EventHandler>(), maxRetries = 8) }

    single<ObjectStorage> { deps.objectStorage }
    single<SmsSender> { deps.smsSender }
    single<LogisticsProvider> { deps.logisticsProvider }
    single<PayChannelAdapter> { deps.payChannelAdapter }
    single { AesGcmCipher(deps.aesKey) }
}

fun platformKoinModule(
    config: AppConfig,
    cachePlatform: CachePlatform,
    supportPlatform: SupportPlatform,
    storage: ObjectStorage,
) = platformKoinModule(
    PlatformKoinDependencies(
        jwtConfig = config.jwt,
        accessTtlSeconds = config.accessTtlSeconds,
        refreshTtlDays = config.refreshTtlDays,
        cacheClient = cachePlatform.cache,
        shopRedis = cachePlatform.redis,
        lockExecutor = cachePlatform.lockExecutor,
        rateLimiter = cachePlatform.rateLimiter,
        bizNoGenerator = cachePlatform.bizNoGenerator,
        objectStorage = storage,
        smsSender = supportPlatform.smsSender,
        logisticsProvider = supportPlatform.logisticsProvider,
        payChannelAdapter = supportPlatform.payChannelAdapter,
        aesKey = config.aesKey,
    ),
)
