package com.sylvie.shop.product

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.product.api.spi.ActivityOfferPort
import com.sylvie.shop.product.api.ArrivalNotifyPort
import com.sylvie.shop.product.api.spi.ProductOrderUsagePort
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.ProductReviewCommand
import com.sylvie.shop.product.api.spi.SkuStockPort
import com.sylvie.shop.product.application.ArrivalService
import com.sylvie.shop.product.application.CatalogAdminService
import com.sylvie.shop.product.application.HotKeywordAdminService
import com.sylvie.shop.product.application.HotKeywordJob
import com.sylvie.shop.product.application.ProductAdminService
import com.sylvie.shop.product.application.ProductQueryService
import com.sylvie.shop.product.application.ReviewAdminService
import com.sylvie.shop.product.application.ReviewService
import com.sylvie.shop.product.application.SearchService
import com.sylvie.shop.product.web.AdminProductApiModule
import com.sylvie.shop.product.web.PortalProductApiModule
import org.koin.core.qualifier.named
import org.koin.dsl.module

val productKoinModule = module {
    single {
        ProductQueryService(
            get<SkuStockPort>(),
            get<ActivityOfferPort>(),
        )
    }
    single<ProductQuery> { get<ProductQueryService>() }

    single { ReviewService(get()) }
    single<ProductReviewCommand> { get<ReviewService>() }

    single { CatalogAdminService() }
    single {
        ProductAdminService(
            get<SkuStockPort>(),
            get<ProductOrderUsagePort>(),
            get<BizNoGenerator>(),
        )
    }
    single { ReviewAdminService() }
    single { ArrivalService(get()) }
    single<ArrivalNotifyPort> { get<ArrivalService>() }
    single { HotKeywordAdminService(getOrNull<CacheClient>()) }
    single { SearchService(getOrNull<CacheClient>()) }
    single { HotKeywordJob(getOrNull<CacheClient>()) }
    single<ScheduledJob>(named("product-scheduledjob-1")) { get<HotKeywordJob>() }

    single<ApiModule>(named("product-apimodule-2")) { PortalProductApiModule(get(), get(), get(), get(), get()) }
    single<ApiModule>(named("product-apimodule-3")) { AdminProductApiModule(get(), get(), get(), get()) }
}
