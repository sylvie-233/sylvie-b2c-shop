package com.sylvie.shop.client.order.data

import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.contract.model.AfterSaleDetailDto
import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.AppealAfterSaleRequest
import com.sylvie.shop.client.contract.model.ApplyAfterSaleRequest
import com.sylvie.shop.client.contract.model.CancelAfterSaleRequest
import com.sylvie.shop.client.contract.model.CancelOrderRequest
import com.sylvie.shop.client.contract.model.CreateReviewRequest
import com.sylvie.shop.client.contract.model.CreateReviewResponse
import com.sylvie.shop.client.contract.model.DictItemPublicDto
import com.sylvie.shop.client.contract.model.InvoiceApplyRequest
import com.sylvie.shop.client.contract.model.InvoiceDto
import com.sylvie.shop.client.contract.model.LogisticsResponse
import com.sylvie.shop.client.contract.model.OrderCountsResponse
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.OrderStatusResponse
import com.sylvie.shop.client.contract.model.PageAfterSaleListItemDto
import com.sylvie.shop.client.contract.model.PageOrderListItemDto
import com.sylvie.shop.client.contract.model.RebuyResponse
import com.sylvie.shop.client.contract.model.ShipBackAfterSaleRequest
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.network.ApiAuthMode
import com.sylvie.shop.client.network.ApiClient
import com.sylvie.shop.client.order.api.OrderCounts
import com.sylvie.shop.client.order.api.OrderCountsProvider

class OrderRepository(
    private val apiClient: ApiClient,
    private val cartFacade: CartFacade,
) : OrderCountsProvider {
    override suspend fun loadCounts(): AppResult<OrderCounts> = appCatching {
        val response: OrderCountsResponse = apiClient.get("/api/portal/orders/counts")
        val status = response.status
        OrderCounts(
            pendingPay = (status["0"] ?: 0L).toInt(),
            pendingDeliver = (status["1"] ?: 0L).toInt(),
            pendingReceive = (status["2"] ?: 0L).toInt(),
            completed = (status["3"] ?: 0L).toInt(),
            cancelled = (status["4"] ?: 0L).toInt(),
            afterSale = response.afterSale.toInt(),
        )
    }

    suspend fun pageOrders(status: Int?, page: Int, size: Int = 10): AppResult<PageOrderListItemDto> = appCatching {
        apiClient.get(
            path = "/api/portal/orders",
            query = mapOf("status" to status, "page" to page, "size" to size),
        )
    }

    suspend fun getOrder(orderNo: String): AppResult<OrderDetailDto> = appCatching {
        apiClient.get("/api/portal/orders/$orderNo")
    }

    suspend fun cancelOrder(orderNo: String, reason: String = "用户取消"): AppResult<OrderStatusResponse> = appCatching {
        apiClient.post("/api/portal/orders/$orderNo/cancel", CancelOrderRequest(reason = reason))
    }

    suspend fun confirmOrder(orderNo: String): AppResult<OrderStatusResponse> = appCatching {
        apiClient.postAction("/api/portal/orders/$orderNo/confirm")
    }

    suspend fun extendReceipt(orderNo: String): AppResult<OrderDetailDto> = appCatching {
        apiClient.postAction("/api/portal/orders/$orderNo/extend-receipt")
    }

    suspend fun getLogistics(orderNo: String): AppResult<LogisticsResponse> = appCatching {
        apiClient.get("/api/portal/orders/$orderNo/logistics")
    }

    /** 再次购买：成功后加入服务端购物车，并刷新购物车角标。 */
    suspend fun rebuy(orderNo: String): AppResult<RebuyResponse> = appCatching {
        val response: RebuyResponse = apiClient.postAction("/api/portal/orders/$orderNo/rebuy")
        if (response.addedCount > 0) {
            cartFacade.refreshCount()
        }
        response
    }

    suspend fun applyInvoice(
        orderNo: String,
        type: Int,
        title: String,
        taxNo: String?,
        email: String,
    ): AppResult<InvoiceDto> = appCatching {
        apiClient.post(
            path = "/api/portal/orders/$orderNo/invoice",
            body = InvoiceApplyRequest(type = type, title = title, taxNo = taxNo, email = email),
        )
    }

    // ---------- 售后 ----------

    suspend fun pageAfterSales(status: Int?, page: Int, size: Int = 10): AppResult<PageAfterSaleListItemDto> = appCatching {
        apiClient.get(
            path = "/api/portal/after-sales",
            query = mapOf("status" to status, "page" to page, "size" to size),
        )
    }

    suspend fun getAfterSale(afterSaleNo: String): AppResult<AfterSaleDetailDto> = appCatching {
        apiClient.get("/api/portal/after-sales/$afterSaleNo")
    }

    suspend fun applyAfterSale(request: ApplyAfterSaleRequest): AppResult<AfterSaleDetailDto> = appCatching {
        apiClient.post("/api/portal/after-sales", request)
    }

    suspend fun cancelAfterSale(afterSaleNo: String, reason: String = "用户取消"): AppResult<AfterSaleDetailDto> = appCatching {
        apiClient.post("/api/portal/after-sales/$afterSaleNo/cancel", CancelAfterSaleRequest(reason = reason))
    }

    suspend fun shipBackAfterSale(afterSaleNo: String, companyName: String, trackingNo: String): AppResult<AfterSaleDetailDto> = appCatching {
        apiClient.post(
            path = "/api/portal/after-sales/$afterSaleNo/ship-back",
            body = ShipBackAfterSaleRequest(companyName = companyName, trackingNo = trackingNo),
        )
    }

    suspend fun appealAfterSale(afterSaleNo: String, reason: String): AppResult<AfterSaleDetailDto> = appCatching {
        apiClient.post(
            path = "/api/portal/after-sales/$afterSaleNo/appeal",
            body = AppealAfterSaleRequest(reason = reason),
        )
    }

    /** 售后原因字典（公开接口；失败时回退内置原因列表）。 */
    suspend fun loadAfterSaleReasons(fallback: List<Pair<String, String>>): List<Pair<String, String>> {
        val result = appCatching {
            val items: List<DictItemPublicDto> = apiClient.get(
                path = "/api/portal/dicts/after_sale_reason",
                auth = ApiAuthMode.NONE,
            )
            items.map { it.value to it.label }
        }
        val reasons = when (result) {
            is AppResult.Success -> result.data
            is AppResult.Failure -> emptyList()
        }
        return reasons.ifEmpty { fallback }
    }

    /** 订单关联售后记录：契约无按订单过滤参数，取前 100 条按 orderNo 过滤（用于详情按钮矩阵）。 */
    suspend fun relatedAfterSales(orderNo: String): List<AfterSaleListItemDto> {
        val page = when (val result = pageAfterSales(status = null, page = 1, size = 100)) {
            is AppResult.Success -> result.data
            is AppResult.Failure -> return emptyList()
        }
        return page.list.filter { it.orderNo == orderNo }
    }

    // ---------- 评价 ----------

    suspend fun submitReview(request: CreateReviewRequest): AppResult<CreateReviewResponse> = appCatching {
        apiClient.post("/api/portal/reviews", request)
    }
}
