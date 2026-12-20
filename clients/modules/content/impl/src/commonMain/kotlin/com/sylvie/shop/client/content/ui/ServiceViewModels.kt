package com.sylvie.shop.client.content.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.contract.model.CscConfigDto
import com.sylvie.shop.client.contract.model.PortalTicketDetailDto
import com.sylvie.shop.client.contract.model.PortalTicketDto
import com.sylvie.shop.client.contract.model.TicketCreateRequest
import com.sylvie.shop.client.content.data.ContentRepository
import com.sylvie.shop.client.content.domain.ContentLabels
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.network.FileUploader
import com.sylvie.shop.client.runtime.PickedFile
import com.sylvie.shop.client.session.SessionManager
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 客服中心 ====================

data class ServiceUiState(
    val configLoading: Boolean = true,
    val configError: String? = null,
    val config: CscConfigDto? = null,
    val ticketsLoading: Boolean = false,
    val ticketsError: String? = null,
    val tickets: List<PortalTicketDto> = emptyList(),
    val ticketsTotal: Long = 0L,
    val ticketsPage: Int = 1,
    val ticketsLoadingMore: Boolean = false,
    val authenticated: Boolean = false,
    val showTicketSheet: Boolean = false,
    val ticketType: Int = 0,
    val orderNo: String = "",
    val description: String = "",
    val contact: String = "",
    val images: List<String> = emptyList(),
    val uploading: Boolean = false,
    val submitting: Boolean = false,
    val fieldErrors: Map<String, String> = emptyMap(),
)

sealed interface ServiceEvent {
    data class ShowMessage(val message: String) : ServiceEvent
    data object RequireLogin : ServiceEvent
    data class TicketCreated(val ticketNo: String) : ServiceEvent
}

