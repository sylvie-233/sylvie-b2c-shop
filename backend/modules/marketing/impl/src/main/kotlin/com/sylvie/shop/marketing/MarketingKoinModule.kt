package com.sylvie.shop.marketing

import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.marketing.api.MarketingAdminQuery
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.marketing.api.MarketingStatQuery
import com.sylvie.shop.marketing.application.ActivityAutoEndJob
import com.sylvie.shop.marketing.application.ActivityReservationExpireJob
import com.sylvie.shop.marketing.application.CouponExpireJob
import com.sylvie.shop.marketing.application.MarketingAdminService
import com.sylvie.shop.marketing.application.MarketingPortalService
import com.sylvie.shop.marketing.application.MarketingQueryImpl
import com.sylvie.shop.marketing.web.MarketingAdminApiModule
import com.sylvie.shop.marketing.web.MarketingPortalApiModule
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.product.api.spi.ActivityOfferPort
import org.koin.core.qualifier.named
import org.koin.dsl.module

val marketingKoinModule = module {
    single { MarketingQueryImpl(get()) }
    single<MarketingQuery> { get<MarketingQueryImpl>() }
    single<ActivityOfferPort> { get<MarketingQueryImpl>() }
    single<MarketingAdminQuery> { get<MarketingQueryImpl>() }
    single<MarketingStatQuery> { get<MarketingQueryImpl>() }

    single { MarketingPortalService(get(), get(), get(), get<MemberQuery>()) }
    single { MarketingAdminService(get(), get(), get()) }

    single<ApiModule>(named("marketing-apimodule-1")) { MarketingPortalApiModule(get()) }
    single<ApiModule>(named("marketing-apimodule-2")) { MarketingAdminApiModule(get()) }

    single<ScheduledJob>(named("marketing-scheduledjob-3")) { CouponExpireJob() }
    single<ScheduledJob>(named("marketing-scheduledjob-4")) { ActivityAutoEndJob() }
    single<ScheduledJob>(named("marketing-scheduledjob-5")) { ActivityReservationExpireJob(get()) }
}
