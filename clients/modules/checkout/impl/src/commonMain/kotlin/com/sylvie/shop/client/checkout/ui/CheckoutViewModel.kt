package com.sylvie.shop.client.checkout.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.checkout.data.CheckoutRepository
import com.sylvie.shop.client.checkout.domain.CheckoutArgs
import com.sylvie.shop.client.checkout.domain.CheckoutLabels
import com.sylvie.shop.client.contract.model.CreateOrderRequest
import com.sylvie.shop.client.contract.model.InvoiceInput
import com.sylvie.shop.client.contract.model.OrderItemInput
import com.sylvie.shop.client.contract.model.PreviewRequest
import com.sylvie.shop.client.contract.model.PreviewResponse
import com.sylvie.shop.client.core.id.newIdempotencyKey
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.runtime.currentPlatform
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CheckoutUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val empty: Boolean = false,
    val preview: PreviewResponse? = null,
    val cartItemIds: List<Long> = emptyList(),
    val buyNowSkuId: Long? = null,
    val buyNowQuantity: Int = 1,
    val addressId: Long? = null,
    val selectedCouponRecordId: Long? = null,
    val usePoints: Boolean = false,
    val remark: String = "",
    val invoice: InvoiceInput? = null,
    val recalculating: Boolean = false,
    val submitting: Boolean = false,
    val priceChanged: Boolean = false,
    val idempotencyKey: String = newIdempotencyKey(),
    val initialized: Boolean = false,
    /** 最近一次成功预览所对应的输入（地址/券/积分）：重算失败时回滚到该状态，避免改动后的选项与旧金额不一致。 */
    val appliedAddressId: Long? = null,
    val appliedCouponRecordId: Long? = null,
    val appliedUsePoints: Boolean = false,
)

sealed interface CheckoutEvent {
    data class ShowMessage(val message: String) : CheckoutEvent
    data class OrderCreated(val orderNo: String) : CheckoutEvent
}

