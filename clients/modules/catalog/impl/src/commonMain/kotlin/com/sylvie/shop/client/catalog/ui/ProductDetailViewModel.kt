package com.sylvie.shop.client.catalog.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.cart.api.CartAddInput
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.catalog.data.CatalogRepository
import com.sylvie.shop.client.catalog.domain.SkuSelection
import com.sylvie.shop.client.catalog.domain.SkuSelector
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.contract.model.ProductDetailDto
import com.sylvie.shop.client.contract.model.QuestionDto
import com.sylvie.shop.client.contract.model.SkuDto
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import com.sylvie.shop.client.session.SessionManager
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class SkuAction { ADD_CART, BUY_NOW }

data class ProductDetailUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val notFound: Boolean = false,
    val product: ProductDetailDto? = null,
    val selection: SkuSelection = SkuSelection(),
    val quantity: Int = 1,
    val favorite: Boolean = false,
    val favoriteBusy: Boolean = false,
    val showSkuSheet: Boolean = false,
    val skuAction: SkuAction = SkuAction.ADD_CART,
    val addingCart: Boolean = false,
    val subscribingArrival: Boolean = false,
    val arrivalSubscribed: Boolean = false,
    val questionsPreview: List<QuestionDto> = emptyList(),
    val recommendations: List<ProductCardDto> = emptyList(),
) {
    val hasSellableSku: Boolean get() = product?.skus?.any { SkuSelector.isSellable(it) } == true
}

sealed interface ProductDetailEvent {
    data class ShowMessage(val message: String) : ProductDetailEvent
    data class AddedToCart(val message: String) : ProductDetailEvent
    data object RequireLogin : ProductDetailEvent
    data class BuyNow(val skuId: Long, val quantity: Int) : ProductDetailEvent
}

