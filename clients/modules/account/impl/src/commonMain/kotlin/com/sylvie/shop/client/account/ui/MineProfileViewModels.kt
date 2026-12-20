package com.sylvie.shop.client.account.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.account.domain.MineSummary
import com.sylvie.shop.client.contract.model.AddressDto
import com.sylvie.shop.client.contract.model.AddressSaveRequest
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.core.validation.Validators
import com.sylvie.shop.client.network.FileUploader
import com.sylvie.shop.client.runtime.PickedFile
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.session.SessionState
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 我的 ====================

data class MineUiState(
    val session: SessionState = SessionState.Guest,
    val summary: MineSummary? = null,
    val loadingSummary: Boolean = false,
    val loggingOut: Boolean = false,
)

sealed interface MineEvent {
    data class ShowMessage(val message: String) : MineEvent
    data object LoggedOut : MineEvent
}

class MineViewModel(
    private val repository: AccountRepository,
    private val sessionManager: SessionManager,
) : ViewModel() {
    private val _state = MutableStateFlow(MineUiState(session = sessionManager.state.value))
    val state: StateFlow<MineUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<MineEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<MineEvent> = _events.asSharedFlow()

    private var summaryLoadedForSession = false

    init {
        viewModelScope.launch {
            sessionManager.state.collect { session ->
                val previous = _state.value.session
                _state.update { it.copy(session = session) }
                if (session is SessionState.Authenticated && (previous !is SessionState.Authenticated || !summaryLoadedForSession)) {
                    loadSummary()
                }
                if (session is SessionState.Guest) {
                    summaryLoadedForSession = false
                    _state.update { it.copy(summary = null) }
                }
            }
        }
    }

    fun load() {
        if (sessionManager.isAuthenticated()) loadSummary() else _state.update { it.copy(summary = null) }
    }

    fun refresh() = load()

    private fun loadSummary() {
        if (_state.value.loadingSummary) return
        _state.update { it.copy(loadingSummary = true) }
        viewModelScope.launch {
            repository.loadMineSummary()
                .onSuccess { summary ->
                    summaryLoadedForSession = true
                    _state.update { it.copy(loadingSummary = false, summary = summary) }
                }
                .onFailure { error ->
                    AppLog.w(TAG, "加载会员中心汇总失败: ${error.userMessage()}")
                    _state.update { it.copy(loadingSummary = false) }
                }
        }
    }

    fun logout() {
        if (_state.value.loggingOut) return
        _state.update { it.copy(loggingOut = true) }
        viewModelScope.launch {
            repository.logout()
            _state.update { it.copy(loggingOut = false) }
            _events.tryEmit(MineEvent.ShowMessage("已退出登录"))
            _events.tryEmit(MineEvent.LoggedOut)
        }
    }

    private companion object {
        const val TAG = "MineViewModel"
    }
}

// ==================== 个人资料 ====================

data class ProfileUiState(
    val nickname: String = "",
    val gender: Int = 0,
    val avatarUrl: String = "",
    val originalNickname: String = "",
    val originalGender: Int = 0,
    val originalAvatarUrl: String = "",
    val uploading: Boolean = false,
    val saving: Boolean = false,
    val fieldErrors: Map<String, String> = emptyMap(),
) {
    val dirty: Boolean
        get() = nickname.trim() != originalNickname || gender != originalGender || avatarUrl != originalAvatarUrl
}

sealed interface ProfileEvent {
    data class ShowMessage(val message: String) : ProfileEvent
    data object Saved : ProfileEvent
}

