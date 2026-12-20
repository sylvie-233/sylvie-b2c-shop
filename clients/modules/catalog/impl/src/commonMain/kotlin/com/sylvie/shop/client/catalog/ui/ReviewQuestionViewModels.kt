package com.sylvie.shop.client.catalog.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.catalog.data.CatalogRepository
import com.sylvie.shop.client.contract.model.QuestionDto
import com.sylvie.shop.client.contract.model.ReviewDto
import com.sylvie.shop.client.contract.model.ReviewSummaryDto
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.core.time.TimeUtils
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
import kotlin.time.Duration.Companion.days

// ==================== 商品评价列表 ====================

data class ReviewsUiState(
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val summary: ReviewSummaryDto? = null,
    val reviews: List<ReviewDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val rating: Int? = null,
    val hasImage: Boolean = false,
    val sort: String = "newest",
    val likingIds: Set<Long> = emptySet(),
    val appendTarget: ReviewDto? = null,
    val appendContent: String = "",
    val appendImages: List<String> = emptyList(),
    val appendUploading: Boolean = false,
    val appendSubmitting: Boolean = false,
)

sealed interface ReviewsEvent {
    data class ShowMessage(val message: String) : ReviewsEvent
    data object RequireLogin : ReviewsEvent
}

class ReviewsViewModel(
    private val productId: Long,
    private val repository: CatalogRepository,
    private val sessionManager: SessionManager,
    private val uploader: FileUploader,
) : ViewModel() {
    private val _state = MutableStateFlow(ReviewsUiState())
    val state: StateFlow<ReviewsUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<ReviewsEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<ReviewsEvent> = _events.asSharedFlow()

    fun load() {
        val current = _state.value
        _state.update { it.copy(loading = true, error = null, page = 1) }
        viewModelScope.launch {
            repository.getReviews(productId, current.rating, current.hasImage, current.sort, page = 1, size = PAGE_SIZE)
                .onSuccess { response ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            summary = response.summary,
                            reviews = response.page.list,
                            total = response.page.total,
                            page = response.page.page,
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage(), reviews = emptyList(), total = 0) }
                }
        }
    }

    fun selectFilter(rating: Int?, hasImage: Boolean) {
        val current = _state.value
        if (current.rating == rating && current.hasImage == hasImage) return
        _state.update { it.copy(rating = rating, hasImage = hasImage, reviews = emptyList(), total = 0) }
        load()
    }

    fun toggleSort() {
        val next = if (_state.value.sort == "newest") "imagesFirst" else "newest"
        _state.update { it.copy(sort = next, reviews = emptyList(), total = 0) }
        load()
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.reviews.size.toLong() >= current.total) return
        val next = current.page + 1
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch {
            repository.getReviews(productId, current.rating, current.hasImage, current.sort, next, PAGE_SIZE)
                .onSuccess { response ->
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            summary = response.summary,
                            reviews = (it.reviews + response.page.list).distinctBy { review -> review.id },
                            total = response.page.total,
                            page = response.page.page,
                        )
                    }
                }
                .onFailure { _state.update { it.copy(loadingMore = false) } }
        }
    }

    fun toggleLike(review: ReviewDto) {
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(ReviewsEvent.RequireLogin)
            return
        }
        if (review.id in _state.value.likingIds) return
        _state.update { it.copy(likingIds = it.likingIds + review.id) }
        viewModelScope.launch {
            repository.likeReview(review.id)
                .onSuccess { result ->
                    _state.update { state ->
                        state.copy(
                            likingIds = state.likingIds - review.id,
                            reviews = state.reviews.map {
                                if (it.id == review.id) it.copy(liked = result.liked, likeCount = result.likeCount) else it
                            },
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(likingIds = it.likingIds - review.id) }
                    _events.tryEmit(ReviewsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun openAppend(review: ReviewDto) {
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(ReviewsEvent.RequireLogin)
            return
        }
        if (review.mine != true) {
            _events.tryEmit(ReviewsEvent.ShowMessage("只能追评自己的评价"))
            return
        }
        if (review.appendContent.isNotBlank()) {
            _events.tryEmit(ReviewsEvent.ShowMessage("该评价已追评，不能重复追评"))
            return
        }
        val created = TimeUtils.parse(review.createdAt)
        if (created != null && TimeUtils.now() - created >= APPEND_WINDOW_DAYS.days) {
            _events.tryEmit(ReviewsEvent.ShowMessage("评价已超过 ${APPEND_WINDOW_DAYS} 天追评期限"))
            return
        }
        _state.update { it.copy(appendTarget = review, appendContent = "", appendImages = emptyList()) }
    }

    fun closeAppend() {
        if (_state.value.appendSubmitting || _state.value.appendUploading) return
        _state.update { it.copy(appendTarget = null, appendContent = "", appendImages = emptyList()) }
    }

    fun setAppendContent(text: String) {
        _state.update { it.copy(appendContent = text.take(CONTENT_MAX)) }
    }

    fun addAppendImage(picked: PickedFile?) {
        if (picked == null) return
        val current = _state.value
        if (current.appendUploading) return
        if (current.appendImages.size >= IMAGE_MAX) {
            _events.tryEmit(ReviewsEvent.ShowMessage("最多上传 $IMAGE_MAX 张图片"))
            return
        }
        _state.update { it.copy(appendUploading = true) }
        viewModelScope.launch {
            uploader.uploadImage(picked, "review")
                .onSuccess { url -> _state.update { it.copy(appendUploading = false, appendImages = (it.appendImages + url).take(IMAGE_MAX)) } }
                .onFailure { error ->
                    _state.update { it.copy(appendUploading = false) }
                    _events.tryEmit(ReviewsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun removeAppendImage(index: Int) {
        _state.update { state ->
            if (index !in state.appendImages.indices) state else state.copy(appendImages = state.appendImages.filterIndexed { i, _ -> i != index })
        }
    }

    fun submitAppend() {
        val current = _state.value
        if (current.appendSubmitting) return
        val target = current.appendTarget ?: return
        val content = current.appendContent.trim()
        // 后端要求追评内容必填（1–500 字），图片仅作为选填补充
        if (content.isEmpty()) {
            _events.tryEmit(ReviewsEvent.ShowMessage("请填写追评内容"))
            return
        }
        if (content.length > CONTENT_MAX) {
            _events.tryEmit(ReviewsEvent.ShowMessage("追评内容不能超过 $CONTENT_MAX 字"))
            return
        }
        _state.update { it.copy(appendSubmitting = true) }
        viewModelScope.launch {
            repository.appendReview(target.id, content, current.appendImages)
                .onSuccess { updated ->
                    _state.update { state ->
                        state.copy(
                            appendSubmitting = false,
                            appendTarget = null,
                            appendContent = "",
                            appendImages = emptyList(),
                            reviews = state.reviews.map { if (it.id == updated.id) updated else it },
                        )
                    }
                    _events.tryEmit(ReviewsEvent.ShowMessage("追评已发布"))
                }
                .onFailure { error ->
                    _state.update { it.copy(appendSubmitting = false) }
                    _events.tryEmit(ReviewsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    companion object {
        const val CONTENT_MAX = 500
        const val IMAGE_MAX = 9
        const val APPEND_WINDOW_DAYS = 30
        private const val PAGE_SIZE = 10
    }
}

// ==================== 商品问答 ====================

data class QuestionsUiState(
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val questions: List<QuestionDto> = emptyList(),
    val total: Long = 0L,
    val page: Int = 1,
    val showAskSheet: Boolean = false,
    val askContent: String = "",
    val askAnonymous: Boolean = false,
    val askSubmitting: Boolean = false,
    val answerTarget: QuestionDto? = null,
    val answerContent: String = "",
    val answerSubmitting: Boolean = false,
)

sealed interface QuestionsEvent {
    data class ShowMessage(val message: String) : QuestionsEvent
    data object RequireLogin : QuestionsEvent
}

class QuestionsViewModel(
    private val productId: Long,
    private val repository: CatalogRepository,
    private val sessionManager: SessionManager,
) : ViewModel() {
    private val _state = MutableStateFlow(QuestionsUiState())
    val state: StateFlow<QuestionsUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<QuestionsEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<QuestionsEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, page = 1) }
        viewModelScope.launch {
            repository.getQuestions(productId, page = 1, size = PAGE_SIZE)
                .onSuccess { page ->
                    _state.update { it.copy(loading = false, error = null, questions = page.list, total = page.total, page = page.page) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage(), questions = emptyList(), total = 0) }
                }
        }
    }

    fun loadMore() {
        val current = _state.value
        if (current.loading || current.loadingMore || current.error != null || current.questions.size.toLong() >= current.total) return
        val next = current.page + 1
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch {
            repository.getQuestions(productId, page = next, size = PAGE_SIZE)
                .onSuccess { page ->
                    _state.update {
                        it.copy(
                            loadingMore = false,
                            questions = (it.questions + page.list).distinctBy { q -> q.id },
                            total = page.total,
                            page = page.page,
                        )
                    }
                }
                .onFailure { _state.update { it.copy(loadingMore = false) } }
        }
    }

    fun openAsk() {
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(QuestionsEvent.RequireLogin)
            return
        }
        _state.update { it.copy(showAskSheet = true, askContent = "", askAnonymous = false) }
    }

    fun closeAsk() {
        if (_state.value.askSubmitting) return
        _state.update { it.copy(showAskSheet = false) }
    }

    fun setAskContent(text: String) = _state.update { it.copy(askContent = text.take(ASK_MAX)) }
    fun setAskAnonymous(value: Boolean) = _state.update { it.copy(askAnonymous = value) }

    fun submitAsk() {
        val current = _state.value
        if (current.askSubmitting) return
        val content = current.askContent.trim()
        if (content.isEmpty()) {
            _events.tryEmit(QuestionsEvent.ShowMessage("请输入你的问题"))
            return
        }
        if (content.length > ASK_MAX) {
            _events.tryEmit(QuestionsEvent.ShowMessage("问题不能超过 $ASK_MAX 字"))
            return
        }
        _state.update { it.copy(askSubmitting = true) }
        viewModelScope.launch {
            repository.askQuestion(productId, content, current.askAnonymous)
                .onSuccess {
                    _state.update { it.copy(askSubmitting = false, showAskSheet = false, askContent = "") }
                    _events.tryEmit(QuestionsEvent.ShowMessage("提问已提交，审核通过后展示"))
                }
                .onFailure { error ->
                    _state.update { it.copy(askSubmitting = false) }
                    _events.tryEmit(QuestionsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun openAnswer(question: QuestionDto) {
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(QuestionsEvent.RequireLogin)
            return
        }
        _state.update { it.copy(answerTarget = question, answerContent = "") }
    }

    fun closeAnswer() {
        if (_state.value.answerSubmitting) return
        _state.update { it.copy(answerTarget = null, answerContent = "") }
    }

    fun setAnswerContent(text: String) = _state.update { it.copy(answerContent = text.take(ANSWER_MAX)) }

    fun submitAnswer() {
        val current = _state.value
        if (current.answerSubmitting) return
        val target = current.answerTarget ?: return
        val content = current.answerContent.trim()
        if (content.isEmpty()) {
            _events.tryEmit(QuestionsEvent.ShowMessage("请输入回答内容"))
            return
        }
        _state.update { it.copy(answerSubmitting = true) }
        viewModelScope.launch {
            repository.answerQuestion(target.id, content)
                .onSuccess {
                    _state.update { it.copy(answerSubmitting = false, answerTarget = null, answerContent = "") }
                    _events.tryEmit(QuestionsEvent.ShowMessage("回答已提交，审核通过后展示"))
                }
                .onFailure { error ->
                    _state.update { it.copy(answerSubmitting = false) }
                    _events.tryEmit(QuestionsEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    companion object {
        const val ASK_MAX = 200
        const val ANSWER_MAX = 500
        private const val PAGE_SIZE = 10
    }
}
