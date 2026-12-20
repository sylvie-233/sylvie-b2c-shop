package com.sylvie.shop.client.checkout.di

import com.sylvie.shop.client.checkout.data.CheckoutRepository
import com.sylvie.shop.client.checkout.ui.CheckoutViewModel
import com.sylvie.shop.client.checkout.ui.PayViewModel
import org.koin.core.module.dsl.viewModel
import org.koin.dsl.module

fun checkoutModule() = module {
    single { CheckoutRepository(apiClient = get()) }

    viewModel { params ->
        CheckoutViewModel(
            args = params.get(),
            repository = get(),
            cartFacade = get(),
        )
    }
    viewModel { params ->
        PayViewModel(orderNo = params.get(), repository = get())
    }
}
