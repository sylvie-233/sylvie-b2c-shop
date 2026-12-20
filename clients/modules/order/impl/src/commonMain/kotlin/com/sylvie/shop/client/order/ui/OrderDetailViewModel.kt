package com.sylvie.shop.client.order.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.LogisticsResponse
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.RebuyResponse
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.order.data.OrderRepository
import com.sylvie.shop.client.order.domain.OrderRules
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class OrderDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val order: OrderDetailDto? = null,
    val relatedAfterSales: List<AfterSaleListItemDto> = emptyList(),
    val logistics: LogisticsResponse? = null,
    val logisticsLoading: Boolean = false,
    val logisticsError: String? = null,
    val logisticsExpanded: Boolean = false,
    val busyAction: String? = null,
)

sealed interface OrderDetailEvent {
    data class ShowMessage(val message: String) : OrderDetailEvent
    data class ShowRebuy(val result: RebuyResponse) : OrderDetailEvent
    data object InvoiceApplied : OrderDetailEvent
}

class OrderDetailViewModel(
    private val orderNo: String,
    private val repository: OrderRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(OrderDetailUiState())
    val state: StateFlow<OrderDetailUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<OrderDetailEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<OrderDetailEvent> = _events.asSharedFlow()

    fun load(refresh: Boolean = false) {
        if (!refresh) {
            _state.update { it.copy(loading = it.order == null, error = null, notFound = false) }
        }
        viewModelScope.launch {
            repository.getOrder(orderNo)
                .onSuccess { order ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            notFound = false,
                            order = order,
                        )
                    }
                    loadRelatedAfterSales()
                }
                .onFailure { error ->
                    AppLog.w(TAG, "加载订单详情失败: ${error.userMessage()}")
                    val notFound = OrderRules.isOrderNotFound(error)
                    if (refresh && _state.value.order != null) {
                        _events.tryEmit(OrderDetailEvent.ShowMessage(error.userMessage()))
                    } else {
                        _state.update {
                            it.copy(
                                loading = false,
                                notFound = notFound,
                                error = if (notFound) "订单不存在或无权查看" else error.userMessage(),
                            )
                        }
                    }
                }
        }
    }

    fun refresh() = load(refresh = true)

    private fun loadRelatedAfterSales() {
        viewModelScope.launch {
            val related = repository.relatedAfterSales(orderNo)
            _state.update { it.copy(relatedAfterSales = related) }
        }
    }

    fun toggleLogistics() {
        val current = _state.value
        if (current.logisticsExpanded) {
            _state.update { it.copy(logisticsExpanded = false) }
            return
        }
        _state.update { it.copy(logisticsExpanded = true) }
        if (_state.value.logistics == null && !_state.value.logisticsLoading) {
            loadLogistics()
        }
    }

    fun retryLogistics() = loadLogistics()

    private fun loadLogistics() {
        _state.update { it.copy(logisticsLoading = true, logisticsError = null) }
        viewModelScope.launch {
            repository.getLogistics(orderNo)
                .onSuccess { data ->
                    _state.update { it.copy(logisticsLoading = false, logistics = data, logisticsError = null) }
                }
                .onFailure { error ->
                    _state.update { it.copy(logisticsLoading = false, logisticsError = error.userMessage()) }
                }
        }
    }

    fun cancelOrder() {
        if (_state.value.busyAction != null) return
        _state.update { it.copy(busyAction = "cancel") }
        viewModelScope.launch {
            repository.cancelOrder(orderNo)
                .onSuccess {
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage("订单已取消"))
                    reloadQuietly()
                }
                .onFailure { error ->
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun confirmReceipt() {
        if (_state.value.busyAction != null) return
        _state.update { it.copy(busyAction = "confirm") }
        viewModelScope.launch {
            repository.confirmOrder(orderNo)
                .onSuccess {
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage("已确认收货"))
                    reloadQuietly()
                }
                .onFailure { error ->
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun extendReceipt() {
        if (_state.value.busyAction != null) return
        _state.update { it.copy(busyAction = "extend") }
        viewModelScope.launch {
            repository.extendReceipt(orderNo)
                .onSuccess { order ->
                    _state.update { it.copy(busyAction = null, order = order) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage("已延长收货，系统将延迟 3 天自动确认"))
                }
                .onFailure { error ->
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun rebuy() {
        if (_state.value.busyAction != null) return
        _state.update { it.copy(busyAction = "rebuy") }
        viewModelScope.launch {
            repository.rebuy(orderNo)
                .onSuccess { result ->
                    _state.update { it.copy(busyAction = null) }
                    when {
                        result.addedCount > 0 -> _events.tryEmit(OrderDetailEvent.ShowRebuy(result))
                        result.skipped.isNotEmpty() -> _events.tryEmit(
                            OrderDetailEvent.ShowMessage(
                                "未能加入：" + result.skipped.joinToString("；") { "${it.productName}（${it.reason}）" },
                            ),
                        )
                        else -> _events.tryEmit(OrderDetailEvent.ShowMessage("订单中没有可再次购买的商品"))
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun applyInvoice(type: Int, title: String, taxNo: String?, email: String) {
        if (_state.value.busyAction != null) return
        _state.update { it.copy(busyAction = "invoice") }
        viewModelScope.launch {
            repository.applyInvoice(orderNo, type, title, taxNo, email)
                .onSuccess {
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage("发票申请已提交"))
                    _events.tryEmit(OrderDetailEvent.InvoiceApplied)
                    reloadQuietly()
                }
                .onFailure { error ->
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(OrderDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private fun reloadQuietly() {
        viewModelScope.launch {
            repository.getOrder(orderNo).onSuccess { order ->
                _state.update { it.copy(order = order) }
                loadRelatedAfterSales()
            }
        }
    }

    private companion object {
        const val TAG = "OrderDetailViewModel"
    }
}
