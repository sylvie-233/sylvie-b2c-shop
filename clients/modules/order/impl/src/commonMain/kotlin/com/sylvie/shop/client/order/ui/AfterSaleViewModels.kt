package com.sylvie.shop.client.order.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.contract.model.AfterSaleDetailDto
import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.ApplyAfterSaleRequest
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.OrderItemDetailDto
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.network.FileUploader
import com.sylvie.shop.client.order.data.OrderRepository
import com.sylvie.shop.client.order.domain.AfterSaleType
import com.sylvie.shop.client.order.domain.OrderLabels
import com.sylvie.shop.client.order.domain.OrderRules
import com.sylvie.shop.client.runtime.PickedFile
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 售后列表 ====================

data class AfterSaleListUiState(
    val status: Int? = null,
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val items: List<AfterSaleListItemDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
)

class AfterSaleListViewModel(
    initialStatus: Int?,
    private val repository: OrderRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AfterSaleListUiState(status = initialStatus))
    val state: StateFlow<AfterSaleListUiState> = _state.asStateFlow()

    private var loadJob: Job? = null
    private var loadMoreJob: Job? = null
    private var requestSeq = 0L

    fun load() {
        val requestedStatus = _state.value.status
        val seq = ++requestSeq
        loadJob?.cancel()
        loadMoreJob?.cancel()
        _state.update { it.copy(loading = true, error = null, loadingMore = false, page = 1) }
        loadJob = viewModelScope.launch {
            repository.pageAfterSales(requestedStatus, page = 1, size = PAGE_SIZE)
                .onSuccess { page ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onSuccess
                    _state.update {
                        it.copy(loading = false, error = null, items = page.list, total = page.total, page = page.page)
                    }
                }
                .onFailure { error ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onFailure
                    AppLog.w(TAG, "加载售后列表失败: ${error.userMessage()}")
                    _state.update { it.copy(loading = false, error = error.userMessage(), items = emptyList(), total = 0) }
                }
        }
    }

    fun selectStatus(status: Int?) {
        if (status == _state.value.status) return
        _state.update { it.copy(status = status, items = emptyList(), total = 0, page = 1, error = null) }
        load()
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.items.size.toLong() >= current.total) return
        val requestedStatus = current.status
        val seq = requestSeq
        val nextPage = current.page + 1
        _state.update { it.copy(loadingMore = true) }
        loadMoreJob = viewModelScope.launch {
            repository.pageAfterSales(requestedStatus, nextPage, PAGE_SIZE)
                .onSuccess { page ->
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onSuccess
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            items = (it.items + page.list).distinctBy { item -> item.afterSaleNo },
                            total = page.total,
                            page = page.page,
                        )
                    }
                }
                .onFailure {
                    if (seq != requestSeq || _state.value.status != requestedStatus) return@onFailure
                    _state.update { it.copy(loadingMore = false) }
                }
        }
    }

    private companion object {
        const val TAG = "AfterSaleListVM"
        const val PAGE_SIZE = 10
    }
}

// ==================== 售后详情 ====================

data class AfterSaleDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val detail: AfterSaleDetailDto? = null,
    val busyAction: String? = null,
)

sealed interface AfterSaleDetailEvent {
    data class ShowMessage(val message: String) : AfterSaleDetailEvent
    data class ActionSuccess(val message: String) : AfterSaleDetailEvent
}