class ServiceViewModel(
    private val initialOrderNo: String?,
    private val repository: ContentRepository,
    private val sessionManager: SessionManager,
    private val uploader: FileUploader,
) : ViewModel() {
    private val _state = MutableStateFlow(
        ServiceUiState(
            authenticated = sessionManager.isAuthenticated(),
            orderNo = initialOrderNo.orEmpty(),
        ),
    )
    val state: StateFlow<ServiceUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<ServiceEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<ServiceEvent> = _events.asSharedFlow()

    init {
        viewModelScope.launch {
            sessionManager.state.collect { session ->
                val authenticated = session is com.sylvie.shop.client.session.SessionState.Authenticated
                val wasAuthenticated = _state.value.authenticated
                _state.update { it.copy(authenticated = authenticated) }
                if (authenticated && !wasAuthenticated) loadTickets()
                if (!authenticated) _state.update { it.copy(tickets = emptyList(), ticketsTotal = 0, showTicketSheet = false) }
            }
        }
    }

    fun load() {
        loadConfig()
        _state.update { it.copy(authenticated = sessionManager.isAuthenticated()) }
        if (sessionManager.isAuthenticated()) loadTickets()
    }

    private fun loadConfig() {
        _state.update { it.copy(configLoading = true, configError = null) }
        viewModelScope.launch {
            repository.cscConfig()
                .onSuccess { config -> _state.update { it.copy(configLoading = false, config = config, configError = null) } }
                .onFailure { error -> _state.update { it.copy(configLoading = false, configError = error.userMessage()) } }
        }
    }

    private fun loadTickets() {
        _state.update { it.copy(ticketsLoading = true, ticketsError = null) }
        viewModelScope.launch {
            repository.pageTickets(page = 1, size = PAGE_SIZE)
                .onSuccess { page ->
                    _state.update {
                        it.copy(ticketsLoading = false, ticketsError = null, tickets = page.list, ticketsTotal = page.total, ticketsPage = page.page)
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(ticketsLoading = false, ticketsError = error.userMessage()) }
                }
        }
    }

    fun loadMoreTickets() {
        val current = _state.value
        if (current.ticketsLoading || current.ticketsLoadingMore || current.tickets.size.toLong() >= current.ticketsTotal) return
        val next = current.ticketsPage + 1
        _state.update { it.copy(ticketsLoadingMore = true) }
        viewModelScope.launch {
            repository.pageTickets(page = next, size = PAGE_SIZE)
                .onSuccess { page ->
                    _state.update {
                        it.copy(
                            ticketsLoadingMore = false,
                            tickets = (it.tickets + page.list).distinctBy { ticket -> ticket.ticketNo },
                            ticketsTotal = page.total,
                            ticketsPage = page.page,
                        )
                    }
                }
                .onFailure { _state.update { it.copy(ticketsLoadingMore = false) } }
        }
    }

    fun openNewTicket() {
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(ServiceEvent.RequireLogin)
            return
        }
        _state.update {
            it.copy(
                showTicketSheet = true,
                ticketType = if (initialOrderNo.isNullOrBlank()) 0 else 3,
                orderNo = initialOrderNo.orEmpty(),
                description = "",
                contact = "",
                images = emptyList(),
                fieldErrors = emptyMap(),
            )
        }
    }

    fun closeNewTicket() {
        if (_state.value.submitting || _state.value.uploading) return
        _state.update { it.copy(showTicketSheet = false) }
    }

    fun setType(type: Int) = _state.update { it.copy(ticketType = type.coerceIn(0, 3), fieldErrors = it.fieldErrors - "type") }
    fun setOrderNo(value: String) = _state.update { it.copy(orderNo = value.take(32), fieldErrors = it.fieldErrors - "orderNo") }
    fun setDescription(value: String) = _state.update { it.copy(description = value.take(DESCRIPTION_MAX), fieldErrors = it.fieldErrors - "description") }
    fun setContact(value: String) = _state.update { it.copy(contact = value.take(64), fieldErrors = it.fieldErrors - "contact") }

    fun addImage(picked: PickedFile?) {
        if (picked == null) return
        val current = _state.value
        if (current.uploading) return
        if (current.images.size >= IMAGE_MAX) {
            _events.tryEmit(ServiceEvent.ShowMessage("最多上传 $IMAGE_MAX 张图片"))
            return
        }
        _state.update { it.copy(uploading = true) }
        viewModelScope.launch {
            uploader.uploadImage(picked, "ticket")
                .onSuccess { url -> _state.update { it.copy(uploading = false, images = (it.images + url).take(IMAGE_MAX)) } }
                .onFailure { error ->
                    _state.update { it.copy(uploading = false) }
                    _events.tryEmit(ServiceEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun removeImage(index: Int) {
        _state.update { state ->
            if (index !in state.images.indices) state else state.copy(images = state.images.filterIndexed { i, _ -> i != index })
        }
    }

    fun submitTicket() {
        val current = _state.value
        if (current.submitting) return
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(ServiceEvent.RequireLogin)
            return
        }
        val errors = mutableMapOf<String, String>()
        val description = current.description.trim()
        if (description.length < DESCRIPTION_MIN) errors["description"] = "问题描述至少需要 $DESCRIPTION_MIN 个字"
        if (description.length > DESCRIPTION_MAX) errors["description"] = "问题描述不能超过 $DESCRIPTION_MAX 字"
        if (current.orderNo.trim().length > 32) errors["orderNo"] = "订单号不能超过 32 个字符"
        if (current.contact.trim().length > 64) errors["contact"] = "联系方式不能超过 64 个字符"
        if (errors.isNotEmpty()) {
            _state.update { it.copy(fieldErrors = errors) }
            _events.tryEmit(ServiceEvent.ShowMessage(errors.values.first()))
            return
        }
        val request = TicketCreateRequest(
            type = current.ticketType,
            orderNo = current.orderNo.trim().ifBlank { null },
            description = description,
            contact = current.contact.trim().ifBlank { null },
            images = current.images.ifEmpty { null },
        )
        _state.update { it.copy(submitting = true) }
        viewModelScope.launch {
            repository.createTicket(request)
                .onSuccess { ticket ->
                    _state.update { it.copy(submitting = false, showTicketSheet = false) }
                    _events.tryEmit(ServiceEvent.TicketCreated(ticket.ticketNo))
                    loadTickets()
                }
                .onFailure { error ->
                    _state.update { it.copy(submitting = false) }
                    _events.tryEmit(ServiceEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    companion object {
        const val DESCRIPTION_MIN = 5
        const val DESCRIPTION_MAX = 1000
        const val IMAGE_MAX = 5
        private const val PAGE_SIZE = 20
    }
}

// ==================== 工单详情 ====================

data class TicketDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val detail: PortalTicketDetailDto? = null,
    val replyContent: String = "",
    val replying: Boolean = false,
    val closing: Boolean = false,
)

sealed interface TicketDetailEvent {
    data class ShowMessage(val message: String) : TicketDetailEvent
}

class TicketDetailViewModel(
    private val ticketNo: String,
    private val repository: ContentRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(TicketDetailUiState())
    val state: StateFlow<TicketDetailUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<TicketDetailEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<TicketDetailEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, notFound = false) }
        viewModelScope.launch {
            repository.ticketDetail(ticketNo)
                .onSuccess { detail ->
                    _state.update { it.copy(loading = false, error = null, notFound = false, detail = detail) }
                }
                .onFailure { error ->
                    val notFound = error is AppError.Api && (error.httpStatus == 404 || error.code == 10004)
                    val forbidden = error is AppError.Api && (error.httpStatus == 403 || error.code == 20003)
                    _state.update {
                        it.copy(
                            loading = false,
                            notFound = notFound,
                            error = when {
                                notFound -> "工单不存在或无权查看"
                                forbidden -> "无权查看该工单"
                                else -> error.userMessage()
                            },
                        )
                    }
                }
        }
    }

    fun setReplyContent(text: String) = _state.update { it.copy(replyContent = text.take(500)) }

    fun sendReply() {
        val current = _state.value
        if (current.replying) return
        val content = current.replyContent.trim()
        if (content.isEmpty()) {
            _events.tryEmit(TicketDetailEvent.ShowMessage("请输入回复内容"))
            return
        }
        _state.update { it.copy(replying = true) }
        viewModelScope.launch {
            repository.replyTicket(ticketNo, content)
                .onSuccess { detail ->
                    _state.update { it.copy(replying = false, detail = detail, replyContent = "") }
                    _events.tryEmit(TicketDetailEvent.ShowMessage("回复已发送"))
                }
                .onFailure { error ->
                    _state.update { it.copy(replying = false) }
                    _events.tryEmit(TicketDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun closeTicket() {
        val current = _state.value
        if (current.closing) return
        _state.update { it.copy(closing = true) }
        viewModelScope.launch {
            repository.closeTicket(ticketNo)
                .onSuccess { detail ->
                    _state.update { it.copy(closing = false, detail = detail) }
                    _events.tryEmit(TicketDetailEvent.ShowMessage("工单已关闭"))
                }
                .onFailure { error ->
                    _state.update { it.copy(closing = false) }
                    _events.tryEmit(TicketDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }
}
