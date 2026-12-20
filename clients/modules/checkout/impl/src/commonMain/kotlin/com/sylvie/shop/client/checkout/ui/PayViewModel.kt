package com.sylvie.shop.client.checkout.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.checkout.data.CheckoutRepository
import com.sylvie.shop.client.checkout.domain.CheckoutLabels
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.PaymentDto
import com.sylvie.shop.client.core.model.ClientPlatform
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.runtime.copyTextToClipboard
import com.sylvie.shop.client.runtime.currentPlatform
import com.sylvie.shop.client.runtime.openExternalUrl
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PayUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val order: OrderDetailDto? = null,
    val payment: PaymentDto? = null,
    val creatingPayment: Boolean = false,
    val paying: Boolean = false,
    val confirming: Boolean = false,
    val cancelling: Boolean = false,
    val expired: Boolean = false,
    val redirecting: Boolean = false,
    val channel: Int = 1,
    val tradeType: Int = if (currentPlatform() == ClientPlatform.ANDROID) 3 else 0,
)

sealed interface PayEvent {
    data class Paid(val orderNo: String) : PayEvent
    data class OpenOrder(val orderNo: String, val paid: Boolean) : PayEvent
    data class OrderCancelled(val orderNo: String) : PayEvent
    data class ShowMessage(val message: String) : PayEvent
}

private enum class PollOutcome { PAID, CLOSED, TIMEOUT }