class ProductDetailViewModel(
    private val productId: Long,
    private val repository: CatalogRepository,
    private val sessionManager: SessionManager,
    private val cartFacade: CartFacade,
) : ViewModel() {
    private val _state = MutableStateFlow(ProductDetailUiState())
    val state: StateFlow<ProductDetailUiState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<ProductDetailEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<ProductDetailEvent> = _events.asSharedFlow()

    fun load() {
        _state.update { it.copy(loading = true, error = null, notFound = false) }
        viewModelScope.launch {
            repository.getProduct(productId)
                .onSuccess { product ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            notFound = false,
                            product = product,
                            selection = SkuSelector.initial(product),
                            quantity = 1,
                            arrivalSubscribed = false,
                        )
                    }
                    loadAuxiliary(product)
                }
                .onFailure { error ->
                    val notFound = error is AppError.Api && (error.httpStatus == 404 || error.code == 30001)
                    _state.update {
                        it.copy(
                            loading = false,
                            notFound = notFound,
                            error = if (notFound) "商品不存在或已下架" else error.userMessage(),
                        )
                    }
                }
        }
    }

    private fun loadAuxiliary(product: ProductDetailDto) {
        viewModelScope.launch {
            val favorite = repository.isFavorited(product.id)
            _state.update { it.copy(favorite = favorite) }
        }
        viewModelScope.launch {
            repository.getQuestions(product.id, page = 1, size = 2).onSuccess { page ->
                _state.update { it.copy(questionsPreview = page.list.take(2)) }
            }
        }
        viewModelScope.launch {
            repository.recommend(type = "hot", limit = 9).onSuccess { list ->
                _state.update { it.copy(recommendations = list.filter { card -> card.id != product.id }.take(8)) }
            }
        }
        viewModelScope.launch {
            repository.recordFootprint(product.id)
        }
    }

    fun openSkuSheet(action: SkuAction) {
        val product = _state.value.product ?: return
        if (product.status != 1) {
            _events.tryEmit(ProductDetailEvent.ShowMessage("商品已下架"))
            return
        }
        _state.update { it.copy(showSkuSheet = true, skuAction = action) }
    }

    fun closeSkuSheet() {
        if (_state.value.addingCart) return
        _state.update { it.copy(showSkuSheet = false) }
    }

    fun selectOption(dimension: String, value: String) {
        val product = _state.value.product ?: return
        val result = SkuSelector.toggle(product, _state.value.selection, dimension, value)
        if (result.message != null) {
            _events.tryEmit(ProductDetailEvent.ShowMessage(result.message))
        }
        _state.update { state ->
            state.copy(
                selection = result.selection,
                quantity = state.quantity.coerceIn(1, result.selection.maxQuantity),
                arrivalSubscribed = if (result.selection.selectedSku?.id != state.selection.selectedSku?.id) false else state.arrivalSubscribed,
            )
        }
    }

    fun setQuantity(quantity: Int) {
        val max = _state.value.selection.maxQuantity
        _state.update { it.copy(quantity = quantity.coerceIn(1, max)) }
    }

    fun toggleFavorite() {
        val current = _state.value
        if (current.favoriteBusy) return
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(ProductDetailEvent.RequireLogin)
            return
        }
        _state.update { it.copy(favoriteBusy = true) }
        viewModelScope.launch {
            if (current.favorite) {
                repository.removeFavorite(productId)
                    .onSuccess {
                        _state.update { it.copy(favorite = false, favoriteBusy = false) }
                        _events.tryEmit(ProductDetailEvent.ShowMessage("已取消收藏"))
                    }
                    .onFailure { error ->
                        _state.update { it.copy(favoriteBusy = false) }
                        _events.tryEmit(ProductDetailEvent.ShowMessage(error.userMessage()))
                    }
            } else {
                repository.addFavorite(productId)
                    .onSuccess { favorited ->
                        _state.update { it.copy(favorite = favorited, favoriteBusy = false) }
                        _events.tryEmit(ProductDetailEvent.ShowMessage(if (favorited) "已收藏" else "已取消收藏"))
                    }
                    .onFailure { error ->
                        _state.update { it.copy(favoriteBusy = false) }
                        _events.tryEmit(ProductDetailEvent.ShowMessage(error.userMessage()))
                    }
            }
        }
    }

    fun subscribeArrival() {
        val current = _state.value
        if (!sessionManager.isAuthenticated()) {
            _events.tryEmit(ProductDetailEvent.RequireLogin)
            return
        }
        if (current.subscribingArrival) return
        val product = current.product ?: return
        val sku = current.selection.selectedSku
        if (sku == null) {
            val missing = current.selection.missingDimensions
            _events.tryEmit(ProductDetailEvent.ShowMessage(if (missing.isNotEmpty()) "请选择：${missing.joinToString("、")}" else "该规格暂时缺货"))
            return
        }
        _state.update { it.copy(subscribingArrival = true) }
        viewModelScope.launch {
            repository.subscribeArrival(product.id, sku.id)
                .onSuccess { result ->
                    _state.update { it.copy(subscribingArrival = false, arrivalSubscribed = result.subscribed) }
                    _events.tryEmit(ProductDetailEvent.ShowMessage(result.message.ifBlank { "已订阅到货提醒" }))
                }
                .onFailure { error ->
                    _state.update { it.copy(subscribingArrival = false) }
                    _events.tryEmit(ProductDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    /** 弹层确认按钮：按打开弹层时的意图执行加购/立即购买/到货提醒。 */
    fun confirmSheetAction() {
        if (_state.value.skuAction == SkuAction.ADD_CART) addToCart() else buyNow()
    }

    fun addToCart() {
        val current = _state.value
        val product = current.product ?: return
        if (current.addingCart) return
        val sku = current.selection.selectedSku
        if (sku == null) {
            val missing = current.selection.missingDimensions
            _events.tryEmit(ProductDetailEvent.ShowMessage(if (missing.isNotEmpty()) "请选择：${missing.joinToString("、")}" else "该规格暂时缺货"))
            return
        }
        if (!SkuSelector.isSellable(sku)) {
            subscribeArrival()
            return
        }
        _state.update { it.copy(addingCart = true) }
        val specText = current.selection.selectedText()
        viewModelScope.launch {
            cartFacade.addItem(
                CartAddInput(
                    skuId = sku.id,
                    productId = product.id,
                    productName = product.name,
                    skuName = sku.name.ifBlank { specText },
                    specValues = sku.specValues,
                    imageUrl = sku.imageUrl.ifBlank { product.mainImage },
                    price = sku.price,
                    originalPrice = sku.marketPrice.ifBlank { sku.price },
                    quantity = current.quantity,
                ),
            )
                .onSuccess { outcome ->
                    _state.update { it.copy(addingCart = false, showSkuSheet = false) }
                    _events.tryEmit(ProductDetailEvent.AddedToCart(outcome.message))
                }
                .onFailure { error ->
                    _state.update { it.copy(addingCart = false) }
                    _events.tryEmit(ProductDetailEvent.ShowMessage(error.userMessage()))
                }
        }
    }

    fun buyNow() {
        val current = _state.value
        val sku: SkuDto = current.selection.selectedSku ?: run {
            val missing = current.selection.missingDimensions
            _events.tryEmit(ProductDetailEvent.ShowMessage(if (missing.isNotEmpty()) "请选择：${missing.joinToString("、")}" else "该规格暂时缺货"))
            return
        }
        if (!SkuSelector.isSellable(sku)) {
            subscribeArrival()
            return
        }
        _state.update { it.copy(showSkuSheet = false) }
        _events.tryEmit(ProductDetailEvent.BuyNow(sku.id, current.quantity))
    }
}
