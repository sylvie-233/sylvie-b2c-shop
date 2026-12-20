package com.sylvie.shop.client.account.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.account.domain.CouponCardUi
import com.sylvie.shop.client.contract.model.FootprintDto
import com.sylvie.shop.client.contract.model.PointLogDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.core.time.TimeUtils
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 积分 ====================

data class PointsUiState(
    val type: Int? = null,
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val balance: Int = 0,
    val logs: List<PointLogDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
)

class PointsViewModel(
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(PointsUiState())
    val state: StateFlow<PointsUiState> = _state.asStateFlow()

    fun load() {
        val current = _state.value
        _state.update { it.copy(loading = true, error = null, page = 1) }
        viewModelScope.launch {
            repository.loadPoints(current.type, page = 1, size = PAGE_SIZE)
                .onSuccess { data ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            balance = data.balance,
                            logs = data.page.list,
                            total = data.page.total,
                            page = data.page.page,
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage(), logs = emptyList(), total = 0) }
                }
        }
    }

    fun selectType(type: Int?) {
        if (type == _state.value.type) return
        _state.update { it.copy(type = type, logs = emptyList(), total = 0, page = 1) }
        load()
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.logs.size.toLong() >= current.total) return
        val next = current.page + 1
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch {
            repository.loadPoints(current.type, next, PAGE_SIZE)
                .onSuccess { data ->
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            balance = data.balance,
                            logs = (it.logs + data.page.list).distinctBy { log -> log.id },
                            total = data.page.total,
                            page = data.page.page,
                        )
                    }
                }
                .onFailure { _state.update { it.copy(loadingMore = false) } }
        }
    }

    private companion object {
        const val PAGE_SIZE = 20
    }
}

// ==================== 收藏 ====================

data class FavoriteItemUi(
    val favoriteId: Long,
    val product: ProductCardDto,
)

data class FavoritesUiState(
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val items: List<FavoriteItemUi> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val hasMore: Boolean = false,
    val managing: Boolean = false,
    val selectedProductIds: Set<Long> = emptySet(),
    val removing: Boolean = false,
)

sealed interface FavoritesEvent {
    data class ShowMessage(val message: String) : FavoritesEvent
}

