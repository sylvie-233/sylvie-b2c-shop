package com.sylvie.shop.payment

import com.sylvie.shop.payment.api.PaymentApi
import com.sylvie.shop.payment.api.PaymentReportApi
import com.sylvie.shop.payment.application.CloseExpiredPaymentsJob
import com.sylvie.shop.payment.application.FinanceAdminService
import com.sylvie.shop.payment.application.PaymentReportServiceImpl
import com.sylvie.shop.payment.application.PaymentService
import com.sylvie.shop.payment.web.AdminFinanceApiModule
import com.sylvie.shop.payment.web.PaymentCallbackApiModule
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.web.ApiModule
import org.koin.core.qualifier.named
import org.koin.dsl.module

/**
 * payment 模块 Koin 装配。
 * 基础单例（PayChannelAdapter / EventPublisher / BizNoGenerator 等）由 app 统一提供，本模块不重复定义。
 */
val paymentKoinModule = module {
    single { PaymentService(get(), get(), get()) }
    single<PaymentApi> { get<PaymentService>() }
    single { PaymentReportServiceImpl() }
    single<PaymentReportApi> { get<PaymentReportServiceImpl>() }
    single { FinanceAdminService(get()) }

    single<ScheduledJob>(named("payment-scheduledjob-1")) { CloseExpiredPaymentsJob() }
    single<ApiModule>(named("payment-apimodule-2")) { PaymentCallbackApiModule(get()) }
    single<ApiModule>(named("payment-apimodule-3")) { AdminFinanceApiModule(get()) }
}
