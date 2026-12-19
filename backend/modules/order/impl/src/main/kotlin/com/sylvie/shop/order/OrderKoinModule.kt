package com.sylvie.shop.order

import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.order.application.AdminOrderService
import com.sylvie.shop.order.application.AutoConfirmOrdersJob
import com.sylvie.shop.order.application.CheckoutService
import com.sylvie.shop.order.application.CloseUnpaidOrdersJob
import com.sylvie.shop.order.application.OrderAftersaleServiceImpl
import com.sylvie.shop.order.application.OrderAssembler
import com.sylvie.shop.order.application.OrderCompensator
import com.sylvie.shop.order.application.OrderPortalService
import com.sylvie.shop.order.application.OrderReportServiceImpl
import com.sylvie.shop.order.application.PaymentSucceededHandler
import com.sylvie.shop.order.application.ProductOrderUsageImpl
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.order.web.AdminOrderApiModule
import com.sylvie.shop.order.web.PortalCheckoutApiModule
import com.sylvie.shop.order.web.PortalOrderApiModule
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.product.api.spi.ProductOrderUsagePort
import org.koin.core.qualifier.named
import org.koin.dsl.module

/**
 * order 模块 Koin 装配。
 * 基础单例（EventPublisher、SettingProvider、MemberQuery、ProductQuery、InventoryCommand、MarketingQuery、
 * PaymentApi、CartApi、BizNoGenerator、LogisticsProvider、CacheClient）均由 app 或各自模块提供，本模块不重复绑定。
 */
val orderKoinModule = module {
    single { OrderRepository() }
    single { OrderCompensator(get(), get(), get()) }
    single { OrderAssembler(get(), get(), get(), get()) }
    single { CheckoutService(get(), get(), get(), get(), get(), get(), get()) }

    single {
        OrderPortalService(
            orderRepository = get(),
            checkoutService = get(),
            orderAssembler = get(),
            orderCompensator = get(),
            cartApi = get(),
            memberQuery = get(),
            marketingQuery = get(),
            inventoryCommand = get(),
            paymentApi = get(),
            eventPublisher = get(),
            bizNoGenerator = get(),
            settingProvider = get(),
            logisticsProvider = get(),
            cacheClient = getOrNull<CacheClient>(),
        )
    }
    single { AdminOrderService(get(), get(), get(), get(), get(), get()) }

    single { OrderAftersaleServiceImpl(get(), get()) }
    single<OrderAftersaleApi> { get<OrderAftersaleServiceImpl>() }
    single { OrderReportServiceImpl(get()) }
    single<OrderReportApi> { get<OrderReportServiceImpl>() }
    single { ProductOrderUsageImpl(get()) }
    single<ProductOrderUsagePort> { get<ProductOrderUsageImpl>() }

    single { PaymentSucceededHandler(get(), get(), get(), get(), get(), get()) }
    single<EventHandler>(named("order-eventhandler-1")) { get<PaymentSucceededHandler>() }

    single { CloseUnpaidOrdersJob(get(), get(), get(), getOrNull<CacheClient>()) }
    single<ScheduledJob>(named("order-scheduledjob-2")) { get<CloseUnpaidOrdersJob>() }
    single { AutoConfirmOrdersJob(get(), get(), get(), get()) }
    single<ScheduledJob>(named("order-scheduledjob-3")) { get<AutoConfirmOrdersJob>() }

    single<ApiModule>(named("order-apimodule-4")) { PortalCheckoutApiModule(get()) }
    single<ApiModule>(named("order-apimodule-5")) { PortalOrderApiModule(get()) }
    single<ApiModule>(named("order-apimodule-6")) { AdminOrderApiModule(get()) }
}
