package com.sylvie.shop.client.catalog.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.catalog.data.CatalogRepository
import com.sylvie.shop.client.contract.model.BrandDto
import com.sylvie.shop.client.contract.model.CategoryAttributeDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.storage.AppPreferences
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

// ==================== 搜索页 ====================

data class SearchUiState(
    val query: String = "",
    val history: List<String> = emptyList(),
    val hotWords: List<String> = emptyList(),
    val suggestions: List<String> = emptyList(),
    val loadingHot: Boolean = false,
)

sealed interface SearchEvent {
    data class ShowMessage(val message: String) : SearchEvent
    data class NavigateResults(val keyword: String) : SearchEvent
}

class SearchViewModel(
    private val initialKeyword: String?,
    private val repository: CatalogRepository,
    private val preferences: AppPreferences,
) : ViewModel() {
    private val _state = MutableStateFlow(
        SearchUiState(
            query = initialKeyword.orEmpty().take(50),
            history = preferences.searchHistory,
        ),
    )
    val state: StateFlow<SearchUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<SearchEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<SearchEvent> = _events.asSharedFlow()

    private var suggestJob: Job? = null

    init {
        loadHotWords()
    }

    private fun loadHotWords() {
        _state.update { it.copy(loadingHot = true) }
        viewModelScope.launch {
            repository.hotKeywords()
                .onSuccess { words -> _state.update { it.copy(loadingHot = false, hotWords = words.take(10)) } }
                .onFailure { _state.update { it.copy(loadingHot = false) } }
        }
    }

    fun setQuery(value: String) {
        val text = value.take(80)
        _state.update { it.copy(query = text) }
        suggestJob?.cancel()
        val keyword = text.trim()
        if (keyword.length < 2) {
            _state.update { it.copy(suggestions = emptyList()) }
            return
        }
        suggestJob = viewModelScope.launch {
            delay(280)
            repository.suggestKeywords(keyword)
                .onSuccess { list -> _state.update { state -> if (state.query.trim() == keyword) state.copy(suggestions = list.take(8)) else state } }
        }
    }

    fun submit() = submitKeyword(_state.value.query)

    fun submitKeyword(raw: String) {
        val keyword = raw.trim().take(50)
        if (keyword.isEmpty()) {
            _events.tryEmit(SearchEvent.ShowMessage("请输入搜索关键词"))
            return
        }
        preferences.addSearchHistory(keyword)
        _state.update { it.copy(query = keyword, history = preferences.searchHistory) }
        _events.tryEmit(SearchEvent.NavigateResults(keyword))
    }

    fun removeHistory(keyword: String) {
        preferences.removeSearchHistory(keyword)
        _state.update { it.copy(history = preferences.searchHistory) }
    }

    fun clearHistory() {
        preferences.clearSearchHistory()
        _state.update { it.copy(history = emptyList()) }
    }

    fun clearQuery() {
        suggestJob?.cancel()
        _state.update { it.copy(query = "", suggestions = emptyList()) }
    }
}

// ==================== 商品列表 / 搜索筛选 ====================

data class ProductFilter(
    val brandId: Long? = null,
    val attrs: Map<Long, Set<String>> = emptyMap(),
    val minPrice: String = "",
    val maxPrice: String = "",
) {
    val groupCount: Int
        get() = (if (brandId != null) 1 else 0) +
            (if (attrs.values.any { it.isNotEmpty() }) 1 else 0) +
            (if (minPrice.isNotBlank() || maxPrice.isNotBlank()) 1 else 0)
}

data class ProductListUiState(
    val keyword: String? = null,
    val categoryId: Long? = null,
    val initialBrandId: Long? = null,
    val title: String? = null,
    val sort: String = "default",
    val filter: ProductFilter = ProductFilter(),
    val products: List<ProductCardDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val loadMoreError: String? = null,
    val error: String? = null,
    val brands: List<BrandDto> = emptyList(),
    val attributes: List<CategoryAttributeDto> = emptyList(),
)