class FavoritesViewModel(
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(FavoritesUiState())
    val state: StateFlow<FavoritesUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<FavoritesEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<FavoritesEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, page = 1) }
        viewModelScope.launch {
            loadPage(1, append = false)
        }
    }

    private suspend fun loadPage(page: Int, append: Boolean) {
        val pageResult = repository.pageFavorites(page = page, size = PAGE_SIZE)
        val favorites = when (pageResult) {
            is com.sylvie.shop.client.core.result.AppResult.Success -> pageResult.data
            is com.sylvie.shop.client.core.result.AppResult.Failure -> {
                if (append) _state.update { it.copy(loadingMore = false) } else _state.update {
                    it.copy(loading = false, error = pageResult.error.userMessage(), items = emptyList(), total = 0)
                }
                return
            }
        }
        val ids = favorites.list.map { it.productId }
        val cards = repository.loadProductCards(ids)
        val productMap = when (cards) {
            is com.sylvie.shop.client.core.result.AppResult.Success -> cards.data.associateBy { it.id }
            is com.sylvie.shop.client.core.result.AppResult.Failure -> {
                if (append) {
                    _state.update { it.copy(loadingMore = false) }
                    _events.tryEmit(FavoritesEvent.ShowMessage(cards.error.userMessage()))
                } else {
                    _state.update { it.copy(loading = false, error = cards.error.userMessage(), items = emptyList(), total = 0, hasMore = false) }
                }
                return
            }
        }
        val mapped = favorites.list.mapNotNull { favorite ->
            productMap[favorite.productId]?.let { FavoriteItemUi(favorite.id, it) }
        }
        // 是否还有下一页按服务端原始分页判断：下架商品不会出现在 batch 结果里，
        // 不能用过滤后的 items.size 与 total 比较，否则会永远认为还有更多而反复加载。
        val hasMore = favorites.list.isNotEmpty() && favorites.page.toLong() * PAGE_SIZE < favorites.total
        _state.update { current ->
            val merged = if (append) {
                (current.items + mapped).distinctBy { it.favoriteId }
            } else {
                mapped
            }
            current.copy(
                loading = false,
                loadingMore = false,
                error = null,
                items = merged,
                total = favorites.total,
                page = favorites.page,
                hasMore = hasMore,
            )
        }
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || !current.hasMore) return
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch { loadPage(current.page + 1, append = true) }
    }

    fun toggleManaging() {
        _state.update {
            if (it.managing) it.copy(managing = false, selectedProductIds = emptySet())
            else it.copy(managing = true, selectedProductIds = emptySet())
        }
    }

    fun toggleSelect(productId: Long) {
        _state.update { state ->
            val selected = if (productId in state.selectedProductIds) state.selectedProductIds - productId else state.selectedProductIds + productId
            state.copy(selectedProductIds = selected)
        }
    }

    fun toggleSelectAll() {
        _state.update { state ->
            val allIds = state.items.map { it.product.id }.toSet()
            val allSelected = allIds.isNotEmpty() && allIds.all { it in state.selectedProductIds }
            state.copy(selectedProductIds = if (allSelected) emptySet() else allIds)
        }
    }

    fun removeSelected() {
        val state = _state.value
        if (state.removing) return
        if (state.selectedProductIds.isEmpty()) {
            _events.tryEmit(FavoritesEvent.ShowMessage("请选择要取消收藏的商品"))
            return
        }
        val productIds = state.selectedProductIds.toList()
        _state.update { it.copy(removing = true) }
        viewModelScope.launch {
            var failed = 0
            productIds.forEach { productId ->
                repository.removeFavorite(productId).onFailure { failed++ }
            }
            _state.update { it.copy(removing = false, managing = false, selectedProductIds = emptySet()) }
            if (failed == 0) {
                _events.tryEmit(FavoritesEvent.ShowMessage("已取消收藏 ${productIds.size} 件商品"))
            } else {
                _events.tryEmit(FavoritesEvent.ShowMessage("${productIds.size - failed} 件已取消收藏，$failed 件失败"))
            }
            load()
        }
    }

    fun removeOne(productId: Long) {
        if (_state.value.removing) return
        _state.update { it.copy(removing = true) }
        viewModelScope.launch {
            repository.removeFavorite(productId)
                .onSuccess {
                    _state.update { current ->
                        current.copy(removing = false, items = current.items.filterNot { it.product.id == productId }, total = (current.total - 1).coerceAtLeast(0))
                    }
                    _events.tryEmit(FavoritesEvent.ShowMessage("已取消收藏"))
                }
                .onFailure { error ->
                    _state.update { it.copy(removing = false) }
                    _events.tryEmit(FavoritesEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private companion object {
        const val PAGE_SIZE = 20
    }
}

// ==================== 足迹 ====================

data class FootprintItemUi(
    val product: ProductCardDto,
    val viewedAt: String,
)

data class FootprintGroupUi(
    val label: String,
    val items: List<FootprintItemUi>,
)

fun List<FootprintItemUi>.toDayGroups(now: kotlinx.datetime.Instant = TimeUtils.now()): List<FootprintGroupUi> {
    val groups = LinkedHashMap<String, MutableList<FootprintItemUi>>()
    forEach { item ->
        val label = TimeUtils.dayGroupLabel(item.viewedAt, now)
        groups.getOrPut(label) { mutableListOf() }.add(item)
    }
    return groups.map { (label, items) -> FootprintGroupUi(label, items) }
}

data class FootprintsUiState(
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val entries: List<FootprintItemUi> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val hasMore: Boolean = false,
    val busy: Boolean = false,
)

sealed interface FootprintsEvent {
    data class ShowMessage(val message: String) : FootprintsEvent
}

class FootprintsViewModel(
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(FootprintsUiState())
    val state: StateFlow<FootprintsUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<FootprintsEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<FootprintsEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, page = 1) }
        viewModelScope.launch { loadPage(1, append = false) }
    }

    private suspend fun loadPage(page: Int, append: Boolean) {
        val pageResult = repository.pageFootprints(page = page, size = PAGE_SIZE)
        val footprints = when (pageResult) {
            is com.sylvie.shop.client.core.result.AppResult.Success -> pageResult.data
            is com.sylvie.shop.client.core.result.AppResult.Failure -> {
                if (append) _state.update { it.copy(loadingMore = false) } else _state.update {
                    it.copy(loading = false, error = pageResult.error.userMessage(), entries = emptyList(), total = 0)
                }
                return
            }
        }
        val cards = repository.loadProductCards(footprints.list.map { it.productId })
        val productMap = when (cards) {
            is com.sylvie.shop.client.core.result.AppResult.Success -> cards.data.associateBy { it.id }
            is com.sylvie.shop.client.core.result.AppResult.Failure -> {
                if (append) {
                    _state.update { it.copy(loadingMore = false) }
                    _events.tryEmit(FootprintsEvent.ShowMessage(cards.error.userMessage()))
                } else {
                    _state.update { it.copy(loading = false, error = cards.error.userMessage(), entries = emptyList(), total = 0, hasMore = false) }
                }
                return
            }
        }
        val mapped = footprints.list.mapNotNull { footprint: FootprintDto ->
            productMap[footprint.productId]?.let { FootprintItemUi(it, footprint.viewedAt) }
        }
        val hasMore = footprints.list.isNotEmpty() && footprints.page.toLong() * PAGE_SIZE < footprints.total
        _state.update { current ->
            val merged = if (append) current.entries + mapped else mapped
            current.copy(loading = false, loadingMore = false, error = null, entries = merged, total = footprints.total, page = footprints.page, hasMore = hasMore)
        }
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || !current.hasMore) return
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch { loadPage(current.page + 1, append = true) }
    }

    fun deleteOne(productId: Long) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            repository.removeFootprint(productId)
                .onSuccess {
                    _state.update { current ->
                        current.copy(
                            busy = false,
                            entries = current.entries.filterNot { item -> item.product.id == productId },
                            total = (current.total - 1).coerceAtLeast(0),
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(busy = false) }
                    _events.tryEmit(FootprintsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun clearAll() {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            repository.clearFootprints()
                .onSuccess {
                    _state.update { it.copy(busy = false, entries = emptyList(), total = 0) }
                    _events.tryEmit(FootprintsEvent.ShowMessage("浏览足迹已清空"))
                }
                .onFailure { error ->
                    _state.update { it.copy(busy = false) }
                    _events.tryEmit(FootprintsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    private companion object {
        const val PAGE_SIZE = 20
    }
}

// ==================== 我的优惠券 ====================

data class MyCouponsUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val coupons: List<CouponCardUi> = emptyList(),
    val tabIndex: Int = 0,
)

sealed interface MyCouponsEvent {
    data class ShowMessage(val message: String) : MyCouponsEvent
}

class MyCouponsViewModel(
    private val repository: AccountRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(MyCouponsUiState())
    val state: StateFlow<MyCouponsUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<MyCouponsEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<MyCouponsEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            repository.listMyCouponsUi()
                .onSuccess { coupons ->
                    _state.update { it.copy(loading = false, error = null, coupons = coupons) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage(), coupons = emptyList()) }
                }
        }
    }

    fun selectTab(index: Int) {
        _state.update { it.copy(tabIndex = index.coerceIn(0, 3)) }
    }
}
