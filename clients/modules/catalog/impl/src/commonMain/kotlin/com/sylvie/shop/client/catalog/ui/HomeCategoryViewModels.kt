package com.sylvie.shop.client.catalog.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.sylvie.shop.client.catalog.data.CatalogRepository
import com.sylvie.shop.client.contract.model.CategoryNodeDto
import com.sylvie.shop.client.contract.model.FloorRenderDto
import com.sylvie.shop.client.contract.model.HomeAnnouncementDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.core.result.onFailure
import com.sylvie.shop.client.core.result.onSuccess
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// ==================== 首页 ====================

data class HomeUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val floors: List<FloorRenderDto> = emptyList(),
    val announcements: List<HomeAnnouncementDto> = emptyList(),
    val recommendations: List<ProductCardDto> = emptyList(),
)

class HomeViewModel(
    private val repository: CatalogRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(HomeUiState())
    val state: StateFlow<HomeUiState> = _state.asStateFlow()

    fun load() {
        if (_state.value.floors.isEmpty()) {
            _state.update { it.copy(loading = true, error = null) }
        }
        viewModelScope.launch {
            repository.loadHomeFloors()
                .onSuccess { response ->
                    val floors = response.floors.sortedBy { it.sort }
                    val announcements = response.announcements.ifEmpty {
                        response.floors.filter { it.type == 4 }.flatMap { it.announcements }
                    }.sortedWith(compareByDescending<HomeAnnouncementDto> { it.isTop })
                    _state.update {
                        it.copy(
                            loading = false,
                            error = null,
                            floors = floors,
                            announcements = announcements,
                        )
                    }
                    loadRecommendations()
                }
                .onFailure { error ->
                    _state.update {
                        if (it.floors.isEmpty()) {
                            it.copy(loading = false, error = error.userMessage())
                        } else {
                            it.copy(loading = false)
                        }
                    }
                }
        }
    }

    private fun loadRecommendations() {
        viewModelScope.launch {
            repository.recommend(type = "forYou", limit = 12).onSuccess { products ->
                _state.update { it.copy(recommendations = products) }
            }
        }
    }
}

// ==================== 分类 ====================

data class CategoryUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val tree: List<CategoryNodeDto> = emptyList(),
    val selectedPrimaryId: Long? = null,
)

class CategoryViewModel(
    private val repository: CatalogRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(CategoryUiState())
    val state: StateFlow<CategoryUiState> = _state.asStateFlow()

    fun load() {
        _state.update { it.copy(loading = it.tree.isEmpty(), error = null) }
        viewModelScope.launch {
            repository.loadCategoryTree()
                .onSuccess { tree ->
                    _state.update { current ->
                        val existing = current.selectedPrimaryId?.takeIf { id -> tree.any { it.id == id } }
                        current.copy(
                            loading = false,
                            error = null,
                            tree = tree,
                            selectedPrimaryId = existing ?: tree.firstOrNull()?.id,
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = error.userMessage()) }
                }
        }
    }

    fun selectPrimary(id: Long) {
        _state.update { it.copy(selectedPrimaryId = id) }
    }

    /** 链接 linkType=2 定位：若目标是一级类目直接选中，否则定位到其所属一级类目。 */
    fun focusCategory(targetId: Long) {
        val tree = _state.value.tree
        if (tree.isEmpty()) return
        val direct = tree.firstOrNull { it.id == targetId }
        if (direct != null) {
            _state.update { it.copy(selectedPrimaryId = direct.id) }
            return
        }
        val ancestor = tree.firstOrNull { primary -> containsCategory(primary, targetId) }
        if (ancestor != null) {
            _state.update { it.copy(selectedPrimaryId = ancestor.id) }
        }
    }

    private fun containsCategory(node: CategoryNodeDto, targetId: Long): Boolean =
        node.id == targetId || node.children.any { containsCategory(it, targetId) }
}
