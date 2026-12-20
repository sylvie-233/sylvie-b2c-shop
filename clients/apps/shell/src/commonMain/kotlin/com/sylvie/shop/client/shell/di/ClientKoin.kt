package com.sylvie.shop.client.shell.di

import com.sylvie.shop.client.account.di.accountModule as featureAccountModule
import com.sylvie.shop.client.catalog.di.catalogModule as featureCatalogModule
import com.sylvie.shop.client.cart.di.cartModule as featureCartModule
import com.sylvie.shop.client.checkout.di.checkoutModule as featureCheckoutModule
import com.sylvie.shop.client.content.di.contentModule as featureContentModule
import com.sylvie.shop.client.core.concurrent.AppDispatchers
import com.sylvie.shop.client.marketing.di.marketingModule as featureMarketingModule
import com.sylvie.shop.client.navigation.AppNavigator
import com.sylvie.shop.client.navigation.DefaultAppNavigator
import com.sylvie.shop.client.network.ApiBaseUrlProvider
import com.sylvie.shop.client.network.ApiClient
import com.sylvie.shop.client.network.FileUploader
import com.sylvie.shop.client.order.di.orderModule as featureOrderModule
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.storage.AppPreferences
import com.sylvie.shop.client.storage.KeyValueStore
import com.sylvie.shop.client.storage.createKeyValueStore
import com.sylvie.shop.client.storage.createSecureStorage
import org.koin.core.module.Module
import org.koin.dsl.module

/**
 * 平台层装配（组合根职责）：
 * - 存储/会话/网络/导航器/上传器等平台服务只在此实例化，feature 模块仅通过构造注入消费；
 * - 业务模块的 Koin 定义各自维护在自己的 `di/<Module>Module.kt`，由 [clientKoinModules] 汇总。
 */
fun platformModule(): Module = module {
    single { AppPreferences(store = createKeyValueStore("sylvie_prefs")) }
    // 游客购物车独立命名空间，避免与偏好设置混用
    single<KeyValueStore> { createKeyValueStore("sylvie_guest_cart") }
    single { SessionManager(secureStorage = createSecureStorage("sylvie_session")) }
    single { ApiBaseUrlProvider(preferences = get()) }
    single { ApiClient(sessionManager = get(), baseUrlProvider = get()) }
    single { FileUploader(apiClient = get()) }
    single { AppDispatchers() }
    single<AppNavigator> { DefaultAppNavigator(sessionManager = get()) }
}

/** 完整生产依赖图（Android 与 Desktop 共用；KoinGraphTest 亦加载此清单）。 */
fun clientKoinModules(): List<Module> = listOf(
    platformModule(),
    featureAccountModule(),
    featureCatalogModule(),
    featureCartModule(),
    featureCheckoutModule(),
    featureOrderModule(),
    featureMarketingModule(),
    featureContentModule(),
)
