package com.sylvie.shop.client.account.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.core.validation.Validators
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

enum class AuthMode { LOGIN, REGISTER }

enum class LoginMethod { SMS, PASSWORD }

data class AuthUiState(
    val mode: AuthMode = AuthMode.LOGIN,
    val method: LoginMethod = LoginMethod.SMS,
    val mobile: String = "",
    val code: String = "",
    val password: String = "",
    val nickname: String = "",
    val smsCountdown: Int = 0,
    val sendingCode: Boolean = false,
    val devCodeHint: String? = null,
    val submitting: Boolean = false,
    val error: String? = null,
    val fieldErrors: Map<String, String> = emptyMap(),
)

sealed interface AuthEvent {
    data class LoginSuccess(val mergedCartCount: Int, val skippedCartCount: Int = 0) : AuthEvent
    data class ShowMessage(val message: String) : AuthEvent
}

class AuthViewModel(
    private val repository: AccountRepository,
    private val cartFacade: CartFacade,
) : ViewModel() {
    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<AuthEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<AuthEvent> = _events.asSharedFlow()

    private var countdownJob: Job? = null

    /** 进入登录页时重置敏感输入与校验状态（ViewModel 跨页面存活，避免残留上一账号或上次输入的凭据）。 */
    fun onEnter() {
        countdownJob?.cancel()
        _state.update {
            it.copy(
                password = "",
                code = "",
                nickname = "",
                devCodeHint = null,
                smsCountdown = 0,
                sendingCode = false,
                submitting = false,
                error = null,
                fieldErrors = emptyMap(),
            )
        }
    }

    fun setMode(mode: AuthMode) {
        if (_state.value.mode == mode) return
        _state.update {
            it.copy(
                mode = mode,
                code = "",
                password = "",
                nickname = "",
                devCodeHint = null,
                error = null,
                fieldErrors = emptyMap(),
            )
        }
    }

    fun setMethod(method: LoginMethod) {
        if (_state.value.method == method) return
        _state.update { it.copy(method = method, code = "", password = "", error = null, fieldErrors = emptyMap()) }
    }

    fun setMobile(value: String) {
        _state.update { it.copy(mobile = value.filter { ch -> ch.isDigit() }.take(11), error = null, fieldErrors = it.fieldErrors - "mobile") }
    }

    fun setCode(value: String) {
        _state.update { it.copy(code = value.filter { ch -> ch.isDigit() }.take(6), error = null, fieldErrors = it.fieldErrors - "code") }
    }

    fun setPassword(value: String) {
        _state.update { it.copy(password = value.take(32), error = null, fieldErrors = it.fieldErrors - "password") }
    }

    fun setNickname(value: String) {
        _state.update { it.copy(nickname = value.take(20), error = null, fieldErrors = it.fieldErrors - "nickname") }
    }

    /** 一键填入演示账号（密码登录：13800138000 / 123456），方便本地联调验收。 */
    fun fillDemoAccount() {
        _state.update {
            it.copy(
                mode = AuthMode.LOGIN,
                method = LoginMethod.PASSWORD,
                mobile = "13800138000",
                password = "123456",
                code = "",
                nickname = "",
                error = null,
                fieldErrors = emptyMap(),
            )
        }
    }

    fun sendCode() {
        val current = _state.value
        if (current.sendingCode || current.smsCountdown > 0) return
        val mobileError = Validators.validateMobile(current.mobile)
        if (mobileError != null) {
            _state.update { it.copy(fieldErrors = it.fieldErrors + ("mobile" to mobileError), error = mobileError) }
            return
        }
        val scene = if (current.mode == AuthMode.LOGIN) "login" else "register"
        _state.update { it.copy(sendingCode = true, error = null) }
        viewModelScope.launch {
            repository.sendSmsCode(current.mobile.trim(), scene)
                .onSuccess { response ->
                    val devCode = response.devCode?.takeIf { it.isNotBlank() }
                    _state.update {
                        it.copy(
                            sendingCode = false,
                            smsCountdown = 60,
                            devCodeHint = devCode?.let { code -> "开发模式验证码：$code（已自动填入）" },
                            code = devCode ?: it.code,
                        )
                    }
                    startCountdown()
                    _events.tryEmit(AuthEvent.ShowMessage("验证码已发送"))
                }
                .onFailure { error ->
                    _state.update { it.copy(sendingCode = false, error = error.userMessage()) }
                    _events.tryEmit(AuthEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private fun startCountdown() {
        countdownJob?.cancel()
        countdownJob = viewModelScope.launch {
            while (_state.value.smsCountdown > 0) {
                delay(1000)
                _state.update { it.copy(smsCountdown = (it.smsCountdown - 1).coerceAtLeast(0)) }
            }
        }
    }

    fun submit() {
        val current = _state.value
        if (current.submitting) return
        val errors = mutableMapOf<String, String>()
        Validators.validateMobile(current.mobile)?.let { errors["mobile"] = it }
        when (current.mode) {
            AuthMode.LOGIN -> {
                if (current.method == LoginMethod.SMS) {
                    Validators.validateSmsCode(current.code)?.let { errors["code"] = it }
                } else {
                    Validators.validatePassword(current.password)?.let { errors["password"] = it }
                }
            }
            AuthMode.REGISTER -> {
                Validators.validateSmsCode(current.code)?.let { errors["code"] = it }
                if (current.password.isNotBlank()) {
                    Validators.validatePassword(current.password)?.let { errors["password"] = it }
                }
                if (current.nickname.isNotBlank()) {
                    Validators.validateNickname(current.nickname)?.let { errors["nickname"] = it }
                }
            }
        }
        if (errors.isNotEmpty()) {
            _state.update { it.copy(fieldErrors = errors, error = errors.values.first()) }
            return
        }
        _state.update { it.copy(submitting = true, error = null, fieldErrors = emptyMap()) }
        viewModelScope.launch {
            val result = when (current.mode) {
                AuthMode.LOGIN -> repository.login(
                    mobile = current.mobile.trim(),
                    password = if (current.method == LoginMethod.PASSWORD) current.password else null,
                    code = if (current.method == LoginMethod.SMS) current.code.trim() else null,
                )
                AuthMode.REGISTER -> repository.register(
                    mobile = current.mobile.trim(),
                    code = current.code.trim(),
                    password = current.password.takeIf { it.isNotBlank() },
                    nickname = current.nickname.takeIf { it.isNotBlank() },
                )
            }
            result
                .onSuccess {
                    val mergeOutcome = cartFacade.mergeGuestCart().getOrNull()
                    // 登录成功后彻底清空表单（手机号、密码、验证码等），避免退出后回到登录页仍保留上一账号凭据
                    countdownJob?.cancel()
                    _state.value = AuthUiState()
                    _events.tryEmit(
                        AuthEvent.LoginSuccess(
                            mergedCartCount = mergeOutcome?.mergedCount ?: 0,
                            skippedCartCount = mergeOutcome?.skippedCount ?: 0,
                        ),
                    )
                }
                .onFailure { error ->
                    val fieldMap = if (error is com.sylvie.shop.client.core.result.AppError.Api) {
                        error.details.associate { it.field to it.message }
                    } else {
                        emptyMap()
                    }
                    _state.update {
                        it.copy(
                            submitting = false,
                            error = error.userMessage(),
                            fieldErrors = fieldMap,
                        )
                    }
                }
        }
    }

    override fun onCleared() {
        countdownJob?.cancel()
        super.onCleared()
    }
}
