package com.sylvie.shop.aftersale

import com.sylvie.shop.aftersale.application.AfterSaleRepository
import com.sylvie.shop.aftersale.application.AfterSaleService
import com.sylvie.shop.aftersale.application.AutoAuditAfterSaleJob
import com.sylvie.shop.aftersale.application.CloseUnshippedAfterSaleJob
import com.sylvie.shop.aftersale.application.RefundResultHandler
import com.sylvie.shop.aftersale.web.AdminAfterSaleApiModule
import com.sylvie.shop.aftersale.web.PortalAfterSaleApiModule
import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.platform.cache.LockExecutor
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.EventPublisher
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.product.api.ProductQuery
import org.koin.core.qualifier.named
import org.koin.dsl.module

// aftersale 模块 Koin 装配。基础单例（BizNoGenerator/EventPublisher/SettingProvider/LockExecutor 等）由 app 提供，不重复定义。
val aftersaleKoinModule = module {
    single { AfterSaleRepository() }
    single {
        AfterSaleService(
            orderApi = get<OrderAftersaleApi>(),
            paymentApi = get<PaymentApi>(),
            inventoryCommand = get<InventoryCommand>(),
            productQuery = get<ProductQuery>(),
            settingProvider = get<SettingProvider>(),
            eventPublisher = get<EventPublisher>(),
            bizNoGenerator = get<BizNoGenerator>(),
            lockExecutor = getOrNull<LockExecutor>(),
            repository = get<AfterSaleRepository>(),
        )
    }
    single<EventHandler>(named("aftersale-eventhandler-1")) { RefundResultHandler(get()) }
    single<ScheduledJob>(named("aftersale-scheduledjob-2")) { AutoAuditAfterSaleJob(get()) }
    single<ScheduledJob>(named("aftersale-scheduledjob-3")) { CloseUnshippedAfterSaleJob(get()) }
    single<ApiModule>(named("aftersale-apimodule-4")) { PortalAfterSaleApiModule(get()) }
    single<ApiModule>(named("aftersale-apimodule-5")) { AdminAfterSaleApiModule(get()) }
}
