package com.sylvie.shop.client.order.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.contract.model.LogisticsResponse
import com.sylvie.shop.client.contract.model.OrderListItemDto
import com.sylvie.shop.client.contract.model.RebuyResponse
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.order.api.OrderCounts
import com.sylvie.shop.client.order.data.OrderRepository
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class OrderListUiState(
    val status: Int? = null,
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val items: List<OrderListItemDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val counts: OrderCounts? = null,
    val busyOrderNo: String? = null,
    val logisticsOrderNo: String? = null,
    val logisticsLoading: Boolean = false,
    val logistics: LogisticsResponse? = null,
)

sealed interface OrderListEvent {
    data class ShowMessage(val message: String) : OrderListEvent
    data class ShowRebuy(val result: RebuyResponse) : OrderListEvent
}

class OrderListViewModel(
    initialStatus: Int?,
    private val repository: OrderRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(OrderListUiState(status = initialStatus))
    val state: StateFlow<OrderListUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<OrderListEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<OrderListEvent> = _events.asSharedFlow()

    private var loadJob: Job? = null
    private var loadMoreJob: Job? = null

    /** 请求代次：切换订单状态标签后丢弃旧标签的在途响应，避免旧列表覆盖新标签。 */
    private var requestSeq = 0L

    fun load(refresh: Boolean = false) {
        val current = _state.value
        val requestedStatus = current.status
        val seq = ++requestSeq
        loadMoreJob?.cancel()
        loadJob?.cancel()
        if (refresh) {
            _state.update { it.copy(refreshing = true) }
        } else {
            _state.update { it.copy(loading = true, error = null, loadingMore = false, page = 1) }
        }
        loadCounts()
        loadJob = viewModelScope.launch {
            repository.pageOrders(requestedStatus, page = 1, size = PAGE_SIZE)
                .onSuccess { page ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onSuccess
                    _state.update {
                        it.copy(
                            loading = false,
                            refreshing = false,
                            error = null,
                            items = page.list,
                            total = page.total,
                            page = page.page,
                        )
                    }
                }
                .onFailure { error ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onFailure
                    AppLog.w(TAG, "加载订单失败: ${error.userMessage()}")
                    _state.update {
                        if (refresh && it.items.isNotEmpty()) {
                            it.copy(refreshing = false)
                        } else {
                            it.copy(loading = false, refreshing = false, error = error.userMessage(), items = emptyList(), total = 0)
                        }
                    }
                    if (refresh && _state.value.items.isNotEmpty()) {
                        _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                    }
                }
        }
    }

    fun refresh() = load(refresh = true)

    fun selectStatus(status: Int?) {
        if (status == _state.value.status) return
        _state.update { it.copy(status = status, items = emptyList(), total = 0, page = 1, error = null) }
        load()
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.refreshing || current.loadingMore || current.error != null) return
        if (current.items.size.toLong() >= current.total) return
        val requestedStatus = current.status
        val seq = requestSeq
        val nextPage = current.page + 1
        _state.update { it.copy(loadingMore = true) }
        loadMoreJob = viewModelScope.launch {
            repository.pageOrders(requestedStatus, nextPage, PAGE_SIZE)
                .onSuccess { page ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onSuccess
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            items = (it.items + page.list).distinctBy { item -> item.orderNo },
                            total = page.total,
                            page = page.page,
                        )
                    }
                }
                .onFailure { error ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onFailure
                    _state.update { it.copy(loadingMore = false) }
                    _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun cancelOrder(orderNo: String) {
        if (_state.value.busyOrderNo != null) return
        _state.update { it.copy(busyOrderNo = orderNo) }
        viewModelScope.launch {
            repository.cancelOrder(orderNo)
                .onSuccess {
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage("订单已取消"))
                    reloadQuietly()
                }
                .onFailure { error ->
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun confirmReceipt(orderNo: String) {
        if (_state.value.busyOrderNo != null) return
        _state.update { it.copy(busyOrderNo = orderNo) }
        viewModelScope.launch {
            repository.confirmOrder(orderNo)
                .onSuccess {
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage("已确认收货"))
                    reloadQuietly()
                }
                .onFailure { error ->
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun extendReceipt(orderNo: String) {
        if (_state.value.busyOrderNo != null) return
        _state.update { it.copy(busyOrderNo = orderNo) }
        viewModelScope.launch {
            repository.extendReceipt(orderNo)
                .onSuccess {
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage("已延长收货，系统将延迟 3 天自动确认"))
                    reloadQuietly()
                }
                .onFailure { error ->
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun rebuy(orderNo: String) {
        if (_state.value.busyOrderNo != null) return
        _state.update { it.copy(busyOrderNo = orderNo) }
        viewModelScope.launch {
            repository.rebuy(orderNo)
                .onSuccess { result ->
                    _state.update { it.copy(busyOrderNo = null) }
                    when {
                        result.addedCount > 0 -> _events.tryEmit(OrderListEvent.ShowRebuy(result))
                        result.skipped.isNotEmpty() -> _events.tryEmit(
                            OrderListEvent.ShowMessage(
                                "未能加入：" + result.skipped.joinToString("；") { "${it.productName}（${it.reason}）" },
                            ),
                        )
                        else -> _events.tryEmit(OrderListEvent.ShowMessage("订单中没有可再次购买的商品"))
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(busyOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun openLogistics(orderNo: String) {
        if (_state.value.logisticsLoading) return
        _state.update { it.copy(logisticsOrderNo = orderNo, logisticsLoading = true, logistics = null) }
        viewModelScope.launch {
            repository.getLogistics(orderNo)
                .onSuccess { data ->
                    _state.update { it.copy(logisticsLoading = false, logistics = data) }
                }
                .onFailure { error ->
                    _state.update { it.copy(logisticsLoading = false, logisticsOrderNo = null) }
                    _events.tryEmit(OrderListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun closeLogistics() {
        _state.update { it.copy(logisticsOrderNo = null, logisticsLoading = false, logistics = null) }
    }

    private fun reloadQuietly() {
        val current = _state.value
        val requestedStatus = current.status
        val seq = ++requestSeq
        loadJob?.cancel()
        loadMoreJob?.cancel()
        loadCounts()
        loadJob = viewModelScope.launch {
            repository.pageOrders(requestedStatus, page = 1, size = PAGE_SIZE)
                .onSuccess { page ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onSuccess
                    _state.update { it.copy(items = page.list, total = page.total, page = page.page, error = null, loading = false) }
                }
                .onFailure {
                    // 静默失败：保留当前列表，下次进入或刷新时再同步
                }
        }
    }

    private fun loadCounts() {
        viewModelScope.launch {
            repository.loadCounts().onSuccess { counts ->
                _state.update { it.copy(counts = counts) }
            }
        }
    }

    private companion object {
        const val TAG = "OrderListViewModel"
        const val PAGE_SIZE = 10
    }
}
