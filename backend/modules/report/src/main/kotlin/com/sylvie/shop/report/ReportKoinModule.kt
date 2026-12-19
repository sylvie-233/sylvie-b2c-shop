package com.sylvie.shop.report

import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.report.application.DashboardReportService
import com.sylvie.shop.report.application.FinanceReportService
import com.sylvie.shop.report.application.InventoryReportService
import com.sylvie.shop.report.application.MarketingReportService
import com.sylvie.shop.report.application.ProductReportService
import com.sylvie.shop.report.application.ReportExportService
import com.sylvie.shop.report.application.TrafficReportService
import com.sylvie.shop.report.application.TrafficTrackingService
import com.sylvie.shop.report.web.PortalTrafficApiModule
import com.sylvie.shop.report.web.AdminReportApiModule
import org.koin.core.qualifier.named
import org.koin.dsl.module

/**
 * report 模块 Koin 装配：只读聚合，无自有业务表与跨模块端口实现。
 * 依赖端口（OrderReportApi/PaymentReportApi/ProductQuery/InventoryCommand/
 * MarketingAdminQuery/MarketingStatQuery/SettingProvider）由各模块与 app 提供。
 */
val reportKoinModule = module {
    single { DashboardReportService(get(), get(), get(), get()) }
    single { ProductReportService(get(), get()) }
    single { InventoryReportService(get(), get(), get(), get()) }
    single { MarketingReportService(get(), get(), get()) }
    single { FinanceReportService(get(), get()) }
    single { TrafficTrackingService() }
    single { TrafficReportService() }
    single { ReportExportService(get(), get(), get(), get()) }
    single<ApiModule>(named("report-apimodule-1")) { AdminReportApiModule(get(), get(), get(), get(), get(), get(), get()) }
    single<ApiModule>(named("report-apimodule-2")) { PortalTrafficApiModule(get()) }
}
