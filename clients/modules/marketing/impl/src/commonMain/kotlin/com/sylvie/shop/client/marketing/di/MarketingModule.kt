package com.sylvie.shop.client.marketing.di

import com.sylvie.shop.client.marketing.data.MarketingRepository
import com.sylvie.shop.client.marketing.ui.ActivitiesViewModel
import com.sylvie.shop.client.marketing.ui.ActivityDetailViewModel
import com.sylvie.shop.client.marketing.ui.CouponCenterViewModel
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

fun marketingModule() = module {
    single { MarketingRepository(apiClient = get()) }
    viewModelOf(::CouponCenterViewModel)
    viewModelOf(::ActivitiesViewModel)
    viewModel { params ->
        ActivityDetailViewModel(activityId = params.get(), repository = get())
    }
}
