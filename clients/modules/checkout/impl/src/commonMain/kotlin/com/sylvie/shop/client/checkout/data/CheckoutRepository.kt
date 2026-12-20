package com.sylvie.shop.client.checkout.data

import com.sylvie.shop.client.contract.model.CancelOrderRequest
import com.sylvie.shop.client.contract.model.CartView
import com.sylvie.shop.client.contract.model.CreateOrderRequest
import com.sylvie.shop.client.contract.model.CreateOrderResponse
import com.sylvie.shop.client.contract.model.CreatePaymentRequest
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.OrderStatusResponse
import com.sylvie.shop.client.contract.model.PaymentDto
import com.sylvie.shop.client.contract.model.PreviewRequest
import com.sylvie.shop.client.contract.model.PreviewResponse
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.network.ApiClient

class CheckoutRepository(
    private val apiClient: ApiClient,
) {
    suspend fun preview(request: PreviewRequest): AppResult<PreviewResponse> = appCatching {
        apiClient.post("/api/portal/checkout/preview", request)
    }

    suspend fun getCart(): AppResult<CartView> = appCatching {
        apiClient.get("/api/portal/cart")
    }

    suspend fun createOrder(request: CreateOrderRequest, idempotencyKey: String): AppResult<CreateOrderResponse> = appCatching {
        apiClient.post(
            path = "/api/portal/orders",
            body = request,
            headers = mapOf("Idempotency-Key" to idempotencyKey),
        )
    }

    suspend fun getOrder(orderNo: String): AppResult<OrderDetailDto> = appCatching {
        apiClient.get("/api/portal/orders/$orderNo")
    }

    suspend fun cancelOrder(orderNo: String, reason: String = "用户取消"): AppResult<OrderStatusResponse> = appCatching {
        apiClient.post("/api/portal/orders/$orderNo/cancel", CancelOrderRequest(reason = reason))
    }

    suspend fun createPayment(orderNo: String, channel: Int, tradeType: Int): AppResult<PaymentDto> = appCatching {
        apiClient.post(
            path = "/api/portal/payments",
            body = CreatePaymentRequest(orderNo = orderNo, channel = channel, tradeType = tradeType),
        )
    }

    suspend fun getPayment(paymentNo: String): AppResult<PaymentDto> = appCatching {
        apiClient.get("/api/portal/payments/$paymentNo")
    }

    suspend fun queryPayment(paymentNo: String): AppResult<PaymentDto> = appCatching {
        apiClient.postAction("/api/portal/payments/$paymentNo/query")
    }

    suspend fun mockPay(paymentNo: String): AppResult<PaymentDto> = appCatching {
        apiClient.postAction("/api/portal/payments/$paymentNo/mock-pay")
    }
}
