package com.sylvie.shop.report.application

import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.order.api.OrderSnapshot
import com.sylvie.shop.payment.api.PaymentReportApi
import com.sylvie.shop.payment.api.RefundSnapshot
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.report.infrastructure.RptTrafficLogTable
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.jdbc.selectAll
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal
import java.time.LocalDate

/**
 * 核心看板只读聚合：
 * - GMV 按 paid_at 归属（已支付订单 goodsAmount，不扣退款）；
 * - 退款按退款成功时间归属（finishedAt，缺失回退 createdAt）；
 * - 环比取紧邻的等长上一周期；趋势按天输出区间内每一天。
 */
class DashboardReportService(
    private val orderReportApi: OrderReportApi,
    private val paymentReportApi: PaymentReportApi,
    private val productQuery: ProductQuery,
    private val inventoryCommand: InventoryCommand,
) {

    suspend fun dashboard(daysRaw: String?, startDateRaw: String?, endDateRaw: String?): DashboardDto =
        withContext(Dispatchers.IO) {
            val range = resolveDashboardRange(daysRaw, startDateRaw, endDateRaw)
            val previousRange = range.previous()

            // findOrders(null, null) 为全量订单，用于当前/上期订单数、待处理计数与最新订单
            val allOrders = orderReportApi.findOrders(null, null)
            val currentOrders = allOrders.filter { range.contains(it.createdAt) }
            val previousOrders = allOrders.filter { previousRange.contains(it.createdAt) }

            val currentPaidOrders = orderReportApi.findPaidOrders(range.start, range.end)
            val previousPaidOrders = orderReportApi.findPaidOrders(previousRange.start, previousRange.end)

            // 退款统一取全量后按成功时间过滤，避免跨期退款被漏算/错算
            val currentRefunds = paymentReportApi.findRefunds(null, null)
                .filter { it.status == REFUND_STATUS_SUCCESS && range.contains(refundTime(it)) }

            val gmv = Money.sum(currentPaidOrders.map { it.goodsAmount })
            val refundAmount = Money.sum(currentRefunds.map { it.amount })
            val netSales = Money.of(gmv.subtract(refundAmount))

            val validPaidOrders = currentPaidOrders.filter { it.payStatus != PAY_STATUS_REFUNDED }
            val avgOrderAmount = averageAmount(Money.sum(validPaidOrders.map { it.payAmount }), validPaidOrders.size)

            val distinctRefundOrders = currentRefunds.map { it.orderNo }.distinct().size
            val refundRate = percentOf(BigDecimal(distinctRefundOrders), BigDecimal(currentPaidOrders.size))

            val previousGmv = Money.sum(previousPaidOrders.map { it.goodsAmount })
            val previousValidPaidOrders = previousPaidOrders.filter { it.payStatus != PAY_STATUS_REFUNDED }
            val previousAvgAmount = averageAmount(
                Money.sum(previousValidPaidOrders.map { it.payAmount }),
                previousValidPaidOrders.size,
            )
            val compare = DashboardCompareDto(
                gmvRate = percentRate(gmv, previousGmv),
                orderCountRate = percentRate(BigDecimal(currentOrders.size), BigDecimal(previousOrders.size)),
                paidOrderCountRate = percentRate(
                    BigDecimal(currentPaidOrders.size),
                    BigDecimal(previousPaidOrders.size),
                ),
                avgOrderAmountRate = percentRate(avgOrderAmount, previousAvgAmount),
            )

            val productUv = dbQuery {
                RptTrafficLogTable.selectAll()
                    .where {
                        (RptTrafficLogTable.eventType eq 1.toShort()) and
                            (RptTrafficLogTable.createdAt greaterEq range.start) and
                            (RptTrafficLogTable.createdAt lessEq range.end) and
                            RptTrafficLogTable.notDeleted()
                    }
                    .map { it[RptTrafficLogTable.visitorId] }
                    .distinct()
                    .size
            }
            val metrics = DashboardMetricsDto(
                gmv = Money.format(gmv),
                netSales = Money.format(netSales),
                orderCount = currentOrders.size,
                paidOrderCount = currentPaidOrders.size,
                avgOrderAmount = Money.format(avgOrderAmount),
                refundRate = refundRate,
                pendingDeliverCount = allOrders.count { it.orderStatus == ORDER_STATUS_PENDING_DELIVER },
                lowStockCount = inventoryCommand.allStocks().count { it.available <= it.lowStockThreshold },
                pendingAfterSaleCount = allOrders.count { it.orderStatus == ORDER_STATUS_AFTER_SALE },
                productUv = productUv,
                orderConversionRate = percentCapped(BigDecimal(currentOrders.size), BigDecimal(productUv)),
                payConversionRate = percentCapped(BigDecimal(currentPaidOrders.size), BigDecimal(productUv)),
            )

            DashboardDto(
                range = DashboardRangeDto(
                    startDate = range.startDate.toString(),
                    endDate = range.endDate.toString(),
                    days = range.days,
                ),
                metrics = metrics,
                compare = compare,
                trend = buildTrend(range, currentOrders, currentPaidOrders, currentRefunds),
                topProducts = buildTopProducts(currentPaidOrders),
                orderStatusCounts = buildOrderStatusCounts(allOrders),
                recentOrders = buildRecentOrders(allOrders),
            )
        }

    private fun buildTrend(
        range: DateRange,
        orders: List<OrderSnapshot>,
        paidOrders: List<OrderSnapshot>,
        refunds: List<RefundSnapshot>,
    ): List<DashboardTrendPointDto> {
        val buckets = LinkedHashMap<LocalDate, TrendBucket>()
        var day = range.startDate
        while (!day.isAfter(range.endDate)) {
            buckets[day] = TrendBucket()
            day = day.plusDays(1)
        }

        orders.forEach { order ->
            buckets[order.createdAt.toLocalDate()]?.let { it.orderCount += 1 }
        }
        paidOrders.forEach { order ->
            val paidAt = order.paidAt ?: return@forEach
            buckets[paidAt.toLocalDate()]?.let {
                it.paidOrderCount += 1
                it.gmv = it.gmv.add(order.goodsAmount)
            }
        }
        refunds.forEach { refund ->
            buckets[refundTime(refund).toLocalDate()]?.let {
                it.refundAmount = it.refundAmount.add(refund.amount)
            }
        }

        return buckets.map { (date, bucket) ->
            DashboardTrendPointDto(
                date = date.toString(),
                gmv = Money.format(bucket.gmv),
                orderCount = bucket.orderCount,
                paidOrderCount = bucket.paidOrderCount,
                refundAmount = Money.format(bucket.refundAmount),
            )
        }
    }

    private fun buildTopProducts(paidOrders: List<OrderSnapshot>): List<DashboardTopProductDto> {
        if (paidOrders.isEmpty()) return emptyList()
        val items = orderReportApi.findOrderItemsByOrderIds(paidOrders.map { it.id })
        if (items.isEmpty()) return emptyList()

        val aggregated = LinkedHashMap<Long, TopProductAgg>()
        items.forEach { item ->
            val agg = aggregated.getOrPut(item.productId) {
                TopProductAgg(productName = item.productName, imageUrl = item.imageUrl)
            }
            agg.salesQty += item.quantity
            agg.gmv = agg.gmv.add(item.goodsAmount)
        }

        val topEntries = aggregated.map { (productId, agg) -> productId to agg }
            .sortedWith(
                compareByDescending<Pair<Long, TopProductAgg>> { it.second.gmv }
                    .thenByDescending { it.second.salesQty }
                    .thenBy { it.first },
            )
            .take(5)
        if (topEntries.isEmpty()) return emptyList()

        val products = productQuery.getProduct(topEntries.map { it.first })
        return topEntries.map { (productId, agg) ->
            val product = products[productId]
            DashboardTopProductDto(
                productId = productId,
                productName = product?.name?.takeIf { it.isNotBlank() } ?: agg.productName,
                imageUrl = product?.mainImage?.takeIf { it.isNotBlank() } ?: agg.imageUrl,
                salesQty = agg.salesQty,
                gmv = Money.format(agg.gmv),
            )
        }
    }

    private fun buildOrderStatusCounts(allOrders: List<OrderSnapshot>): Map<String, Int> {
        val counts = LinkedHashMap<String, Int>()
        for (status in 0..5) counts[status.toString()] = 0
        allOrders.forEach { order ->
            val key = order.orderStatus.toString()
            if (counts.containsKey(key)) counts[key] = (counts[key] ?: 0) + 1
        }
        return counts
    }

    private fun buildRecentOrders(allOrders: List<OrderSnapshot>): List<DashboardRecentOrderDto> =
        allOrders.sortedWith(
            compareByDescending<OrderSnapshot> { it.createdAt }.thenByDescending { it.id },
        ).take(5).map { order ->
            DashboardRecentOrderDto(
                orderNo = order.orderNo,
                payAmount = Money.format(order.payAmount),
                orderStatus = order.orderStatus,
                createdAt = TimeUtils.formatIsoRequired(order.createdAt),
                userId = order.userId,
            )
        }

    private class TrendBucket {
        var gmv: BigDecimal = Money.ZERO
        var orderCount: Int = 0
        var paidOrderCount: Int = 0
        var refundAmount: BigDecimal = Money.ZERO
    }

    private class TopProductAgg(
        val productName: String,
        val imageUrl: String,
    ) {
        var salesQty: Int = 0
        var gmv: BigDecimal = Money.ZERO
    }
}
