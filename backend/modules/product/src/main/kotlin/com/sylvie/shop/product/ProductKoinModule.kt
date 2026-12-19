package com.sylvie.shop.product

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.LocalBizNoGenerator
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.product.api.ActivityOfferPort
import com.sylvie.shop.product.api.ArrivalNotifyPort
import com.sylvie.shop.product.api.ProductOrderUsagePort
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.ProductReviewCommand
import com.sylvie.shop.product.api.SkuActivityOffer
import com.sylvie.shop.product.api.SkuStockPort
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

private class FallbackSkuStockPort : SkuStockPort {
    override fun availableStock(skuIds: Collection<Long>): Map<Long, Int> = emptyMap()
}

private class FallbackActivityOfferPort : ActivityOfferPort {
    override fun bestOffers(skuIds: Collection<Long>): Map<Long, SkuActivityOffer> = emptyMap()
}

private class FallbackProductOrderUsagePort : ProductOrderUsagePort {
    override fun hasOrders(productId: Long): Boolean = false
    override fun hasOrdersForSku(skuId: Long): Boolean = false
}

val productKoinModule = module {
    single {
        ProductQueryService(
            getOrNull<SkuStockPort>() ?: FallbackSkuStockPort(),
            getOrNull<ActivityOfferPort>() ?: FallbackActivityOfferPort(),
        )
    }
    single<ProductQuery> { get<ProductQueryService>() }

    single { ReviewService(get()) }
    single<ProductReviewCommand> { get<ReviewService>() }

    single { CatalogAdminService() }
    single {
        ProductAdminService(
            getOrNull<SkuStockPort>() ?: FallbackSkuStockPort(),
            getOrNull<ProductOrderUsagePort>() ?: FallbackProductOrderUsagePort(),
            getOrNull<BizNoGenerator>() ?: LocalBizNoGenerator(),
        )
    }
    single { ReviewAdminService() }
    single { ArrivalService(get(), getOrNull<SkuStockPort>()) }
    single<ArrivalNotifyPort> { get<ArrivalService>() }
    single { HotKeywordAdminService(getOrNull<CacheClient>()) }
    single { SearchService(getOrNull<CacheClient>()) }
    single { HotKeywordJob(getOrNull<CacheClient>()) }
    single<ScheduledJob>(named("product-scheduledjob-1")) { get<HotKeywordJob>() }

    single<ApiModule>(named("product-apimodule-2")) { PortalProductApiModule(get(), get(), get(), get(), get()) }
    single<ApiModule>(named("product-apimodule-3")) { AdminProductApiModule(get(), get(), get(), get()) }
}
