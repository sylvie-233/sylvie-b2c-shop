package com.sylvie.shop.cart

import com.sylvie.shop.cart.api.CartApi
import com.sylvie.shop.cart.application.CartApiImpl
import com.sylvie.shop.cart.application.CartService
import com.sylvie.shop.cart.infrastructure.CartRepository
import com.sylvie.shop.cart.web.PortalCartApiModule
import com.sylvie.shop.platform.web.ApiModule
import org.koin.core.qualifier.named
import org.koin.dsl.module

// cart 模块 Koin 装配；ProductQuery、SettingProvider 由其他模块与 app 统一提供。
val cartKoinModule = module {
    single { CartRepository() }
    single { CartService(get(), get(), get()) }
    single<CartApi> { CartApiImpl(get()) }
    single<ApiModule>(named("cart-apimodule-1")) { PortalCartApiModule(get()) }
}
