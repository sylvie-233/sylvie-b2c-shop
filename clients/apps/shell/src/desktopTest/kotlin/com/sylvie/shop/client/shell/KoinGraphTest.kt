package com.sylvie.shop.client.shell

import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.cart.data.CartRepository
import com.sylvie.shop.client.catalog.data.CatalogRepository
import com.sylvie.shop.client.checkout.data.CheckoutRepository
import com.sylvie.shop.client.content.data.ContentRepository
import com.sylvie.shop.client.marketing.data.MarketingRepository
import com.sylvie.shop.client.navigation.AppNavigator
import com.sylvie.shop.client.network.ApiClient
import com.sylvie.shop.client.network.ApiBaseUrlProvider
import com.sylvie.shop.client.network.FileUploader
import com.sylvie.shop.client.order.api.OrderCountsProvider
import com.sylvie.shop.client.order.data.OrderRepository
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.shell.di.clientKoinModules
import com.sylvie.shop.client.storage.AppPreferences
import org.koin.dsl.koinApplication
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertNotNull
import kotlin.test.assertSame
import kotlin.test.assertTrue

/**
 * 运行期依赖图校验（对应后端 KoinGraphTest）：
 * - 以桌面 actual 实现启动完整生产模块清单，确保所有单例可解析、无缺失绑定；
 * - 验证跨模块端口 fail-fast（CartFacade / OrderCountsProvider / AppNavigator）。
 */
class KoinGraphTest {
    @Test
    fun productionGraphResolvesCrossModuleFacades() {
        val tempDir = Files.createTempDirectory("sylvie-koin-graph").toFile()
        System.setProperty("sylvie.home", tempDir.absolutePath)
        val app = koinApplication { modules(clientKoinModules()) }
        try {
            val koin = app.koin
            assertNotNull(koin.get<SessionManager>())
            assertNotNull(koin.get<AppPreferences>())
            assertNotNull(koin.get<ApiBaseUrlProvider>())
            assertNotNull(koin.get<ApiClient>())
            assertNotNull(koin.get<FileUploader>())
            assertNotNull(koin.get<AppNavigator>())
            assertSame(koin.get<CartRepository>(), koin.get<CartFacade>())
            assertSame(koin.get<OrderRepository>(), koin.get<OrderCountsProvider>())
            assertNotNull(koin.get<AccountRepository>())
            assertNotNull(koin.get<CatalogRepository>())
            assertNotNull(koin.get<CheckoutRepository>())
            assertNotNull(koin.get<MarketingRepository>())
            assertNotNull(koin.get<ContentRepository>())
            assertTrue(tempDir.exists())
        } finally {
            app.close()
            System.clearProperty("sylvie.home")
            tempDir.deleteRecursively()
        }
    }
}
