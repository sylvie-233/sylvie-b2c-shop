package com.sylvie.shop.report.web

import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.publicPost
import com.sylvie.shop.report.application.DashboardReportService
import com.sylvie.shop.report.application.FinanceReportService
import com.sylvie.shop.report.application.InventoryReportService
import com.sylvie.shop.report.application.MarketingReportService
import com.sylvie.shop.report.application.ProductReportService
import com.sylvie.shop.report.application.ReportExportService
import com.sylvie.shop.report.application.TrackEventsRequest
import com.sylvie.shop.report.application.TrafficReportService
import com.sylvie.shop.report.application.TrafficTrackingService
import io.ktor.server.routing.Route

/** 报表与看板后台只读接口，basePath `/api/admin`。 */
class AdminReportApiModule(
    private val dashboardReportService: DashboardReportService,
    private val productReportService: ProductReportService,
    private val inventoryReportService: InventoryReportService,
    private val marketingReportService: MarketingReportService,
    private val financeReportService: FinanceReportService,
    private val trafficReportService: TrafficReportService,
    private val exportService: ReportExportService,
) : ApiModule {

    override val basePath: String = "/api/admin"

    override fun Route.register() {
        adminGet("/reports/dashboard", "report:dashboard", "数据看板") {
            dashboardReportService.dashboard(
                daysRaw = query("days"),
                startDateRaw = query("startDate"),
                endDateRaw = query("endDate"),
            )
        }
        adminGet("/reports/products", "report:product", "数据报表") {
            productReportService.rank(
                startDateRaw = query("startDate"),
                endDateRaw = query("endDate"),
                sortRaw = query("sort"),
                categoryIdRaw = query("categoryId"),
                limitRaw = query("limit"),
            )
        }
        adminGet("/reports/inventory", "report:inventory", "数据报表") {
            inventoryReportService.report()
        }
        adminGet("/marketing/stats", "marketing:stats", "营销管理") {
            marketingReportService.stats(
                startDateRaw = query("startDate"),
                endDateRaw = query("endDate"),
            )
        }
        adminGet("/reports/traffic", "report:traffic", "数据报表") {
            trafficReportService.report(
                daysRaw = query("days"),
                startDateRaw = query("startDate"),
                endDateRaw = query("endDate"),
            )
        }
        adminGet("/reports/dashboard/export", "report:dashboard", "数据看板") {
            exportService.exportDashboard(query("days"), query("startDate"), query("endDate"))
        }
        adminGet("/reports/products/export", "report:product", "数据报表") {
            exportService.exportProducts(
                startDateRaw = query("startDate"),
                endDateRaw = query("endDate"),
                sortRaw = query("sort"),
                categoryIdRaw = query("categoryId"),
                limitRaw = query("limit"),
            )
        }
        adminGet("/reports/inventory/export", "report:inventory", "数据报表") {
            exportService.exportInventory()
        }
        adminGet("/reports/traffic/export", "report:traffic", "数据报表") {
            exportService.exportTraffic(query("days"), query("startDate"), query("endDate"))
        }
        adminGet("/finance/summary", "finance:summary", "财务对账") {
            financeReportService.summary(
                startDateRaw = query("startDate"),
                endDateRaw = query("endDate"),
                granularityRaw = query("granularity"),
            )
        }
    }
}

/** 前台流量埋点：/api/portal（公开） */
class PortalTrafficApiModule(
    private val trackingService: TrafficTrackingService,
) : ApiModule {
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        publicPost("/track/events") {
            trackingService.record(principal?.userId, body<TrackEventsRequest>())
        }
    }
}