class PayViewModel(
    private val orderNo: String,
    private val repository: CheckoutRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(PayUiState())
    val state: StateFlow<PayUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<PayEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<PayEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, notFound = false) }
        viewModelScope.launch {
            repository.getOrder(orderNo)
                .onSuccess { order ->
                    _state.update { it.copy(loading = false, error = null, notFound = false, order = order, expired = isDeadlinePassed(order)) }
                    when {
                        order.orderStatus == 4 -> Unit // 已取消：停留在收银台展示取消态
                        order.orderStatus != 0 -> finishOpen(paid = order.payStatus == 1 || order.payStatus == 3)
                        order.payStatus == 1 || order.payStatus == 3 -> finishPaid()
                        else -> restorePayment(order)
                    }
                }
                .onFailure { error ->
                    val notFound = CheckoutLabels.isOrderNotFound(error)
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

    private fun isDeadlinePassed(order: OrderDetailDto): Boolean =
        com.sylvie.shop.client.core.time.TimeUtils.isExpired(order.payDeadline)

    private fun restorePayment(order: OrderDetailDto) {
        val snapshot = order.payment ?: return
        // 订单上的支付快照已支付：直接完成收银台，无需等待用户点击
        if (snapshot.status == 1) {
            finishPaid()
            return
        }
        // 已关闭/已退款等终态支付单不能作为当前待支付单复用，置空后重新发起时会创建新支付单
        if (snapshot.status != 0) {
            _state.update { it.copy(payment = null) }
            return
        }
        viewModelScope.launch {
            repository.getPayment(snapshot.paymentNo)
                .onSuccess { payment ->
                    when (payment.status) {
                        0 -> _state.update { it.copy(payment = payment) }
                        1 -> {
                            _state.update { it.copy(payment = payment) }
                            finishPaid()
                        }
                        else -> _state.update { it.copy(payment = null) }
                    }
                }
        }
    }

    fun pay() {
        val current = _state.value
        if (current.paying || current.creatingPayment || current.confirming || current.redirecting) return
        val order = current.order ?: return
        if (current.expired) {
            _events.tryEmit(PayEvent.ShowMessage("订单已超时，请刷新订单状态"))
            return
        }
        if (order.orderStatus != 0) {
            finishOpen(paid = order.payStatus == 1 || order.payStatus == 3)
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(paying = true) }
            try {
                // 仅待支付（status=0）的支付单可复用；已关闭/已退款/已支付的支付单重新发起时另建新单
                var payment = current.payment?.takeIf { it.status == 0 }
                if (payment == null) {
                    _state.update { it.copy(payment = null, creatingPayment = true) }
                    val created = repository.createPayment(orderNo, current.channel, current.tradeType)
                    _state.update { it.copy(creatingPayment = false) }
                    when (created) {
                        is AppResult.Success -> {
                            payment = created.data
                            if (payment.status == 1) {
                                _state.update { it.copy(paying = false, payment = payment) }
                                finishPaid()
                                return@launch
                            }
                            if (payment.status != 0) {
                                _state.update { it.copy(paying = false, payment = null) }
                                _events.tryEmit(PayEvent.ShowMessage("支付单已关闭，请重新发起支付"))
                                return@launch
                            }
                            _state.update { it.copy(payment = payment) }
                        }
                        is AppResult.Failure -> {
                            _state.update { it.copy(paying = false) }
                            _events.tryEmit(PayEvent.ShowMessage(created.error.userMessage()))
                            return@launch
                        }
                    }
                }
                if (payment.mock) {
                    when (val result = repository.mockPay(payment.paymentNo)) {
                        is AppResult.Success -> {
                            _state.update { it.copy(payment = result.data) }
                            when (pollOrder()) {
                                PollOutcome.PAID -> {
                                    _state.update { it.copy(paying = false) }
                                    finishPaid()
                                }
                                PollOutcome.CLOSED -> {
                                    _state.update { it.copy(paying = false) }
                                    finishOpen(paid = false)
                                }
                                PollOutcome.TIMEOUT -> {
                                    _state.update { it.copy(paying = false) }
                                    _events.tryEmit(PayEvent.ShowMessage("支付结果确认中，请稍后刷新"))
                                }
                            }
                        }
                        is AppResult.Failure -> {
                            _state.update { it.copy(paying = false) }
                            _events.tryEmit(PayEvent.ShowMessage(result.error.userMessage()))
                        }
                    }
                } else {
                    _state.update { it.copy(paying = false) }
                    val url = payment.payUrl
                    if (url.startsWith("http://") || url.startsWith("https://")) {
                        if (openExternalUrl(url)) {
                            _events.tryEmit(PayEvent.ShowMessage("已打开支付页面，完成支付后请点击刷新支付状态"))
                        } else {
                            _events.tryEmit(PayEvent.ShowMessage("无法打开支付页面，请复制支付链接到浏览器打开"))
                        }
                    } else if (url.isNotBlank() && copyTextToClipboard(url)) {
                        _events.tryEmit(PayEvent.ShowMessage("支付链接已复制，请到浏览器完成支付"))
                    } else {
                        _events.tryEmit(PayEvent.ShowMessage("当前支付渠道暂不可用，请稍后重试"))
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(paying = false, creatingPayment = false) }
                _events.tryEmit(PayEvent.ShowMessage("支付发起失败，请稍后重试"))
            }
        }
    }

    private suspend fun pollOrder(): PollOutcome {
        repeat(POLL_MAX_TIMES) {
            delay(POLL_INTERVAL_MS)
            when (val result = repository.getOrder(orderNo)) {
                is AppResult.Success -> {
                    val order = result.data
                    _state.update { it.copy(order = order) }
                    if (order.orderStatus == 4) return PollOutcome.CLOSED
                    if (order.payStatus == 1 || order.payStatus == 3 || order.orderStatus != 0) return PollOutcome.PAID
                }
                is AppResult.Failure -> Unit
            }
        }
        return PollOutcome.TIMEOUT
    }

    fun refreshStatus() {
        val current = _state.value
        if (current.confirming || current.redirecting || current.paying) return
        _state.update { it.copy(confirming = true) }
        viewModelScope.launch {
            val paymentNo = current.payment?.paymentNo
            if (paymentNo != null) {
                repository.queryPayment(paymentNo).onSuccess { updated ->
                    _state.update { state ->
                        state.copy(payment = updated.takeIf { it.status == 0 || it.status == 1 })
                    }
                }
            }
            repository.getOrder(orderNo)
                .onSuccess { order ->
                    _state.update { it.copy(confirming = false, order = order, expired = isDeadlinePassed(order) || it.expired) }
                    when {
                        order.orderStatus == 4 -> finishOpen(paid = false)
                        order.payStatus == 1 || order.payStatus == 3 || order.orderStatus != 0 -> finishPaid()
                        else -> _events.tryEmit(PayEvent.ShowMessage("尚未收到支付结果"))
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(confirming = false) }
                    _events.tryEmit(PayEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun cancelOrder() {
        val current = _state.value
        if (current.cancelling || current.redirecting || current.paying) return
        _state.update { it.copy(cancelling = true) }
        viewModelScope.launch {
            repository.cancelOrder(orderNo)
                .onSuccess {
                    _state.update { it.copy(cancelling = false, redirecting = true) }
                    _events.tryEmit(PayEvent.OrderCancelled(orderNo))
                }
                .onFailure { error ->
                    _state.update { it.copy(cancelling = false) }
                    _events.tryEmit(PayEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun onDeadlineExpired() {
        val current = _state.value
        if (current.expired && current.order?.orderStatus != 0) return
        _state.update { it.copy(expired = true) }
        if (current.order?.orderStatus != 0) return
        viewModelScope.launch {
            repository.getOrder(orderNo).onSuccess { order ->
                _state.update { it.copy(order = order) }
                if (order.orderStatus == 4) {
                    // 保持收银台取消态，用户可查看订单
                } else if (order.orderStatus != 0 || order.payStatus == 1 || order.payStatus == 3) {
                    finishPaid()
                }
            }
        }
    }

    private fun finishPaid() {
        if (_state.value.redirecting) return
        _state.update { it.copy(redirecting = true) }
        _events.tryEmit(PayEvent.Paid(orderNo))
    }

    private fun finishOpen(paid: Boolean) {
        if (_state.value.redirecting) return
        _state.update { it.copy(redirecting = true) }
        _events.tryEmit(PayEvent.OpenOrder(orderNo, paid))
    }

    private companion object {
        const val POLL_MAX_TIMES = 20
        const val POLL_INTERVAL_MS = 1500L
    }
}
