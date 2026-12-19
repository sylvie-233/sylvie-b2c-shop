package com.sylvie.shop.report.application

import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.SkuSnapshot
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal
import java.math.RoundingMode

/**
 * 库存报表：
 * - 库存金额 = Σ stock * costPrice；
 * - 低库存 = available <= lowStockThreshold（缺失时回退系统参数 low_stock_default_threshold）；
 * - 周转天数 = totalStockValue / (近 30 天已支付订单成本额 / 30)；
 * - 滞销 = 近 90 天已支付订单销量为 0 的 SKU，按库存金额降序取前 50。
 */
class InventoryReportService(
    private val productQuery: ProductQuery,
    private val inventoryCommand: InventoryCommand,
    private val orderReportApi: OrderReportApi,
    private val settingProvider: SettingProvider,
) {

    suspend fun report(): InventoryReportDto = withContext(Dispatchers.IO) {
        val now = TimeUtils.now()
        val skus = productQuery.allSkuSnapshots()
        val stocks = inventoryCommand.allStocks()
        val skuMap = skus.associateBy { it.skuId }
        val stockMap = stocks.associateBy { it.skuId }
        val defaultThreshold = settingProvider.getInt("low_stock_default_threshold", 5)

        // 一次取近 90 天已支付订单及订单项；30 天成本额从中按 paidAt 筛出，避免重复查询与 N+1
        val start90 = now.minusDays(90)
        val start30 = now.minusDays(30)
        val paidOrders90 = orderReportApi.findPaidOrders(start90, now)
        val items90 = if (paidOrders90.isEmpty()) {
            emptyList()
        } else {
            orderReportApi.findOrderItemsByOrderIds(paidOrders90.map { it.id })
        }
        val paidOrderIds30 = paidOrders90
            .filter { order ->
                val paidAt = order.paidAt
                paidAt != null && !paidAt.isBefore(start30)
            }
            .map { it.id }
            .toHashSet()

        val salesQtyBySku90 = HashMap<Long, Int>()
        var costAmount30 = Money.ZERO
        items90.forEach { item ->
            salesQtyBySku90[item.skuId] = (salesQtyBySku90[item.skuId] ?: 0) + item.quantity
            if (item.orderId in paidOrderIds30) {
                val costPrice = skuMap[item.skuId]?.costPrice ?: BigDecimal.ZERO
                costAmount30 = costAmount30.add(costPrice.multiply(BigDecimal(item.quantity)))
            }
        }
        costAmount30 = Money.of(costAmount30)

        val stockValues = ArrayList<BigDecimal>(skus.size)
        var totalStock = 0
        var lowStockCount = 0
        val slowCandidates = ArrayList<SlowCandidate>()

        skus.forEach { sku ->
            val stockInfo = stockMap[sku.skuId]
            val stock = stockInfo?.stock ?: 0
            val stockValue = Money.of(sku.costPrice.multiply(BigDecimal(stock)))
            stockValues.add(stockValue)
            totalStock += stock

            val available = stockInfo?.available ?: 0
            val threshold = stockInfo?.lowStockThreshold ?: defaultThreshold
            if (available <= threshold) lowStockCount += 1

            val salesQty90d = salesQtyBySku90[sku.skuId] ?: 0
            if (salesQty90d == 0) {
                slowCandidates.add(SlowCandidate(sku, stock, stockValue, salesQty90d))
            }
        }

        val totalStockValue = Money.sum(stockValues)
        val turnoverDays = if (costAmount30.signum() <= 0) {
            "0.0"
        } else {
            // totalStockValue / (costAmount30 / 30)，避免中间结果舍入误差
            totalStockValue.multiply(BigDecimal(30))
                .divide(costAmount30, 1, RoundingMode.HALF_UP)
                .toPlainString()
        }

        val slowMoving = slowCandidates
            .sortedWith(
                compareByDescending<SlowCandidate> { it.stockValue }.thenBy { it.sku.skuId },
            )
            .take(50)
            .map { candidate ->
                SlowMovingSkuDto(
                    skuId = candidate.sku.skuId,
                    productId = candidate.sku.productId,
                    productName = candidate.sku.productName,
                    skuName = candidate.sku.skuName,
                    skuCode = candidate.sku.skuCode,
                    stock = candidate.stock,
                    stockValue = Money.format(candidate.stockValue),
                    salesQty90d = candidate.salesQty90d,
                )
            }

        InventoryReportDto(
            skuCount = skus.size,
            totalStock = totalStock,
            totalStockValue = Money.format(totalStockValue),
            lowStockCount = lowStockCount,
            slowMovingCount = slowCandidates.size,
            turnoverDays = turnoverDays,
            slowMoving = slowMoving,
        )
    }

    private class SlowCandidate(
        val sku: SkuSnapshot,
        val stock: Int,
        val stockValue: BigDecimal,
        val salesQty90d: Int,
    )
}