class CheckoutViewModel(
    private val args: CheckoutArgs,
    private val repository: CheckoutRepository,
    private val cartFacade: CartFacade,
) : ViewModel() {
    private val _state = MutableStateFlow(CheckoutUiState())
    val state: StateFlow<CheckoutUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<CheckoutEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<CheckoutEvent> = _events.asSharedFlow()

    /** 进入页面：首次初始化；从地址编辑等页面返回时仅刷新预览（保留已选地址/券/积分/备注/发票）。 */
    fun onEnter() {
        if (!_state.value.initialized) {
            initialLoad()
        } else {
            viewModelScope.launch { requestPreview(initial = false, resetKey = false) }
        }
    }

    fun retry() {
        if (_state.value.initialized) {
            viewModelScope.launch { requestPreview(initial = false, resetKey = false) }
        } else {
            initialLoad()
        }
    }

    private fun initialLoad() {
        _state.update { it.copy(loading = true, error = null, empty = false) }
        viewModelScope.launch {
            val buyNowSkuId = args.skuId
            if (buyNowSkuId != null) {
                _state.update {
                    it.copy(
                        buyNowSkuId = buyNowSkuId,
                        buyNowQuantity = args.quantity.coerceAtLeast(1),
                        cartItemIds = emptyList(),
                    )
                }
                requestPreview(initial = true, resetKey = true)
                return@launch
            }
            val ids = if (args.cartItemIds.isNotEmpty()) {
                args.cartItemIds
            } else {
                when (val cart = repository.getCart()) {
                    is com.sylvie.shop.client.core.result.AppResult.Success ->
                        cart.data.items.filter { it.valid && it.selected }.map { it.id }
                    is com.sylvie.shop.client.core.result.AppResult.Failure -> {
                        _state.update { it.copy(loading = false, empty = false, error = cart.error.userMessage()) }
                        return@launch
                    }
                }
            }
            if (ids.isEmpty()) {
                _state.update { it.copy(loading = false, empty = true, error = null, initialized = true) }
                return@launch
            }
            _state.update { it.copy(cartItemIds = ids, buyNowSkuId = null) }
            requestPreview(initial = true, resetKey = true)
        }
    }

    private suspend fun requestPreview(initial: Boolean, resetKey: Boolean) {
        val current = _state.value
        _state.update {
            it.copy(
                loading = initial,
                recalculating = !initial,
                error = if (initial) null else it.error,
                idempotencyKey = if (resetKey) newIdempotencyKey() else it.idempotencyKey,
            )
        }
        val request = PreviewRequest(
            cartItemIds = if (current.buyNowSkuId == null) current.cartItemIds else null,
            items = current.buyNowSkuId?.let { listOf(OrderItemInput(skuId = it, quantity = current.buyNowQuantity)) },
            addressId = current.addressId,
            couponRecordId = if (initial) null else (current.selectedCouponRecordId ?: 0L),
            usePoints = if (initial) null else current.usePoints,
            pointsToUse = null,
        )
        repository.preview(request)
            .onSuccess { response ->
                _state.update { state ->
                    val nextAddressId = response.addressId ?: state.addressId
                    val nextCouponId = response.selectedCouponRecordId
                        ?: if (initial) 0L else (state.selectedCouponRecordId ?: 0L)
                    val nextUsePoints = response.pointsUsed > 0
                    state.copy(
                        loading = false,
                        recalculating = false,
                        error = null,
                        empty = response.items.isEmpty(),
                        preview = response,
                        addressId = nextAddressId,
                        selectedCouponRecordId = nextCouponId,
                        usePoints = nextUsePoints,
                        priceChanged = response.priceChanged,
                        initialized = true,
                        appliedAddressId = nextAddressId,
                        appliedCouponRecordId = nextCouponId,
                        appliedUsePoints = nextUsePoints,
                    )
                }
            }
            .onFailure { error ->
                if (initial) {
                    _state.update {
                        it.copy(
                            loading = false,
                            recalculating = false,
                            error = if (CheckoutLabels.isCartEmptyError(error)) null else error.userMessage(),
                            empty = CheckoutLabels.isCartEmptyError(error),
                        )
                    }
                } else {
                    // 重算失败时回滚到上一次成功预览的选项，保证提交时前端选项、金额与预览一致
                    _state.update {
                        it.copy(
                            recalculating = false,
                            addressId = it.appliedAddressId,
                            selectedCouponRecordId = it.appliedCouponRecordId ?: 0L,
                            usePoints = it.appliedUsePoints,
                        )
                    }
                    _events.tryEmit(CheckoutEvent.ShowMessage("优惠信息更新失败：${error.userMessage()}"))
                }
            }
    }

    fun selectAddress(addressId: Long) {
        if (_state.value.recalculating || _state.value.submitting) return
        _state.update { it.copy(addressId = addressId) }
        viewModelScope.launch { requestPreview(initial = false, resetKey = true) }
    }

    fun selectCoupon(recordId: Long) {
        val current = _state.value
        if (current.recalculating || current.submitting) return
        if ((current.selectedCouponRecordId ?: 0L) == recordId) return
        _state.update { it.copy(selectedCouponRecordId = recordId) }
        viewModelScope.launch { requestPreview(initial = false, resetKey = true) }
    }

    fun togglePoints() {
        val current = _state.value
        val preview = current.preview ?: return
        if (current.recalculating || current.submitting) return
        if (!current.usePoints && (preview.points.maxDeductPoints <= 0 || preview.points.balance <= 0)) {
            _events.tryEmit(CheckoutEvent.ShowMessage("当前订单暂不可使用积分抵扣"))
            return
        }
        _state.update { it.copy(usePoints = !it.usePoints) }
        viewModelScope.launch { requestPreview(initial = false, resetKey = true) }
    }

    fun setRemark(text: String) {
        val limited = text.take(200)
        if (limited == _state.value.remark) return
        _state.update { it.copy(remark = limited, idempotencyKey = newIdempotencyKey()) }
    }

    fun setInvoice(invoice: InvoiceInput?) {
        _state.update { it.copy(invoice = invoice, idempotencyKey = newIdempotencyKey()) }
    }

    fun submit() {
        val current = _state.value
        if (current.submitting || current.recalculating) return
        val preview = current.preview ?: return
        val addressId = current.addressId
        if (addressId == null || preview.needAddress) {
            _events.tryEmit(CheckoutEvent.ShowMessage("请选择收货地址"))
            return
        }
        if (preview.items.any { !it.valid }) {
            _events.tryEmit(CheckoutEvent.ShowMessage("订单包含失效商品，请返回购物车修改"))
            return
        }
        if (current.buyNowSkuId == null && current.cartItemIds.isEmpty()) {
            _events.tryEmit(CheckoutEvent.ShowMessage("没有可结算的商品"))
            return
        }
        if (current.remark.length > 200) {
            _events.tryEmit(CheckoutEvent.ShowMessage("备注不能超过 200 字"))
            return
        }
        val request = CreateOrderRequest(
            addressId = addressId,
            cartItemIds = if (current.buyNowSkuId == null) current.cartItemIds else null,
            items = current.buyNowSkuId?.let { listOf(OrderItemInput(skuId = it, quantity = current.buyNowQuantity)) },
            couponRecordId = current.selectedCouponRecordId ?: 0L,
            usePoints = current.usePoints,
            pointsToUse = if (current.usePoints) preview.pointsUsed else 0,
            remark = current.remark.trim().ifBlank { null },
            invoice = current.invoice,
            source = currentPlatform().orderSource,
        )
        _state.update { it.copy(submitting = true) }
        viewModelScope.launch {
            repository.createOrder(request, current.idempotencyKey)
                .onSuccess { response ->
                    _state.update { it.copy(submitting = false) }
                    cartFacade.refreshCount()
                    _events.tryEmit(CheckoutEvent.OrderCreated(response.orderNo))
                }
                .onFailure { error ->
                    _state.update { it.copy(submitting = false) }
                    _events.tryEmit(CheckoutEvent.ShowMessage(error.userMessage()))
                    if (error is AppError.Api && error.code == 40003) {
                        requestPreview(initial = false, resetKey = false)
                    }
                }
        }
    }
}
