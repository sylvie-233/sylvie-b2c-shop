package com.sylvie.shop.client.cart.di

import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.cart.data.CartRepository
import com.sylvie.shop.client.cart.data.GuestCartStore
import com.sylvie.shop.client.cart.ui.CartViewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.bind
import org.koin.dsl.module

fun cartModule() = module {
    single { GuestCartStore(get()) }
    single { CartRepository(apiClient = get(), sessionManager = get(), guestCartStore = get(), dispatchers = get()) } bind CartFacade::class
    viewModelOf(::CartViewModel)
}
