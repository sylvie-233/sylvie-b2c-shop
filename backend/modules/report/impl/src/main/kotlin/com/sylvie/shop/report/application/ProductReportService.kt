package com.sylvie.shop.report.application

import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.product.api.CategoryNode
import com.sylvie.shop.product.api.ProductQuery
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal

/**
 * 商品销量/销售额排行：基于已支付订单（paid_at 区间）的订单项聚合。
 * 退款数量/金额直接取订单项 refundedQty/refundedAmount。
 */
class ProductReportService(
    private val orderReportApi: OrderReportApi,
    private val productQuery: ProductQuery,
) {

    suspend fun rank(
        startDateRaw: String?,
        endDateRaw: String?,
        sortRaw: String?,
        categoryIdRaw: String?,
        limitRaw: String?,
    ): List<ProductRankDto> = withContext(Dispatchers.IO) {
        val range = resolveRange(startDateRaw, endDateRaw)
        val sort = parseSort(sortRaw)
        val categoryId = parseOptionalLong(categoryIdRaw, "categoryId")
        val limit = parseLimit(limitRaw, default = 50, max = 100)

        val paidOrders = orderReportApi.findPaidOrders(range.start, range.end)
        if (paidOrders.isEmpty()) return@withContext emptyList()
        val items = orderReportApi.findOrderItemsByOrderIds(paidOrders.map { it.id })
        if (items.isEmpty()) return@withContext emptyList()

        val aggregated = LinkedHashMap<Long, ProductSalesAgg>()
        items.forEach { item ->
            val agg = aggregated.getOrPut(item.productId) {
                ProductSalesAgg(productName = item.productName, imageUrl = item.imageUrl)
            }
            agg.salesQty += item.quantity
            agg.gmv = agg.gmv.add(item.goodsAmount)
            agg.orderIds.add(item.orderId)
            agg.refundQty += item.refundedQty
            agg.refundAmount = agg.refundAmount.add(item.refundedAmount)
        }

        val products = productQuery.getProduct(aggregated.keys.toList())
        val allowedCategoryIds = categoryId?.let { resolveCategorySubtree(it) }

        val candidates = aggregated.map { (productId, agg) -> productId to agg }.filter { (productId, _) ->
            if (allowedCategoryIds == null) {
                true
            } else {
                val product = products[productId]
                product != null && product.categoryId in allowedCategoryIds
            }
        }

        val sorted = if (sort == "sales") {
            candidates.sortedWith(
                compareByDescending<Pair<Long, ProductSalesAgg>> { it.second.salesQty }
                    .thenByDescending { it.second.gmv }
                    .thenBy { it.first },
            )
        } else {
            candidates.sortedWith(
                compareByDescending<Pair<Long, ProductSalesAgg>> { it.second.gmv }
                    .thenByDescending { it.second.salesQty }
                    .thenBy { it.first },
            )
        }

        sorted.take(limit).mapIndexed { index, (productId, agg) ->
            val product = products[productId]
            ProductRankDto(
                rank = index + 1,
                productId = productId,
                productName = product?.name?.takeIf { it.isNotBlank() } ?: agg.productName,
                imageUrl = product?.mainImage?.takeIf { it.isNotBlank() } ?: agg.imageUrl,
                categoryId = product?.categoryId ?: 0L,
                salesQty = agg.salesQty,
                gmv = Money.format(agg.gmv),
                orderCount = agg.orderIds.size,
                refundQty = agg.refundQty,
                refundAmount = Money.format(agg.refundAmount),
            )
        }
    }

    /** 类目筛选支持选中父类目时包含其所有子类目；树中找不到时退回精确匹配。 */
    private fun resolveCategorySubtree(categoryId: Long): Set<Long> {
        val tree = productQuery.getCategoryTree()
        return findSubtree(tree, categoryId) ?: setOf(categoryId)
    }

    private fun findSubtree(nodes: List<CategoryNode>, targetId: Long): Set<Long>? {
        for (node in nodes) {
            if (node.id == targetId) return collectIds(node)
            val found = findSubtree(node.children, targetId)
            if (found != null) return found
        }
        return null
    }

    private fun collectIds(root: CategoryNode): Set<Long> {
        val ids = LinkedHashSet<Long>()
        fun walk(node: CategoryNode) {
            ids.add(node.id)
            node.children.forEach { walk(it) }
        }
        walk(root)
        return ids
    }

    private class ProductSalesAgg(
        val productName: String,
        val imageUrl: String,
    ) {
        var salesQty: Int = 0
        var gmv: BigDecimal = Money.ZERO
        val orderIds: MutableSet<Long> = HashSet()
        var refundQty: Int = 0
        var refundAmount: BigDecimal = Money.ZERO
    }
}