class ProductListViewModel(
    keyword: String?,
    categoryId: Long?,
    brandId: Long?,
    title: String?,
    initialSort: String?,
    private val repository: CatalogRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(
        ProductListUiState(
            keyword = keyword?.takeIf { it.isNotBlank() },
            categoryId = categoryId,
            initialBrandId = brandId,
            title = title,
            sort = normalizeSort(initialSort),
            filter = ProductFilter(brandId = brandId),
        ),
    )
    val state: StateFlow<ProductListUiState> = _state.asStateFlow()

    private var loadJob: Job? = null
    private var loadMoreJob: Job? = null

    /** 请求代次：排序/筛选切换后丢弃在途的旧响应，避免旧结果覆盖新列表。 */
    private var requestSeq = 0L

    init {
        loadFacets()
        load()
    }

    private fun loadFacets() {
        viewModelScope.launch {
            repository.loadBrands().onSuccess { brands -> _state.update { it.copy(brands = brands) } }
        }
        val categoryId = _state.value.categoryId ?: return
        viewModelScope.launch {
            repository.loadCategoryAttributesIncludingDescendants(categoryId).onSuccess { attrs ->
                // 契约约定属性接口返回已启用（status=0）且用于筛选的属性，这里只保留 isFilter 兜底
                _state.update { it.copy(attributes = attrs.filter { attr -> attr.isFilter }) }
            }
        }
    }

    fun load() {
        val current = _state.value
        loadMoreJob?.cancel()
        loadJob?.cancel()
        val seq = ++requestSeq
        _state.update { it.copy(loading = true, error = null, loadMoreError = null, page = 1, loadingMore = false) }
        loadJob = viewModelScope.launch {
            repository.searchProducts(
                keyword = current.keyword,
                categoryId = current.categoryId,
                brandId = current.filter.brandId,
                minPrice = current.filter.minPrice.trim().ifBlank { null },
                maxPrice = current.filter.maxPrice.trim().ifBlank { null },
                sort = current.sort,
                attrs = buildAttrsParam(current.filter, current.attributes),
                page = 1,
                size = PAGE_SIZE,
            )
                .onSuccess { page ->
                    if (seq != requestSeq) return@onSuccess
                    _state.update {
                        it.copy(loading = false, error = null, loadMoreError = null, products = page.list, total = page.total, page = page.page)
                    }
                }
                .onFailure { error ->
                    if (seq != requestSeq) return@onFailure
                    _state.update { it.copy(loading = false, error = error.userMessage(), products = emptyList(), total = 0) }
                }
        }
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.products.size.toLong() >= current.total) return
        val seq = requestSeq
        val next = current.page + 1
        _state.update { it.copy(loadingMore = true, loadMoreError = null) }
        loadMoreJob = viewModelScope.launch {
            repository.searchProducts(
                keyword = current.keyword,
                categoryId = current.categoryId,
                brandId = current.filter.brandId,
                minPrice = current.filter.minPrice.trim().ifBlank { null },
                maxPrice = current.filter.maxPrice.trim().ifBlank { null },
                sort = current.sort,
                attrs = buildAttrsParam(current.filter, current.attributes),
                page = next,
                size = PAGE_SIZE,
            )
                .onSuccess { page ->
                    if (seq != requestSeq) return@onSuccess
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            loadMoreError = null,
                            products = (it.products + page.list).distinctBy { product -> product.id },
                            total = page.total,
                            page = page.page,
                        )
                    }
                }
                .onFailure { error ->
                    if (seq != requestSeq) return@onFailure
                    _state.update { it.copy(loadingMore = false, loadMoreError = error.userMessage()) }
                }
        }
    }

    fun retryLoadMore() {
        _state.update { it.copy(loadMoreError = null) }
        loadMore()
    }

    fun selectSort(sort: String) {
        val current = _state.value
        val next = when (sort) {
            "priceToggle" -> if (current.sort == "priceAsc") "priceDesc" else "priceAsc"
            else -> normalizeSort(sort)
        }
        if (next == current.sort) return
        _state.update { it.copy(sort = next) }
        load()
    }

    fun applyFilter(filter: ProductFilter) {
        _state.update { it.copy(filter = filter) }
        load()
    }

    private fun normalizeSort(sort: String?): String = when (sort) {
        "sales", "priceAsc", "priceDesc", "newest" -> sort
        else -> "default"
    }

    private fun buildAttrsParam(filter: ProductFilter, attributes: List<CategoryAttributeDto>): String? {
        if (filter.attrs.isEmpty()) return null
        val parts = mutableListOf<String>()
        attributes.forEach { attr ->
            val selected = filter.attrs[attr.id].orEmpty()
            selected.forEach { value -> parts += "${attr.id}:$value" }
        }
        return parts.takeIf { it.isNotEmpty() }?.joinToString(",")
    }

    private companion object {
        const val PAGE_SIZE = 20
    }
}

data class ProductListArgs(
    val keyword: String? = null,
    val categoryId: Long? = null,
    val brandId: Long? = null,
    val title: String? = null,
    val sort: String? = null,
)

/** 搜索页参数对象：Koin 的 parametersOf 会丢弃 null，可空参数必须包一层对象传递。 */
data class SearchArgs(
    val initialKeyword: String? = null,
)
