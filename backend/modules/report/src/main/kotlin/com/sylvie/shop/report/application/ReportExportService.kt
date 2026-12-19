package com.sylvie.shop.report.application

import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.web.FileResult
import java.time.format.DateTimeFormatter

/** 报表导出：所有导出文件头部固定输出统计口径说明与生成时间。 */
class ReportExportService(
    private val dashboardService: DashboardReportService,
    private val productService: ProductReportService,
    private val inventoryService: InventoryReportService,
    private val trafficService: TrafficReportService,
) {

    private fun nowText(): String =
        TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))

    private fun csvBytes(meta: List<String>, header: List<String>, rows: List<List<String>>): ByteArray {
        fun esc(value: String): String {
            val s = value.replace("\"", "\"\"")
            return if (s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r')) "\"$s\"" else s
        }
        val sb = StringBuilder("﻿")
        meta.forEach { line -> sb.append(esc(line)).append("\r\n") }
        sb.append("\r\n")
        sb.append(header.joinToString(",") { esc(it) }).append("\r\n")
        rows.forEach { row -> sb.append(row.joinToString(",") { esc(it) }).append("\r\n") }
        return sb.toString().toByteArray(Charsets.UTF_8)
    }

    suspend fun exportDashboard(daysRaw: String?, startDateRaw: String?, endDateRaw: String?): FileResult {
        val data = dashboardService.dashboard(daysRaw, startDateRaw, endDateRaw)
        val m = data.metrics
        val meta = listOf(
            "报表：核心数据看板",
            "统计口径：GMV 按支付时间归属的已支付订单商品金额（不含运费、不扣退款）；净销售额=GMV-退款成功金额；客单价剔除全额退款订单；转化率=订单数/商品详情页 UV",
            "统计区间：${data.range.startDate} ~ ${data.range.endDate}",
            "生成时间：${nowText()}",
        )
        val rows = listOf(
            listOf("GMV", m.gmv),
            listOf("净销售额", m.netSales),
            listOf("订单量", m.orderCount.toString()),
            listOf("支付订单数", m.paidOrderCount.toString()),
            listOf("客单价", m.avgOrderAmount),
            listOf("退款率(%)", m.refundRate),
            listOf("商品详情页 UV", m.productUv.toString()),
            listOf("下单转化率(%)", m.orderConversionRate),
            listOf("支付转化率(%)", m.payConversionRate),
        )
        val trendRows = data.trend.map {
            listOf(it.date, it.gmv, it.orderCount.toString(), it.paidOrderCount.toString(), it.refundAmount)
        }
        val allRows = rows + listOf(emptyList()) + listOf(listOf("日期", "GMV", "订单量", "支付订单数", "退款金额")) + trendRows
        val fileName = "dashboard_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(fileName, "text/csv; charset=utf-8", csvBytes(meta, listOf("指标", "数值"), allRows))
    }

    suspend fun exportProducts(
        startDateRaw: String?,
        endDateRaw: String?,
        sortRaw: String?,
        categoryIdRaw: String?,
        limitRaw: String?,
    ): FileResult {
        val rows = productService.rank(startDateRaw, endDateRaw, sortRaw, categoryIdRaw, limitRaw)
        val meta = listOf(
            "报表：商品销售排行",
            "统计口径：按已支付订单商品项聚合，销量=商品件数，GMV=商品金额（不含运费、不扣退款），退款按已完成退款数量/金额统计",
            "生成时间：${nowText()}",
        )
        val dataRows = rows.map {
            listOf(
                it.rank.toString(), it.productId.toString(), it.productName, it.salesQty.toString(),
                it.gmv, it.orderCount.toString(), it.refundQty.toString(), it.refundAmount,
            )
        }
        val fileName = "product_rank_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(
            fileName,
            "text/csv; charset=utf-8",
            csvBytes(meta, listOf("排名", "商品ID", "商品名称", "销量", "GMV", "订单数", "退款数量", "退款金额"), dataRows),
        )
    }

    suspend fun exportInventory(): FileResult {
        val data = inventoryService.report()
        val meta = listOf(
            "报表：库存报表",
            "统计口径：库存金额=在库数量×SKU 成本价；周转天数=平均库存金额÷近30天日均销售成本；滞销 SKU=近90天无销量且有库存",
            "生成时间：${nowText()}",
        )
        val summary = listOf(
            listOf("SKU 数量", data.skuCount.toString()),
            listOf("总库存数量", data.totalStock.toString()),
            listOf("库存金额", data.totalStockValue),
            listOf("低库存 SKU 数", data.lowStockCount.toString()),
            listOf("滞销 SKU 数", data.slowMovingCount.toString()),
            listOf("库存周转天数", data.turnoverDays),
        )
        val slowRows = data.slowMoving.map {
            listOf(it.skuCode, it.productName, it.skuName, it.stock.toString(), it.stockValue, it.salesQty90d.toString())
        }
        val allRows = summary + listOf(emptyList()) +
            listOf(listOf("SKU编码", "商品名称", "规格", "库存", "库存金额", "近90天销量")) + slowRows
        val fileName = "inventory_report_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(fileName, "text/csv; charset=utf-8", csvBytes(meta, listOf("指标", "数值"), allRows))
    }

    suspend fun exportTraffic(daysRaw: String?, startDateRaw: String?, endDateRaw: String?): FileResult {
        val data = trafficService.report(daysRaw, startDateRaw, endDateRaw)
        val meta = listOf(
            "报表：流量来源分析",
            "统计口径：UV=页面浏览去重访客数；PV=页面浏览次数；下单/支付数按埋点事件关联订单号去重；转化率=订单数/UV",
            "统计区间：${data.range.startDate} ~ ${data.range.endDate}",
            "生成时间：${nowText()}",
        )
        val rows = data.bySource.map {
            listOf(
                it.sourceText, it.uv.toString(), it.pv.toString(), it.orderCount.toString(),
                it.paidCount.toString(), it.orderConversionRate, it.payConversionRate,
            )
        } + listOf(
            listOf(
                "合计", data.summary.uv.toString(), data.summary.pv.toString(),
                data.summary.orderCount.toString(), data.summary.paidCount.toString(),
                data.summary.orderConversionRate, data.summary.payConversionRate,
            ),
        )
        val fileName = "traffic_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(
            fileName,
            "text/csv; charset=utf-8",
            csvBytes(meta, listOf("来源", "UV", "PV", "下单数", "支付数", "下单转化率(%)", "支付转化率(%)"), rows),
        )
    }
}