class ProfileViewModel(
    private val repository: AccountRepository,
    private val sessionManager: SessionManager,
    private val uploader: FileUploader,
) : ViewModel() {
    private val _state = MutableStateFlow(ProfileUiState())
    val state: StateFlow<ProfileUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<ProfileEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<ProfileEvent> = _events.asSharedFlow()

    private var lastMemberId: Long? = sessionManager.currentMember()?.id

    init {
        resetFromSession()
        // 切换账号 / 退出登录时同步重置资料草稿，避免把上一账号的昵称、头像、性别带入新会话
        viewModelScope.launch {
            sessionManager.state.collect { state ->
                val memberId = (state as? SessionState.Authenticated)?.member?.id
                if (memberId != lastMemberId) {
                    lastMemberId = memberId
                    resetFromSession()
                }
            }
        }
    }

    /** 每次进入个人资料页时以当前会话资料覆盖未保存草稿。 */
    fun onEnter() {
        if (_state.value.saving || _state.value.uploading) return
        lastMemberId = sessionManager.currentMember()?.id
        resetFromSession()
    }

    private fun resetFromSession() {
        val member = sessionManager.currentMember()
        val nickname = member?.nickname.orEmpty()
        val gender = member?.gender ?: 0
        val avatar = member?.avatarUrl.orEmpty()
        _state.value = ProfileUiState(
            nickname = nickname,
            gender = gender,
            avatarUrl = avatar,
            originalNickname = nickname,
            originalGender = gender,
            originalAvatarUrl = avatar,
        )
    }

    fun setNickname(value: String) {
        _state.update { it.copy(nickname = value.take(20), fieldErrors = it.fieldErrors - "nickname") }
    }

    fun setGender(gender: Int) {
        _state.update { it.copy(gender = gender.coerceIn(0, 2)) }
    }

    fun reset() {
        val current = _state.value
        _state.update {
            it.copy(
                nickname = it.originalNickname,
                gender = it.originalGender,
                avatarUrl = it.originalAvatarUrl,
                fieldErrors = emptyMap(),
            )
        }
        if (current.avatarUrl != current.originalAvatarUrl) {
            _state.update { it.copy(avatarUrl = it.originalAvatarUrl) }
        }
    }

    fun pickAvatar(picked: PickedFile?) {
        if (picked == null || _state.value.uploading) return
        _state.update { it.copy(uploading = true) }
        viewModelScope.launch {
            uploader.uploadImage(picked, "avatar")
                .onSuccess { url ->
                    _state.update { it.copy(uploading = false, avatarUrl = url) }
                    _events.tryEmit(ProfileEvent.ShowMessage("头像已上传，保存后生效"))
                }
                .onFailure { error ->
                    _state.update { it.copy(uploading = false) }
                    _events.tryEmit(ProfileEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun save() {
        val current = _state.value
        if (current.saving) return
        val errors = mutableMapOf<String, String>()
        Validators.validateNickname(current.nickname)?.let { errors["nickname"] = it }
        if (current.avatarUrl.length > 512) errors["avatarUrl"] = "头像地址过长"
        if (errors.isNotEmpty()) {
            _state.update { it.copy(fieldErrors = errors) }
            _events.tryEmit(ProfileEvent.ShowMessage(errors.values.first()))
            return
        }
        val memberIdAtRequest = sessionManager.currentMember()?.id
        _state.update { it.copy(saving = true) }
        viewModelScope.launch {
            repository.updateProfile(
                nickname = current.nickname.trim(),
                gender = current.gender,
                avatarUrl = current.avatarUrl.trim().ifBlank { null },
            )
                .onSuccess { profile ->
                    if (sessionManager.currentMember()?.id != memberIdAtRequest) {
                        _state.update { it.copy(saving = false) }
                        return@onSuccess
                    }
                    _state.update {
                        it.copy(
                            saving = false,
                            nickname = profile.nickname,
                            gender = profile.gender,
                            originalNickname = profile.nickname,
                            originalGender = profile.gender,
                            originalAvatarUrl = profile.avatarUrl,
                            avatarUrl = profile.avatarUrl,
                            fieldErrors = emptyMap(),
                        )
                    }
                    _events.tryEmit(ProfileEvent.Saved)
                }
                .onFailure { error ->
                    _state.update { it.copy(saving = false) }
                    _events.tryEmit(ProfileEvent.ShowMessage(error.userMessage()))
                }
        }
    }
}

// ==================== 地址列表 ====================

data class AddressListUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val addresses: List<AddressDto> = emptyList(),
    val busyId: Long? = null,
)

sealed interface AddressListEvent {
    data class ShowMessage(val message: String) : AddressListEvent
}

class AddressListViewModel(
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AddressListUiState())
    val state: StateFlow<AddressListUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<AddressListEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<AddressListEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = it.addresses.isEmpty(), error = null) }
        viewModelScope.launch {
            repository.listAddresses()
                .onSuccess { list ->
                    _state.update { it.copy(loading = false, error = null, addresses = sortAddresses(list)) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage()) }
                }
        }
    }

    fun delete(id: Long) {
        if (_state.value.busyId != null) return
        _state.update { it.copy(busyId = id) }
        viewModelScope.launch {
            repository.deleteAddress(id)
                .onSuccess {
                    _state.update { state -> state.copy(busyId = null, addresses = sortAddresses(state.addresses.filterNot { it.id == id })) }
                    _events.tryEmit(AddressListEvent.ShowMessage("地址已删除"))
                }
                .onFailure { error ->
                    _state.update { it.copy(busyId = null) }
                    _events.tryEmit(AddressListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun setDefault(id: Long) {
        if (_state.value.busyId != null) return
        _state.update { it.copy(busyId = id) }
        viewModelScope.launch {
            repository.setDefaultAddress(id)
                .onSuccess { updated ->
                    _state.update { state ->
                        val list = state.addresses.map { if (it.id == updated.id) updated else it.copy(isDefault = false) }
                        state.copy(busyId = null, addresses = sortAddresses(list))
                    }
                    _events.tryEmit(AddressListEvent.ShowMessage("已设为默认地址"))
                }
                .onFailure { error ->
                    _state.update { it.copy(busyId = null) }
                    _events.tryEmit(AddressListEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private fun sortAddresses(list: List<AddressDto>): List<AddressDto> =
        list.sortedWith(compareByDescending<AddressDto> { it.isDefault }.thenByDescending { it.id })
}

// ==================== 地址编辑 ====================

data class AddressEditUiState(
    val loading: Boolean = false,
    val error: String? = null,
    val saving: Boolean = false,
    val receiverName: String = "",
    val receiverPhone: String = "",
    val province: String = "",
    val city: String = "",
    val district: String = "",
    val detailAddress: String = "",
    val postalCode: String = "",
    val tag: String = "",
    val isDefault: Boolean = false,
    val fieldErrors: Map<String, String> = emptyMap(),
)

sealed interface AddressEditEvent {
    data class ShowMessage(val message: String) : AddressEditEvent
    data object Saved : AddressEditEvent
}

class AddressEditViewModel(
    private val addressId: Long?,
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AddressEditUiState(loading = addressId != null))
    val state: StateFlow<AddressEditUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<AddressEditEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<AddressEditEvent> = _events.asSharedFlow()

    /**
     * 进入地址编辑页时调用：
     * - 编辑已有地址：重置为加载态并重新拉取最新地址（同时用于失败重试）；
     * - 新增地址：重置为空白表单，避免复用被缓存的 ViewModel 时残留上次输入。
     */
    fun onEnter() {
        if (addressId != null) {
            _state.value = AddressEditUiState(loading = true)
            loadExisting()
        } else {
            _state.value = AddressEditUiState()
        }
    }

    private fun loadExisting() {
        viewModelScope.launch {
            repository.listAddresses()
                .onSuccess { list ->
                    val address = list.firstOrNull { it.id == addressId }
                    if (address == null) {
                        _state.update { it.copy(loading = false, error = "地址不存在或已被删除") }
                    } else {
                        _state.value = AddressEditUiState(
                            loading = false,
                            receiverName = address.receiverName,
                            receiverPhone = address.receiverPhone,
                            province = address.province,
                            city = address.city,
                            district = address.district,
                            detailAddress = address.detailAddress,
                            postalCode = address.postalCode,
                            tag = address.tag,
                            isDefault = address.isDefault,
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage()) }
                }
        }
    }

    fun setReceiverName(value: String) = updateField("receiverName", "receiverName") { it.copy(receiverName = value.take(32)) }
    fun setReceiverPhone(value: String) = updateField("receiverPhone", "receiverPhone") { it.copy(receiverPhone = value.filter { ch -> ch.isDigit() }.take(11)) }
    fun setProvince(value: String) = updateField("province", "province") { it.copy(province = value.take(32)) }
    fun setCity(value: String) = updateField("city", "city") { it.copy(city = value.take(32)) }
    fun setDistrict(value: String) = updateField("district", "district") { it.copy(district = value.take(32)) }
    fun setDetailAddress(value: String) = updateField("detailAddress", "detailAddress") { it.copy(detailAddress = value.take(100)) }
    fun setPostalCode(value: String) = updateField("postalCode", "postalCode") { it.copy(postalCode = value.filter { ch -> ch.isDigit() }.take(6)) }
    fun setTag(value: String) = updateField("tag", "tag") { it.copy(tag = value.take(16)) }
    fun setDefault(value: Boolean) = _state.update { it.copy(isDefault = value) }

    private fun updateField(errorKey: String, @Suppress("UNUSED_PARAMETER") fieldKey: String, transform: (AddressEditUiState) -> AddressEditUiState) {
        _state.update { state -> transform(state).copy(fieldErrors = state.fieldErrors - errorKey) }
    }

    fun save() {
        val current = _state.value
        if (current.saving) return
        val errors = mutableMapOf<String, String>()
        Validators.validateRealName(current.receiverName)?.let { errors["receiverName"] = it }
        Validators.validateMobile(current.receiverPhone)?.let { errors["receiverPhone"] = it }
        if (current.province.isBlank()) errors["province"] = "请输入省份"
        if (current.city.isBlank()) errors["city"] = "请输入城市"
        if (current.district.isBlank()) errors["district"] = "请输入区/县"
        Validators.validateAddressDetail(current.detailAddress)?.let { errors["detailAddress"] = it }
        Validators.validatePostalCode(current.postalCode)?.let { errors["postalCode"] = it }
        if (errors.isNotEmpty()) {
            _state.update { it.copy(fieldErrors = errors) }
            _events.tryEmit(AddressEditEvent.ShowMessage(errors.values.first()))
            return
        }
        val request = AddressSaveRequest(
            receiverName = current.receiverName.trim(),
            receiverPhone = current.receiverPhone.trim(),
            province = current.province.trim(),
            city = current.city.trim(),
            district = current.district.trim(),
            detailAddress = current.detailAddress.trim(),
            postalCode = current.postalCode.trim(),
            tag = current.tag.trim(),
            isDefault = current.isDefault,
        )
        _state.update { it.copy(saving = true) }
        viewModelScope.launch {
            val result = if (addressId == null) repository.createAddress(request) else repository.updateAddress(addressId, request)
            result
                .onSuccess {
                    // 保存成功后清空表单草稿，下次进入（新增或编辑）从干净状态开始
                    _state.value = AddressEditUiState()
                    _events.tryEmit(AddressEditEvent.Saved)
                }
                .onFailure { error ->
                    val fieldMap = if (error is AppError.Api) error.details.associate { it.field to it.message } else emptyMap()
                    _state.update { it.copy(saving = false, fieldErrors = fieldMap) }
                    _events.tryEmit(AddressEditEvent.ShowMessage(error.userMessage()))
                }
        }
    }
}
