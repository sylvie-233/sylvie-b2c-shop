package com.sylvie.shop.system

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.security.AdminAuthorizer
import com.sylvie.shop.platform.security.TokenRepository
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.OperationLogRecorder
import com.sylvie.shop.system.api.NotificationService
import com.sylvie.shop.system.application.AdminAuthService
import com.sylvie.shop.system.application.AdminAuthorizerImpl
import com.sylvie.shop.system.application.AdminDirectoryImpl
import com.sylvie.shop.system.application.AdminManagementService
import com.sylvie.shop.system.application.DictService
import com.sylvie.shop.system.application.FileService
import com.sylvie.shop.system.application.MessageTemplateService
import com.sylvie.shop.system.application.NotificationQueryService
import com.sylvie.shop.system.application.NotificationServiceImpl
import com.sylvie.shop.system.application.OperationLogRecorderImpl
import com.sylvie.shop.system.application.RefreshTokenRepositoryImpl
import com.sylvie.shop.system.application.SettingProviderImpl
import com.sylvie.shop.system.application.SettingService
import com.sylvie.shop.system.web.AdminAuthApiModule
import com.sylvie.shop.system.web.AdminFileApiModule
import com.sylvie.shop.system.web.AdminSystemApiModule
import com.sylvie.shop.system.web.PortalDictApiModule
import com.sylvie.shop.system.web.PortalFileApiModule
import com.sylvie.shop.system.web.PortalMessageApiModule
import org.koin.core.qualifier.named
import org.koin.dsl.module

/**
 * system 模块 Koin 装配。
 * 说明：JwtService / PasswordHasher / TokenService / CacheClient / ObjectStorage / SmsSender 等基础单例由 app 统一提供，
 * 本模块只绑定自己实现的端口与业务服务，避免重复定义。
 */
val systemKoinModule = module {
    single { RefreshTokenRepositoryImpl() }
    single<TokenRepository> { get<RefreshTokenRepositoryImpl>() }

    single { AdminAuthorizerImpl() }
    single<AdminAuthorizer> { get<AdminAuthorizerImpl>() }

    single { SettingProviderImpl(getOrNull<CacheClient>()) }
    single<SettingProvider> { get<SettingProviderImpl>() }

    single<OperationLogRecorder> { OperationLogRecorderImpl() }
    single<NotificationService> { NotificationServiceImpl() }
    single<com.sylvie.shop.system.api.AdminDirectory> { AdminDirectoryImpl() }

    single { AdminAuthService(get(), get(), get(), getOrNull<CacheClient>()) }
    single { AdminManagementService(get(), get()) }
    single { SettingService(get()) }
    single { DictService() }
    single { MessageTemplateService(get()) }
    single { NotificationQueryService() }
    single { FileService(get()) }

    single<ApiModule>(named("system-apimodule-1")) { AdminAuthApiModule(get()) }
    single<ApiModule>(named("system-apimodule-2")) { AdminSystemApiModule(get(), get(), get(), get(), get()) }
    single<ApiModule>(named("system-apimodule-3")) { PortalMessageApiModule(get()) }
    single<ApiModule>(named("system-apimodule-4")) { PortalDictApiModule(get()) }
    single<ApiModule>(named("system-apimodule-5")) { AdminFileApiModule(get()) }
    single<ApiModule>(named("system-apimodule-6")) { PortalFileApiModule(get()) }
}
