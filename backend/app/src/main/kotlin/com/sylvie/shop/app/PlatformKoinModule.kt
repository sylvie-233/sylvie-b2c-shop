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
 * 平台基础单例装配（app 负责创建并在 Koin 中暴露）。
 * 系统模块（systemKoinModule）提供 TokenRepository / SettingProvider / AdminAuthorizer /
 * OperationLogRecorder / NotificationService；TokenService 依赖 TokenRepository，由 Koin 延迟解析。
 */
fun platformKoinModule(
    config: AppConfig,
    cachePlatform: CachePlatform,
    supportPlatform: SupportPlatform,
    storage: ObjectStorage,
) = module {
    single { JwtService(config.jwt) }
    single { PasswordHasher() }
    single { TokenService(get(), get(), config.accessTtlSeconds, config.refreshTtlDays) }

    single<CacheClient> { cachePlatform.cache }
    single<ShopRedis> { cachePlatform.redis }
    single<LockExecutor> { cachePlatform.lockExecutor }
    single<RateLimiter> { cachePlatform.rateLimiter }
    single<BizNoGenerator> { cachePlatform.bizNoGenerator }

    single<EventPublisher> { OutboxEventPublisher() }
    single { OutboxDispatcher(getAll<EventHandler>(), maxRetries = 8) }

    single<ObjectStorage> { storage }
    single<SmsSender> { supportPlatform.smsSender }
    single<LogisticsProvider> { supportPlatform.logisticsProvider }
    single<PayChannelAdapter> { supportPlatform.payChannelAdapter }
    single { AesGcmCipher(config.aesKey) }
}
