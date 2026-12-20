package com.sylvie.shop.client.cart.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.cart.data.CartRepository
import com.sylvie.shop.client.cart.domain.CartLineUi
import com.sylvie.shop.client.cart.domain.CartScreenData
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CartUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val data: CartScreenData? = null,
    val managing: Boolean = false,
    val pendingKey: String? = null,
    val deleting: Boolean = false,
    val lastRemoved: List<CartLineUi> = emptyList(),
)

sealed interface CartUiEvent {
    data class ShowMessage(val message: String) : CartUiEvent
    data class Removed(val count: Int) : CartUiEvent
}

class CartViewModel(
    private val repository: CartRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(CartUiState())
    val state: StateFlow<CartUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<CartUiEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<CartUiEvent> = _events.asSharedFlow()

    fun load(showLoading: Boolean = true) {
        viewModelScope.launch {
            _state.update { it.copy(loading = showLoading && it.data == null, error = if (showLoading) null else it.error) }
            repository.loadCartData()
                .onSuccess { data ->
                    _state.update { it.copy(loading = false, error = null, data = data) }
                }
                .onFailure { error ->
                    AppLog.w("CartViewModel", "加载购物车失败: ${error.userMessage()}")
                    _state.update {
                        it.copy(
                            loading = false,
                            error = error.userMessage(),
                            data = if (showLoading) null else it.data,
                        )
                    }
                }
        }
    }

    fun toggleManaging() {
        _state.update { it.copy(managing = !it.managing) }
    }

    fun toggleLine(line: CartLineUi) {
        if (!line.valid) return
        mutate(lineKey = line.key) { repository.toggleSelected(line.key, !line.selected) }
    }

    fun toggleAll() {
        val current = _state.value.data ?: return
        val target = !current.allSelected
        mutate(lineKey = ALL_KEY) { repository.selectAll(target) }
    }

    fun changeQuantity(line: CartLineUi, quantity: Int) {
        if (!line.valid) return
        val clamped = quantity.coerceIn(1, line.maxQuantity.coerceAtLeast(1))
        if (clamped == line.quantity) return
        mutate(lineKey = line.key) { repository.updateQuantity(line.key, clamped) }
    }

    fun removeLine(line: CartLineUi) {
        if (_state.value.deleting) return
        _state.update { it.copy(deleting = true) }
        viewModelScope.launch {
            repository.removeLines(listOf(line))
                .onSuccess { data ->
                    _state.update { it.copy(data = data, deleting = false, lastRemoved = listOf(line), managing = data.isEmpty.not() && it.managing) }
                    _events.tryEmit(CartUiEvent.Removed(1))
                }
                .onFailure { error ->
                    _state.update { it.copy(deleting = false) }
                    _events.tryEmit(CartUiEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun removeSelected() {
        val data = _state.value.data ?: return
        if (_state.value.deleting) return
        val targets = data.selectedLines
        if (targets.isEmpty()) {
            _events.tryEmit(CartUiEvent.ShowMessage("请选择要删除的商品"))
            return
        }
        _state.update { it.copy(deleting = true) }
        viewModelScope.launch {
            repository.removeLines(targets)
                .onSuccess { updated ->
                    _state.update { it.copy(data = updated, deleting = false, lastRemoved = targets) }
                    _events.tryEmit(CartUiEvent.Removed(targets.size))
                }
                .onFailure { error ->
                    _state.update { it.copy(deleting = false) }
                    _events.tryEmit(CartUiEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun clearAll() {
        val data = _state.value.data ?: return
        if (_state.value.deleting) return
        val removed = data.lines
        _state.update { it.copy(deleting = true) }
        viewModelScope.launch {
            repository.clearCart(onlyInvalid = false)
                .onSuccess { updated ->
                    _state.update { it.copy(data = updated, deleting = false, lastRemoved = removed, managing = false) }
                    _events.tryEmit(CartUiEvent.Removed(removed.size))
                }
                .onFailure { error ->
                    _state.update { it.copy(deleting = false) }
                    _events.tryEmit(CartUiEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun clearInvalid() {
        if (_state.value.deleting) return
        _state.update { it.copy(deleting = true) }
        viewModelScope.launch {
            repository.clearCart(onlyInvalid = true)
                .onSuccess { updated ->
                    _state.update { it.copy(data = updated, deleting = false) }
                    _events.tryEmit(CartUiEvent.ShowMessage("已清理失效商品"))
                }
                .onFailure { error ->
                    _state.update { it.copy(deleting = false) }
                    _events.tryEmit(CartUiEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun undoRemove() {
        val lines = _state.value.lastRemoved
        if (lines.isEmpty()) return
        viewModelScope.launch {
            repository.restoreLines(lines)
                .onSuccess { data ->
                    _state.update { it.copy(data = data, lastRemoved = emptyList()) }
                    _events.tryEmit(CartUiEvent.ShowMessage("已恢复商品"))
                }
                .onFailure { error ->
                    _events.tryEmit(CartUiEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private fun mutate(lineKey: String?, block: suspend () -> com.sylvie.shop.client.core.result.AppResult<CartScreenData>) {
        if (_state.value.pendingKey != null) return
        _state.update { it.copy(pendingKey = lineKey) }
        viewModelScope.launch {
            block()
                .onSuccess { data -> _state.update { it.copy(data = data, pendingKey = null) } }
                .onFailure { error ->
                    _state.update { it.copy(pendingKey = null) }
                    _events.tryEmit(CartUiEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private companion object {
        const val ALL_KEY = "__all__"
    }
}
