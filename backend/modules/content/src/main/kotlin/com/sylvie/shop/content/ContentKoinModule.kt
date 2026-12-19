package com.sylvie.shop.content

import com.sylvie.shop.content.api.ContentQuery
import com.sylvie.shop.content.application.ContentAdminService
import com.sylvie.shop.content.application.ContentPortalService
import com.sylvie.shop.content.application.ContentQueryImpl
import com.sylvie.shop.content.web.AdminContentApiModule
import com.sylvie.shop.content.web.PortalContentApiModule
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.web.ApiModule
import org.koin.core.qualifier.named
import org.koin.dsl.module

// content 模块 Koin 装配：CacheClient 等基础设施单例由 app 统一提供；本模块仅绑定自身服务、跨模块端口与路由模块。
val contentKoinModule = module {
    single { ContentAdminService(getOrNull<CacheClient>()) }
    single { ContentPortalService() }
    single { ContentQueryImpl() }
    single<ContentQuery> { get<ContentQueryImpl>() }

    single<ApiModule>(named("content-apimodule-1")) { AdminContentApiModule(get()) }
    single<ApiModule>(named("content-apimodule-2")) { PortalContentApiModule(get()) }
}