class AfterSaleDetailViewModel(
    private val afterSaleNo: String,
    private val repository: OrderRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AfterSaleDetailUiState())
    val state: StateFlow<AfterSaleDetailUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<AfterSaleDetailEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<AfterSaleDetailEvent> = _events.asSharedFlow()

    fun load(refresh: Boolean = false) {
        if (!refresh) _state.update { it.copy(loading = it.detail == null, error = null, notFound = false) }
        viewModelScope.launch {
            repository.getAfterSale(afterSaleNo)
                .onSuccess { detail ->
                    _state.update { it.copy(loading = false, error = null, notFound = false, detail = detail) }
                }
                .onFailure { error ->
                    val notFound = OrderRules.isAfterSaleNotFound(error)
                    if (refresh && _state.value.detail != null) {
                        _events.tryEmit(AfterSaleDetailEvent.ShowMessage(error.userMessage()))
                    } else {
                        _state.update {
                            it.copy(loading = false, notFound = notFound, error = if (notFound) "售后单不存在或无权查看" else error.userMessage())
                        }
                    }
                }
        }
    }

    fun cancel() {
        runAction("cancel", "售后申请已取消") { repository.cancelAfterSale(afterSaleNo) }
    }

    fun shipBack(companyName: String, trackingNo: String) {
        runAction("ship", "退货物流已提交") { repository.shipBackAfterSale(afterSaleNo, companyName, trackingNo) }
    }

    fun appeal(reason: String) {
        runAction("appeal", "申诉已提交，客服将重新审核") { repository.appealAfterSale(afterSaleNo, reason) }
    }

    private fun runAction(
        action: String,
        successMessage: String,
        block: suspend () -> com.sylvie.shop.client.core.result.AppResult<AfterSaleDetailDto>,
    ) {
        if (_state.value.busyAction != null) return
        _state.update { it.copy(busyAction = action) }
        viewModelScope.launch {
            block()
                .onSuccess { detail ->
                    _state.update { it.copy(busyAction = null, detail = detail) }
                    _events.tryEmit(AfterSaleDetailEvent.ActionSuccess(successMessage))
                }
                .onFailure { error ->
                    _state.update { it.copy(busyAction = null) }
                    _events.tryEmit(AfterSaleDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }
}

// ==================== 售后申请 ====================

data class AfterSaleApplyUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val order: OrderDetailDto? = null,
    val eligibleItems: List<OrderItemDetailDto> = emptyList(),
    val selectedItemId: Long? = null,
    val typeOptions: List<Int> = emptyList(),
    val selectedType: Int? = null,
    val reasons: List<Pair<String, String>> = emptyList(),
    val selectedReasonCode: String? = null,
    val quantity: Int = 1,
    val description: String = "",
    val images: List<String> = emptyList(),
    val uploading: Boolean = false,
    val amountInput: String = "",
    val amountTouched: Boolean = false,
    val submitting: Boolean = false,
)

sealed interface AfterSaleApplyEvent {
    data class ShowMessage(val message: String) : AfterSaleApplyEvent
    data class Submitted(val afterSaleNo: String) : AfterSaleApplyEvent
}

class AfterSaleApplyViewModel(
    private val orderNo: String,
    private val initialItemId: Long?,
    private val repository: OrderRepository,
    private val uploader: FileUploader,
) : ViewModel() {
    private val _state = MutableStateFlow(AfterSaleApplyUiState())
    val state: StateFlow<AfterSaleApplyUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<AfterSaleApplyEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<AfterSaleApplyEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            val orderResult = repository.getOrder(orderNo)
            val order = orderResult.getOrNull()
            if (order == null) {
                _state.update { it.copy(loading = false, error = orderResult.errorOrNull()?.userMessage() ?: "订单加载失败") }
                return@launch
            }
            // 结合该订单已有售后记录过滤可选商品：存在进行中售后或已达申请次数上限的商品不可再次申请
            val related = repository.relatedAfterSales(orderNo)
            val eligible = order.items.filter { OrderRules.canApplyAfterSaleForItem(order, it, related) }
            val selected = eligible.firstOrNull { it.id == initialItemId } ?: eligible.singleOrNull()
            val types = OrderRules.afterSaleTypesForOrder(order)
            val reasons = repository.loadAfterSaleReasons(OrderLabels.AFTER_SALE_REASONS)
            val selectedType = types.firstOrNull()
            // 每次进入重新加载时重置草稿字段，避免复用缓存的 ViewModel 时残留上一次申请的内容与图片
            val state = _state.value.copy(
                loading = false,
                error = null,
                order = order,
                eligibleItems = eligible,
                selectedItemId = selected?.id,
                typeOptions = types,
                selectedType = selectedType,
                reasons = reasons,
                selectedReasonCode = null,
                quantity = 1,
                description = "",
                images = emptyList(),
                uploading = false,
                amountInput = suggestedAmount(order, selected, selectedType, 1),
                amountTouched = false,
                submitting = false,
            )
            _state.value = state
        }
    }

    fun selectItem(itemId: Long) {
        _state.update { state ->
            val order = state.order ?: return@update state
            val item = state.eligibleItems.firstOrNull { it.id == itemId } ?: return@update state
            val quantity = 1
            state.copy(
                selectedItemId = itemId,
                quantity = quantity,
                amountInput = suggestedAmount(order, item, state.selectedType, quantity),
                amountTouched = false,
            )
        }
    }

    fun selectType(type: Int) {
        _state.update { state ->
            val order = state.order ?: return@update state
            val item = selectedItem(state)
            state.copy(
                selectedType = type,
                amountInput = suggestedAmount(order, item, type, state.quantity),
                amountTouched = false,
            )
        }
    }

    fun setQuantity(quantity: Int) {
        _state.update { state ->
            val order = state.order ?: return@update state
            val item = selectedItem(state) ?: return@update state
            val max = maxQuantity(item)
            val clamped = quantity.coerceIn(1, max)
            val amount = if (state.amountTouched) state.amountInput else suggestedAmount(order, item, state.selectedType, clamped)
            state.copy(quantity = clamped, amountInput = amount)
        }
    }

    fun setReason(code: String) {
        _state.update { it.copy(selectedReasonCode = code) }
    }

    fun setDescription(text: String) {
        _state.update { it.copy(description = text.take(DESCRIPTION_MAX)) }
    }

    fun setAmount(text: String) {
        val filtered = text.filter { it.isDigit() || it == '.' }.take(12)
        // 仅保留第一个小数点
        val normalized = buildString {
            var dotSeen = false
            filtered.forEach { ch ->
                if (ch == '.') {
                    if (!dotSeen) { append(ch); dotSeen = true }
                } else append(ch)
            }
        }
        _state.update { it.copy(amountInput = normalized, amountTouched = true) }
    }

    fun addImage(picked: PickedFile?) {
        if (picked == null) return
        val current = _state.value
        if (current.uploading) return
        if (current.images.size >= IMAGE_MAX) {
            _events.tryEmit(AfterSaleApplyEvent.ShowMessage("最多上传 $IMAGE_MAX 张凭证图片"))
            return
        }
        _state.update { it.copy(uploading = true) }
        viewModelScope.launch {
            uploader.uploadImage(picked, "aftersale")
                .onSuccess { url ->
                    _state.update { it.copy(uploading = false, images = (it.images + url).take(IMAGE_MAX)) }
                }
                .onFailure { error ->
                    _state.update { it.copy(uploading = false) }
                    _events.tryEmit(AfterSaleApplyEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun removeImage(index: Int) {
        _state.update { state ->
            if (index !in state.images.indices) state else state.copy(images = state.images.filterIndexed { i, _ -> i != index })
        }
    }

    fun submit() {
        val state = _state.value
        if (state.submitting) return
        val order = state.order ?: return
        val item = selectedItem(state)
        val validation = validate(state, item)
        if (validation != null) {
            _events.tryEmit(AfterSaleApplyEvent.ShowMessage(validation))
            return
        }
        val type = state.selectedType ?: return
        val reasonCode = state.selectedReasonCode ?: return
        val reasonText = state.reasons.firstOrNull { it.first == reasonCode }?.second ?: reasonCode
        val amountText = if (type == AfterSaleType.EXCHANGE) "0.00" else {
            val cents = Money.parseCentsOrNull(state.amountInput) ?: 0L
            Money.plain(cents)
        }
        val request = ApplyAfterSaleRequest(
            orderNo = orderNo,
            orderItemId = item!!.id,
            type = type,
            reasonCode = reasonCode,
            reasonText = reasonText,
            description = state.description.trim(),
            images = state.images.ifEmpty { null },
            quantity = state.quantity,
            applyAmount = amountText,
        )
        _state.update { it.copy(submitting = true) }
        viewModelScope.launch {
            repository.applyAfterSale(request)
                .onSuccess { detail ->
                    _state.update {
                        it.copy(
                            submitting = false,
                            selectedReasonCode = null,
                            description = "",
                            images = emptyList(),
                            uploading = false,
                        )
                    }
                    _events.tryEmit(AfterSaleApplyEvent.Submitted(detail.afterSaleNo))
                }
                .onFailure { error ->
                    _state.update { it.copy(submitting = false) }
                    _events.tryEmit(AfterSaleApplyEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private fun validate(state: AfterSaleApplyUiState, item: OrderItemDetailDto?): String? {
        if (item == null) return "请选择要申请售后的商品"
        val type = state.selectedType ?: return "请选择售后类型"
        if (state.selectedReasonCode.isNullOrBlank()) return "请选择售后原因"
        val maxQty = maxQuantity(item)
        if (state.quantity !in 1..maxQty) return "申请数量需在 1-$maxQty 之间"
        if (state.description.length > DESCRIPTION_MAX) return "问题描述不能超过 $DESCRIPTION_MAX 字"
        if (state.images.size > IMAGE_MAX) return "最多上传 $IMAGE_MAX 张凭证图片"
        if (type != AfterSaleType.EXCHANGE) {
            val raw = state.amountInput.trim()
            if (!Regex("""^\d+(\.\d{1,2})?$""").matches(raw)) return "请输入正确的退款金额（最多两位小数）"
            val cents = Money.parseCentsOrNull(raw) ?: return "请输入正确的退款金额"
            val maxCents = maxRefundCents(item)
            if (cents <= 0L) return "退款金额必须大于 0"
            if (cents > maxCents) return "退款金额不能超过 ${Money.formatCents(maxCents, symbol = true)}"
        }
        if (OrderRules.canApplyAfterSaleForOrder(state.order!!).not()) return "当前订单已超过售后申请期限"
        return null
    }

    private fun selectedItem(state: AfterSaleApplyUiState): OrderItemDetailDto? =
        state.eligibleItems.firstOrNull { it.id == state.selectedItemId }

    private fun maxQuantity(item: OrderItemDetailDto): Int = (item.quantity - item.refundedQty).coerceAtLeast(1)

    private fun maxRefundCents(item: OrderItemDetailDto): Long =
        (Money.parseCents(item.payAmount) - Money.parseCents(item.refundedAmount)).coerceAtLeast(0L)

    private fun suggestedAmount(
        order: OrderDetailDto,
        item: OrderItemDetailDto?,
        type: Int?,
        quantity: Int,
    ): String {
        if (item == null) return ""
        if (type == AfterSaleType.EXCHANGE) return "0.00"
        return OrderRules.suggestedRefundAmount(order, item, quantity)
    }

    companion object {
        const val DESCRIPTION_MAX = 500
        const val IMAGE_MAX = 5
    }
}

// ==================== 评价晒单 ====================

data class ReviewCreateUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val order: OrderDetailDto? = null,
    val eligibleItems: List<OrderItemDetailDto> = emptyList(),
    val selectedItemId: Long? = null,
    val rating: Int = 5,
    val content: String = "",
    val images: List<String> = emptyList(),
    val uploading: Boolean = false,
    val anonymous: Boolean = false,
    val submitting: Boolean = false,
)

sealed interface ReviewCreateEvent {
    data class ShowMessage(val message: String) : ReviewCreateEvent
    data class Submitted(val message: String) : ReviewCreateEvent
}

class ReviewCreateViewModel(
    private val orderNo: String,
    private val initialItemId: Long?,
    private val repository: OrderRepository,
    private val uploader: FileUploader,
) : ViewModel() {
    private val _state = MutableStateFlow(ReviewCreateUiState())
    val state: StateFlow<ReviewCreateUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<ReviewCreateEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<ReviewCreateEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            repository.getOrder(orderNo)
                .onSuccess { order ->
                    val eligible = order.items.filter { OrderRules.canReviewItem(order, it) }
                    val selected = eligible.firstOrNull { it.id == initialItemId } ?: eligible.singleOrNull()
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            order = order,
                            eligibleItems = eligible,
                            selectedItemId = selected?.id,
                            rating = 5,
                            content = "",
                            images = emptyList(),
                            anonymous = false,
                            uploading = false,
                            submitting = false,
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage()) }
                }
        }
    }

    fun selectItem(itemId: Long) {
        _state.update { it.copy(selectedItemId = itemId) }
    }

    fun setRating(rating: Int) {
        _state.update { it.copy(rating = rating.coerceIn(1, 5)) }
    }

    fun setContent(text: String) {
        _state.update { it.copy(content = text.take(CONTENT_MAX)) }
    }

    fun toggleAnonymous() {
        _state.update { it.copy(anonymous = !it.anonymous) }
    }

    fun addImage(picked: PickedFile?) {
        if (picked == null) return
        val current = _state.value
        if (current.uploading) return
        if (current.images.size >= IMAGE_MAX) {
            _events.tryEmit(ReviewCreateEvent.ShowMessage("最多上传 $IMAGE_MAX 张图片"))
            return
        }
        _state.update { it.copy(uploading = true) }
        viewModelScope.launch {
            uploader.uploadImage(picked, "review")
                .onSuccess { url ->
                    _state.update { it.copy(uploading = false, images = (it.images + url).take(IMAGE_MAX)) }
                }
                .onFailure { error ->
                    _state.update { it.copy(uploading = false) }
                    _events.tryEmit(ReviewCreateEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun removeImage(index: Int) {
        _state.update { state ->
            if (index !in state.images.indices) state else state.copy(images = state.images.filterIndexed { i, _ -> i != index })
        }
    }

    fun submit() {
        val state = _state.value
        if (state.submitting) return
        val itemId = state.selectedItemId
        if (itemId == null) {
            _events.tryEmit(ReviewCreateEvent.ShowMessage("请选择要评价的商品"))
            return
        }
        if (state.rating !in 1..5) {
            _events.tryEmit(ReviewCreateEvent.ShowMessage("请选择评分"))
            return
        }
        if (state.content.length > CONTENT_MAX) {
            _events.tryEmit(ReviewCreateEvent.ShowMessage("评价内容不能超过 $CONTENT_MAX 字"))
            return
        }
        val request = com.sylvie.shop.client.contract.model.CreateReviewRequest(
            orderItemId = itemId,
            rating = state.rating,
            content = state.content.trim().ifBlank { null },
            images = state.images.ifEmpty { null },
            isAnonymous = state.anonymous,
        )
        _state.update { it.copy(submitting = true) }
        viewModelScope.launch {
            repository.submitReview(request)
                .onSuccess { response ->
                    _state.update {
                        it.copy(
                            submitting = false,
                            rating = 5,
                            content = "",
                            images = emptyList(),
                            anonymous = false,
                            uploading = false,
                        )
                    }
                    _events.tryEmit(ReviewCreateEvent.Submitted(response.message.ifBlank { "评价提交成功" }))
                }
                .onFailure { error ->
                    _state.update { it.copy(submitting = false) }
                    _events.tryEmit(ReviewCreateEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    companion object {
        const val CONTENT_MAX = 500
        const val IMAGE_MAX = 9
    }
}
