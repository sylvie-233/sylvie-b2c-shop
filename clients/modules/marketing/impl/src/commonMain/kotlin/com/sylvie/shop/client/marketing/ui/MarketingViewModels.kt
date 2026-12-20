package com.sylvie.shop.client.marketing.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.contract.model.ActivityDto
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.marketing.data.MarketingRepository
import com.sylvie.shop.client.marketing.domain.CouponAvailableUi
import com.sylvie.shop.client.marketing.domain.MarketingMapper
import com.sylvie.shop.client.session.SessionManager
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 领券中心 ====================

data class CouponCenterUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val coupons: List<CouponAvailableUi> = emptyList(),
    val filterType: Int? = null,
    val claimingId: Long? = null,
)

sealed interface CouponCenterEvent {
    data class ShowMessage(val message: String) : CouponCenterEvent
    data object RequireLogin : CouponCenterEvent
}

class CouponCenterViewModel(
    private val repository: MarketingRepository,
    private val sessionManager: SessionManager,
) : ViewModel() {
    private val _state = MutableStateFlow(CouponCenterUiState())
    val state: StateFlow<CouponCenterUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<CouponCenterEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<CouponCenterEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = it.coupons.isEmpty(), error = null) }
        viewModelScope.launch {
            repository.availableCoupons()
                .onSuccess { list ->
                    _state.update { it.copy(loading = false, error = null, coupons = list.map(MarketingMapper::toCouponUi)) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage()) }
                }
        }
    }

    fun selectType(type: Int?) {
        _state.update { it.copy(filterType = type) }
    }

    fun claim(couponId: Long) {
        if (_state.value.claimingId != null) return
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(CouponCenterEvent.RequireLogin)
            return
        }
        _state.update { it.copy(claimingId = couponId) }
        viewModelScope.launch {
            repository.claimCoupon(couponId)
                .onSuccess { _events.tryEmit(CouponCenterEvent.ShowMessage("领取成功，可在「我的优惠券」中查看")) }
                .onFailure { error -> _events.tryEmit(CouponCenterEvent.ShowMessage(error.userMessage())) }
            _state.update { it.copy(claimingId = null) }
            // 无论成功失败都重新拉取列表，确保领取状态与库存一致
            repository.availableCoupons()
                .onSuccess { list -> _state.update { it.copy(coupons = list.map(MarketingMapper::toCouponUi)) } }
        }
    }
}

// ==================== 活动列表 ====================

data class ActivitiesUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val activities: List<ActivityDto> = emptyList(),
    val selectedType: Int? = null,
)

class ActivitiesViewModel(
    private val repository: MarketingRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(ActivitiesUiState())
    val state: StateFlow<ActivitiesUiState> = _state.asStateFlow()

    fun load() {
        val current = _state.value
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            repository.activities(type = current.selectedType, limit = 20)
                .onSuccess { list ->
                    _state.update { it.copy(loading = false, error = null, activities = list) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage(), activities = emptyList()) }
                }
        }
    }

    fun selectType(type: Int?) {
        if (type == _state.value.selectedType) return
        _state.update { it.copy(selectedType = type) }
        load()
    }
}

// ==================== 活动详情 ====================

data class ActivityDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val activity: ActivityDto? = null,
    val exposureTracked: Boolean = false,
)

class ActivityDetailViewModel(
    private val activityId: Long,
    private val repository: MarketingRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(ActivityDetailUiState())
    val state: StateFlow<ActivityDetailUiState> = _state.asStateFlow()

    fun load(refresh: Boolean = false) {
        if (!refresh) _state.update { it.copy(loading = it.activity == null, error = null, notFound = false) }
        viewModelScope.launch {
            repository.activityDetail(activityId)
                .onSuccess { activity ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            notFound = false,
                            activity = activity,
                        )
                    }
                    if (!_state.value.exposureTracked) {
                        _state.update { it.copy(exposureTracked = true) }
                        repository.trackActivity(activityId, "exposure")
                    }
                }
                .onFailure { error ->
                    val notFound = error is AppError.Api && (error.httpStatus == 404 || error.code == 70010)
                    _state.update {
                        it.copy(
                            loading = false,
                            notFound = notFound,
                            error = if (notFound) "活动不存在或已下线" else error.userMessage(),
                        )
                    }
                }
        }
    }

    fun trackClick() {
        viewModelScope.launch { repository.trackActivity(activityId, "click") }
    }
}
