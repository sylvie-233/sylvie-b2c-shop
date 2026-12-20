package com.sylvie.shop.client.account.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.contract.model.MemberProfileDto
import com.sylvie.shop.client.contract.model.NotificationDto
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.core.validation.Validators
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.session.SessionState
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 消息中心 ====================

private val MESSAGE_TYPES: List<String?> = listOf(null, "0", "1", "2")

data class MessagesUiState(
    val tabIndex: Int = 0,
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val items: List<NotificationDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val unreadCount: Int = 0,
    val expandedId: Long? = null,
    val markingAll: Boolean = false,
)

sealed interface MessagesEvent {
    data class ShowMessage(val message: String) : MessagesEvent
}

class MessagesViewModel(
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(MessagesUiState())
    val state: StateFlow<MessagesUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<MessagesEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<MessagesEvent> = _events.asSharedFlow()

    fun load() {
        val current = _state.value
        _state.update { it.copy(loading = true, error = null, page = 1, expandedId = null) }
        viewModelScope.launch {
            repository.pageMessages(MESSAGE_TYPES[current.tabIndex], page = 1, size = PAGE_SIZE)
                .onSuccess { page ->
                    _state.update {
                        it.copy(loading = false, error = null, items = page.list, total = page.total, page = page.page)
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage(), items = emptyList(), total = 0) }
                }
        }
        viewModelScope.launch { repository.unreadCount().onSuccess { count -> _state.update { it.copy(unreadCount = count) } } }
    }

    fun selectTab(index: Int) {
        if (index == _state.value.tabIndex) return
        _state.update { it.copy(tabIndex = index.coerceIn(0, MESSAGE_TYPES.lastIndex), items = emptyList(), total = 0, page = 1) }
        load()
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.items.size.toLong() >= current.total) return
        val next = current.page + 1
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch {
            repository.pageMessages(MESSAGE_TYPES[current.tabIndex], next, PAGE_SIZE)
                .onSuccess { page ->
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            items = (it.items + page.list).distinctBy { item -> item.id },
                            total = page.total,
                            page = page.page,
                        )
                    }
                }
                .onFailure { _state.update { it.copy(loadingMore = false) } }
        }
    }

    fun toggleExpand(message: NotificationDto) {
        if (_state.value.expandedId == message.id) {
            _state.update { it.copy(expandedId = null) }
            return
        }
        _state.update { it.copy(expandedId = message.id) }
        if (message.isRead) return
        val targetId = message.id
        viewModelScope.launch {
            repository.markMessageRead(targetId)
                .onSuccess {
                    _state.update { current ->
                        current.copy(
                            items = current.items.map { item -> if (item.id == targetId) item.copy(isRead = true) else item },
                            unreadCount = (current.unreadCount - 1).coerceAtLeast(0),
                        )
                    }
                }
                .onFailure { error ->
                    _events.tryEmit(MessagesEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun markAllRead() {
        if (_state.value.markingAll) return
        _state.update { it.copy(markingAll = true) }
        viewModelScope.launch {
            repository.markAllMessagesRead(type = null)
                .onSuccess {
                    _state.update { current ->
                        current.copy(
                            markingAll = false,
                            items = current.items.map { it.copy(isRead = true) },
                            unreadCount = 0,
                        )
                    }
                    _events.tryEmit(MessagesEvent.ShowMessage("已全部标记为已读"))
                }
                .onFailure { error ->
                    _state.update { it.copy(markingAll = false) }
                    _events.tryEmit(MessagesEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private companion object {
        const val PAGE_SIZE = 20
    }
}

// ==================== 账户安全 ====================

data class SecurityUiState(
    val member: MemberProfileDto? = null,
    val oldPassword: String = "",
    val newPassword: String = "",
    val confirmPassword: String = "",
    val passwordErrors: Map<String, String> = emptyMap(),
    val changingPassword: Boolean = false,
    val oldMobile: String = "",
    val oldCode: String = "",
    val newMobile: String = "",
    val newCode: String = "",
    val mobileErrors: Map<String, String> = emptyMap(),
    val oldCountdown: Int = 0,
    val newCountdown: Int = 0,
    val sendingOld: Boolean = false,
    val sendingNew: Boolean = false,
    val oldDevHint: String? = null,
    val newDevHint: String? = null,
    val changingMobile: Boolean = false,
    val cancelling: Boolean = false,
)

sealed interface SecurityEvent {
    data class ShowMessage(val message: String) : SecurityEvent
    data object PasswordChanged : SecurityEvent
    data object MobileChanged : SecurityEvent
    data object AccountCancelled : SecurityEvent
}

class SecurityViewModel(
    private val repository: AccountRepository,
    private val sessionManager: SessionManager,
) : ViewModel() {
    private val _state = MutableStateFlow(SecurityUiState(member = sessionManager.currentMember()))
    val state: StateFlow<SecurityUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<SecurityEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<SecurityEvent> = _events.asSharedFlow()

    private var oldCountdownJob: Job? = null
    private var newCountdownJob: Job? = null
    private var lastMemberId: Long? = sessionManager.currentMember()?.id

    init {
        viewModelScope.launch {
            sessionManager.state.collect { session ->
                val memberId = (session as? SessionState.Authenticated)?.member?.id
                if (memberId != lastMemberId) {
                    // 退出/切换账号：清空密码、验证码等敏感输入与进行中的倒计时
                    lastMemberId = memberId
                    oldCountdownJob?.cancel()
                    newCountdownJob?.cancel()
                    val member = (session as? SessionState.Authenticated)?.member
                    _state.value = SecurityUiState(member = member)
                } else if (session is SessionState.Authenticated) {
                    _state.update { it.copy(member = session.member) }
                }
            }
        }
    }

    /** 进入账户安全页时清空敏感输入草稿（ViewModel 会跨页面存活，不能保留明文密码）。 */
    fun onEnter() {
        oldCountdownJob?.cancel()
        newCountdownJob?.cancel()
        _state.update {
            it.copy(
                oldPassword = "",
                newPassword = "",
                confirmPassword = "",
                passwordErrors = emptyMap(),
                oldCode = "",
                newMobile = "",
                newCode = "",
                mobileErrors = emptyMap(),
                oldDevHint = null,
                newDevHint = null,
                oldCountdown = 0,
                newCountdown = 0,
                sendingOld = false,
                sendingNew = false,
            )
        }
    }

    private fun SecurityUiState.withSensitiveCleared(): SecurityUiState = copy(
        oldPassword = "",
        newPassword = "",
        confirmPassword = "",
        passwordErrors = emptyMap(),
        oldCode = "",
        newMobile = "",
        newCode = "",
        mobileErrors = emptyMap(),
        oldDevHint = null,
        newDevHint = null,
        changingPassword = false,
        changingMobile = false,
        cancelling = false,
        sendingOld = false,
        sendingNew = false,
    )

    fun setOldPassword(value: String) = _state.update { it.copy(oldPassword = value.take(32), passwordErrors = it.passwordErrors - "oldPassword") }
    fun setNewPassword(value: String) = _state.update { it.copy(newPassword = value.take(32), passwordErrors = it.passwordErrors - "newPassword") }
    fun setConfirmPassword(value: String) = _state.update { it.copy(confirmPassword = value.take(32), passwordErrors = it.passwordErrors - "confirmPassword") }
    fun setOldCode(value: String) = _state.update { it.copy(oldCode = value.filter { ch -> ch.isDigit() }.take(6), mobileErrors = it.mobileErrors - "oldCode") }
    fun setNewMobile(value: String) = _state.update { it.copy(newMobile = value.filter { ch -> ch.isDigit() }.take(11), mobileErrors = it.mobileErrors - "newMobile") }
    fun setNewCode(value: String) = _state.update { it.copy(newCode = value.filter { ch -> ch.isDigit() }.take(6), mobileErrors = it.mobileErrors - "newCode") }

    fun sendOldCode() {
        val current = _state.value
        if (current.sendingOld || current.oldCountdown > 0) return
        val mobile = current.member?.mobile?.takeIf { it.isNotBlank() } ?: current.oldMobile
        val error = Validators.validateMobile(mobile)
        if (error != null) {
            _state.update { it.copy(mobileErrors = it.mobileErrors + ("oldCode" to error)) }
            return
        }
        _state.update { it.copy(sendingOld = true) }
        viewModelScope.launch {
            repository.sendSmsCode(mobile, "bind")
                .onSuccess { response ->
                    val devCode = response.devCode?.takeIf { it.isNotBlank() }
                    _state.update {
                        it.copy(
                            sendingOld = false,
                            oldCountdown = 60,
                            oldDevHint = devCode?.let { code -> "开发模式验证码：$code（已自动填入）" },
                            oldCode = devCode ?: it.oldCode,
                        )
                    }
                    startOldCountdown()
                    _events.tryEmit(SecurityEvent.ShowMessage("验证码已发送至原手机号"))
                }
                .onFailure { error ->
                    _state.update { it.copy(sendingOld = false) }
                    _events.tryEmit(SecurityEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun sendNewCode() {
        val current = _state.value
        if (current.sendingNew || current.newCountdown > 0) return
        val error = Validators.validateMobile(current.newMobile)
        if (error != null) {
            _state.update { it.copy(mobileErrors = it.mobileErrors + ("newMobile" to error)) }
            return
        }
        _state.update { it.copy(sendingNew = true) }
        viewModelScope.launch {
            repository.sendSmsCode(current.newMobile.trim(), "bind")
                .onSuccess { response ->
                    val devCode = response.devCode?.takeIf { it.isNotBlank() }
                    _state.update {
                        it.copy(
                            sendingNew = false,
                            newCountdown = 60,
                            newDevHint = devCode?.let { code -> "开发模式验证码：$code（已自动填入）" },
                            newCode = devCode ?: it.newCode,
                        )
                    }
                    startNewCountdown()
                    _events.tryEmit(SecurityEvent.ShowMessage("验证码已发送至新手机号"))
                }
                .onFailure { error ->
                    _state.update { it.copy(sendingNew = false) }
                    _events.tryEmit(SecurityEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private fun startOldCountdown() {
        oldCountdownJob?.cancel()
        oldCountdownJob = viewModelScope.launch {
            while (_state.value.oldCountdown > 0) {
                delay(1000)
                _state.update { it.copy(oldCountdown = (it.oldCountdown - 1).coerceAtLeast(0)) }
            }
        }
    }

    private fun startNewCountdown() {
        newCountdownJob?.cancel()
        newCountdownJob = viewModelScope.launch {
            while (_state.value.newCountdown > 0) {
                delay(1000)
                _state.update { it.copy(newCountdown = (it.newCountdown - 1).coerceAtLeast(0)) }
            }
        }
    }

    fun changePassword() {
        val current = _state.value
        if (current.changingPassword) return
        val errors = mutableMapOf<String, String>()
        if (current.newPassword.isEmpty()) {
            errors["newPassword"] = "请输入新密码"
        } else {
            Validators.validatePassword(current.newPassword)?.let { errors["newPassword"] = it }
        }
        if (current.confirmPassword != current.newPassword) errors["confirmPassword"] = "两次输入的新密码不一致"
        if (current.oldPassword.isNotBlank() && current.oldPassword == current.newPassword) {
            errors["newPassword"] = "新密码不能与原密码相同"
        }
        if (errors.isNotEmpty()) {
            _state.update { it.copy(passwordErrors = errors) }
            _events.tryEmit(SecurityEvent.ShowMessage(errors.values.first()))
            return
        }
        _state.update { it.copy(changingPassword = true, passwordErrors = emptyMap()) }
        viewModelScope.launch {
            repository.changePassword(
                oldPassword = current.oldPassword.takeIf { it.isNotBlank() },
                newPassword = current.newPassword,
            )
                .onSuccess {
                    oldCountdownJob?.cancel()
                    newCountdownJob?.cancel()
                    _state.update { it.withSensitiveCleared() }
                    sessionManager.clear()
                    _events.tryEmit(SecurityEvent.PasswordChanged)
                }
                .onFailure { error ->
                    val fieldMap = if (error is com.sylvie.shop.client.core.result.AppError.Api) {
                        error.details.associate { it.field to it.message }
                    } else emptyMap()
                    _state.update { it.copy(changingPassword = false, passwordErrors = fieldMap) }
                    _events.tryEmit(SecurityEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun changeMobile() {
        val current = _state.value
        if (current.changingMobile) return
        val errors = mutableMapOf<String, String>()
        Validators.validateSmsCode(current.oldCode)?.let { errors["oldCode"] = "请输入原手机号收到的 6 位验证码" }
        Validators.validateMobile(current.newMobile)?.let { errors["newMobile"] = it }
        Validators.validateSmsCode(current.newCode)?.let { errors["newCode"] = "请输入新手机号收到的 6 位验证码" }
        val currentMobile = current.member?.mobile.orEmpty()
        if (currentMobile.isNotBlank() && current.newMobile.trim() == currentMobile) {
            errors["newMobile"] = "新手机号不能与原手机号相同"
        }
        if (errors.isNotEmpty()) {
            _state.update { it.copy(mobileErrors = errors) }
            _events.tryEmit(SecurityEvent.ShowMessage(errors.values.first()))
            return
        }
        _state.update { it.copy(changingMobile = true, mobileErrors = emptyMap()) }
        viewModelScope.launch {
            repository.changeMobile(current.oldCode.trim(), current.newMobile.trim(), current.newCode.trim())
                .onSuccess { profile ->
                    _state.update {
                        it.copy(
                            changingMobile = false,
                            member = profile,
                            oldCode = "",
                            newCode = "",
                            newMobile = "",
                            oldDevHint = null,
                            newDevHint = null,
                            mobileErrors = emptyMap(),
                        )
                    }
                    _events.tryEmit(SecurityEvent.MobileChanged)
                }
                .onFailure { error ->
                    val fieldMap = if (error is com.sylvie.shop.client.core.result.AppError.Api) {
                        error.details.associate { it.field to it.message }
                    } else emptyMap()
                    _state.update { it.copy(changingMobile = false, mobileErrors = fieldMap) }
                    _events.tryEmit(SecurityEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun cancelAccount() {
        if (_state.value.cancelling) return
        _state.update { it.copy(cancelling = true) }
        viewModelScope.launch {
            repository.cancelAccount()
                .onSuccess {
                    oldCountdownJob?.cancel()
                    newCountdownJob?.cancel()
                    _state.value = SecurityUiState()
                    sessionManager.clear()
                    _events.tryEmit(SecurityEvent.AccountCancelled)
                }
                .onFailure { error ->
                    _state.update { it.copy(cancelling = false) }
                    _events.tryEmit(SecurityEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    override fun onCleared() {
        oldCountdownJob?.cancel()
        newCountdownJob?.cancel()
        super.onCleared()
    }
}
