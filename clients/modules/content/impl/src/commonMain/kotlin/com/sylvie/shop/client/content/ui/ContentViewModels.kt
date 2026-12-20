package com.sylvie.shop.client.content.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.contract.model.AnnouncementDto
import com.sylvie.shop.client.contract.model.ArticleCategoryDto
import com.sylvie.shop.client.contract.model.ArticleDetailDto
import com.sylvie.shop.client.contract.model.ArticleListDto
import com.sylvie.shop.client.contract.model.TopicResponse
import com.sylvie.shop.client.content.data.ContentRepository
import com.sylvie.shop.client.content.domain.ContentLabels
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 公告 ====================

data class AnnouncementsUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val items: List<AnnouncementDto> = emptyList(),
)

class AnnouncementsViewModel(
    private val repository: ContentRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AnnouncementsUiState())
    val state: StateFlow<AnnouncementsUiState> = _state.asStateFlow()

    fun load() {
        _state.update { it.copy(loading = it.items.isEmpty(), error = null) }
        viewModelScope.launch {
            repository.announcements(limit = 50)
                .onSuccess { list ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            items = list.sortedWith(compareByDescending<AnnouncementDto> { a -> a.isTop }.thenByDescending { a -> a.createdAt }),
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage()) }
                }
        }
    }
}

data class AnnouncementDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val item: AnnouncementDto? = null,
)

class AnnouncementDetailViewModel(
    private val announcementId: Long,
    private val repository: ContentRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AnnouncementDetailUiState())
    val state: StateFlow<AnnouncementDetailUiState> = _state.asStateFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, notFound = false) }
        viewModelScope.launch {
            repository.announcementDetail(announcementId)
                .onSuccess { item ->
                    _state.update { it.copy(loading = false, item = item, error = null, notFound = false) }
                }
                .onFailure { error ->
                    val notFound = ContentLabels.isNotFound(error, 10004)
                    _state.update {
                        it.copy(
                            loading = false,
                            notFound = notFound,
                            error = if (notFound) "公告不存在或已下线" else error.userMessage(),
                        )
                    }
                }
        }
    }
}

// ==================== 帮助中心 ====================

data class HelpUiState(
    val categories: List<ArticleCategoryDto> = emptyList(),
    val selectedCategoryId: Long? = null,
    val keyword: String = "",
    val articles: List<ArticleListDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val loadMoreError: String? = null,
    val error: String? = null,
)

class HelpViewModel(
    private val repository: ContentRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(HelpUiState())
    val state: StateFlow<HelpUiState> = _state.asStateFlow()

    private var searchJob: Job? = null
    private var requestJob: Job? = null
    private var loadMoreJob: Job? = null
    private var requestSeq = 0L

    /** 进入帮助中心页面时调用：首次加载分类，并按当前筛选刷新文章列表。 */
    fun onEnter() {
        if (_state.value.categories.isEmpty()) loadCategories()
        searchNow()
    }

    private fun loadCategories() {
        viewModelScope.launch {
            repository.helpCategories().onSuccess { categories ->
                _state.update { it.copy(categories = categories) }
            }
        }
    }

    fun selectCategory(categoryId: Long?) {
        if (categoryId == _state.value.selectedCategoryId) return
        _state.update { it.copy(selectedCategoryId = categoryId) }
        searchNow()
    }

    fun setKeyword(value: String) {
        val text = value.take(50)
        _state.update { it.copy(keyword = text) }
        searchJob?.cancel()
        if (text.isBlank()) {
            searchNow()
            return
        }
        searchJob = viewModelScope.launch {
            delay(350)
            searchNowInternal()
        }
    }

    fun searchNow() {
        searchJob?.cancel()
        searchNowInternal()
    }

    private fun searchNowInternal() {
        val current = _state.value
        loadMoreJob?.cancel()
        requestJob?.cancel()
        val seq = ++requestSeq
        _state.update { it.copy(loading = true, error = null, loadMoreError = null, page = 1, loadingMore = false) }
        requestJob = viewModelScope.launch {
            repository.helpArticles(
                categoryId = current.selectedCategoryId,
                keyword = current.keyword.trim().takeIf { it.isNotBlank() },
                page = 1,
                size = PAGE_SIZE,
            )
                .onSuccess { page ->
                    if (seq != requestSeq) return@onSuccess
                    _state.update {
                        it.copy(loading = false, error = null, articles = page.list, total = page.total, page = page.page)
                    }
                }
                .onFailure { error ->
                    if (seq != requestSeq) return@onFailure
                    _state.update { it.copy(loading = false, error = error.userMessage(), articles = emptyList(), total = 0) }
                }
        }
    }

    fun clearFilters() {
        searchJob?.cancel()
        _state.update { it.copy(selectedCategoryId = null, keyword = "") }
        searchNowInternal()
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.loadMoreError != null) return
        if (current.articles.size.toLong() >= current.total) return
        val next = current.page + 1
        val seq = requestSeq
        _state.update { it.copy(loadingMore = true, loadMoreError = null) }
        loadMoreJob = viewModelScope.launch {
            repository.helpArticles(
                categoryId = current.selectedCategoryId,
                keyword = current.keyword.trim().takeIf { it.isNotBlank() },
                page = next,
                size = PAGE_SIZE,
            )
                .onSuccess { page ->
                    if (seq != requestSeq) return@onSuccess
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            loadMoreError = null,
                            articles = (it.articles + page.list).distinctBy { article -> article.id },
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

    private companion object {
        const val PAGE_SIZE = 20
    }
}

data class ArticleDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val article: ArticleDetailDto? = null,
)

class ArticleDetailViewModel(
    private val articleId: Long,
    private val repository: ContentRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(ArticleDetailUiState())
    val state: StateFlow<ArticleDetailUiState> = _state.asStateFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, notFound = false) }
        viewModelScope.launch {
            repository.articleDetail(articleId)
                .onSuccess { article ->
                    _state.update { it.copy(loading = false, error = null, notFound = false, article = article) }
                }
                .onFailure { error ->
                    val notFound = error is AppError.Api && (error.httpStatus == 404 || error.code == 10004)
                    _state.update {
                        it.copy(
                            loading = false,
                            notFound = notFound,
                            error = if (notFound) "文章不存在或已下线" else error.userMessage(),
                        )
                    }
                }
        }
    }
}

// ==================== 专题 ====================

data class TopicUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val topic: TopicResponse? = null,
)

class TopicViewModel(
    private val code: String,
    private val repository: ContentRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(TopicUiState())
    val state: StateFlow<TopicUiState> = _state.asStateFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, notFound = false) }
        viewModelScope.launch {
            repository.topic(code)
                .onSuccess { topic ->
                    _state.update { it.copy(loading = false, error = null, notFound = false, topic = topic) }
                }
                .onFailure { error ->
                    val notFound = error is AppError.Api && (error.httpStatus == 404 || error.code == 10004)
                    _state.update {
                        it.copy(
                            loading = false,
                            notFound = notFound,
                            error = if (notFound) "专题不存在或已下线" else error.userMessage(),
                        )
                    }
                }
        }
    }
}
