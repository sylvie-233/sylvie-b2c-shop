package com.sylvie.shop.client.catalog.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.contract.model.BrandDto
import com.sylvie.shop.client.contract.model.CategoryAttributeDto
import com.sylvie.shop.client.core.validation.Validators
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.navigation.ProductListDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadMoreGridEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.ProductCardSkeleton
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieIconButton
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieProductCard
import com.sylvie.shop.client.ui.components.SylvieSearchBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

// ==================== 搜索页 ====================

@Composable
fun SearchScreen(initialKeyword: String? = null) {
    val viewModel: SearchViewModel = koinViewModel(
        key = "search-${initialKeyword.orEmpty()}",
        parameters = { parametersOf(SearchArgs(initialKeyword)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    var showClearHistory by remember { mutableStateOf(false) }

    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is SearchEvent.ShowMessage -> messenger.show(event.message)
                is SearchEvent.NavigateResults -> navigator.navigate(
                    ProductListDestination(keyword = event.keyword, title = event.keyword),
                )
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        Surface(color = SylvieColors.surface, shadowElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
            // 顶部搜索栏延伸到状态栏下方（避免露出灰色状态栏条）；桌面端与 840dp 内容列对齐
            Box(
                modifier = Modifier.fillMaxWidth().statusBarsPadding(),
                contentAlignment = Alignment.TopCenter,
            ) {
                Row(
                    modifier = Modifier
                        .then(if (expanded) Modifier.widthIn(max = 840.dp) else Modifier)
                        .fillMaxWidth()
                        .padding(horizontal = if (expanded) 20.dp else 6.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (expanded) {
                        Text(
                            "搜索",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = SylvieColors.text,
                            modifier = Modifier.padding(horizontal = 8.dp),
                        )
                    } else {
                        SylvieIconButton(
                            icon = Icons.Default.ArrowBack,
                            contentDescription = "返回",
                            onClick = { navigator.pop() },
                        )
                    }
                    SylvieSearchBar(
                        value = state.query,
                        onValueChange = viewModel::setQuery,
                        onSearch = { viewModel.submit() },
                        onClear = viewModel::clearQuery,
                        autoFocus = !expanded,
                        modifier = Modifier.weight(1f),
                    )
                    if (!expanded) Spacer(Modifier.width(4.dp))
                }
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                modifier = Modifier
                    .widthIn(max = 840.dp)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                val trimmed = state.query.trim()
                if (trimmed.isNotEmpty()) {
                    val suggestions = state.suggestions
                    if (suggestions.isNotEmpty()) {
                        Text("搜索建议", fontSize = 12.sp, color = SylvieColors.textMuted)
                        suggestions.forEach { word ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable(role = Role.Button) { viewModel.submitKeyword(word) }
                                    .pointerHoverIcon(PointerIcon.Hand)
                                    .padding(horizontal = 8.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Default.Search, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(word, fontSize = 14.sp, color = SylvieColors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(role = Role.Button) { viewModel.submit() }
                            .pointerHoverIcon(PointerIcon.Hand)
                            .padding(horizontal = 8.dp, vertical = 11.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Default.Search, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("搜索“$trimmed”", fontSize = 14.sp, color = SylvieColors.brand600, fontWeight = FontWeight.Medium)
                    }
                } else {
                    if (state.history.isNotEmpty()) {
                        SectionHeader(title = "搜索历史", actionText = "清空", onAction = { showClearHistory = true })
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            state.history.forEach { term ->
                                HistoryChip(
                                    term = term,
                                    onClick = { viewModel.submitKeyword(term) },
                                    onRemove = { viewModel.removeHistory(term) },
                                )
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                    }
                    SectionHeader(title = "热门搜索")
                    if (state.loadingHot && state.hotWords.isEmpty()) {
                        Text("正在加载热门搜索...", fontSize = 12.sp, color = SylvieColors.textMuted)
                    } else if (state.hotWords.isEmpty()) {
                        Text("暂无热门搜索", fontSize = 12.sp, color = SylvieColors.textMuted)
                    } else {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            state.hotWords.forEachIndexed { index, word ->
                                HotChip(index = index + 1, term = word, onClick = { viewModel.submitKeyword(word) })
                            }
                        }
                    }
                }
            }
        }
    }

    if (showClearHistory) {
        ConfirmDialog(
            title = "清空搜索历史",
            message = "确定清空全部搜索历史吗？",
            confirmText = "清空",
            destructive = true,
            onConfirm = {
                showClearHistory = false
                viewModel.clearHistory()
            },
            onDismiss = { showClearHistory = false },
        )
    }
}

@Composable
private fun HistoryChip(term: String, onClick: () -> Unit, onRemove: () -> Unit) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(SylvieColors.surface)
            .border(1.dp, SylvieColors.border, RoundedCornerShape(999.dp)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            term,
            fontSize = 13.sp,
            color = SylvieColors.textSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .clickable(role = Role.Button, onClick = onClick)
                .pointerHoverIcon(PointerIcon.Hand)
                .padding(start = 12.dp, end = 6.dp, top = 7.dp, bottom = 7.dp),
        )
        Icon(
            Icons.Default.Close,
            contentDescription = "移除",
            tint = SylvieColors.ink400,
            modifier = Modifier
                .size(24.dp)
                .clip(RoundedCornerShape(999.dp))
                .clickable(role = Role.Button, onClick = onRemove)
                .padding(6.dp),
        )
        Spacer(Modifier.width(6.dp))
    }
}

@Composable
private fun HotChip(index: Int, term: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(SylvieColors.surface)
            .border(1.dp, SylvieColors.border, RoundedCornerShape(999.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (index <= 3) {
            Text("$index", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = SylvieColors.brand600, modifier = Modifier.padding(end = 4.dp))
        }
        Text(term, fontSize = 13.sp, color = SylvieColors.textSecondary, maxLines = 1)
    }
}

// ==================== 商品列表 ====================

@Composable
fun ProductListScreen(
    keyword: String? = null,
    categoryId: Long? = null,
    brandId: Long? = null,
    title: String? = null,
    sort: String? = null,
) {
    val viewModel: ProductListViewModel = koinViewModel(
        key = "product-list-$keyword-$categoryId-$brandId-$title-$sort",
        parameters = { parametersOf(ProductListArgs(keyword, categoryId, brandId, title, sort)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val mode = LocalLayoutMode.current
    val columns = when (mode) {
        LayoutMode.Expanded -> 4
        LayoutMode.Medium -> 3
        LayoutMode.Compact -> 2
    }
    val gridState = rememberLazyGridState()
    var showFilter by remember { mutableStateOf(false) }

    LaunchedEffect(state.sort, state.filter) {
        if (state.products.isNotEmpty()) gridState.scrollToItem(0)
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = title ?: keyword?.takeIf { it.isNotBlank() }?.let { "搜索“$it”" } ?: "商品列表",
            subtitle = if (!state.loading && state.error == null && state.products.isNotEmpty()) "共找到 ${state.total} 件商品" else null,
            onBack = { navigator.pop() },
        )
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Box(
                modifier = Modifier
                    .widthIn(max = 1200.dp)
                    .fillMaxWidth()
                    .padding(horizontal = if (mode == LayoutMode.Expanded) 20.dp else 0.dp),
            ) {
                Surface(color = SylvieColors.surface, modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SortPill("综合", selected = state.sort == "default") { viewModel.selectSort("default") }
                        SortPill("销量", selected = state.sort == "sales") { viewModel.selectSort("sales") }
                        SortPill(
                            label = when (state.sort) {
                                "priceAsc" -> "价格 ↑"
                                "priceDesc" -> "价格 ↓"
                                else -> "价格 ↕"
                            },
                            selected = state.sort == "priceAsc" || state.sort == "priceDesc",
                        ) { viewModel.selectSort("priceToggle") }
                        SortPill("新品", selected = state.sort == "newest") { viewModel.selectSort("newest") }
                        Spacer(Modifier.weight(1f))
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(if (state.filter.groupCount > 0) SylvieColors.brand50 else SylvieColors.surfaceMuted)
                                .clickable(role = Role.Button) { showFilter = true }
                                .pointerHoverIcon(PointerIcon.Hand)
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(SylvieIcons.Filter, contentDescription = null, tint = if (state.filter.groupCount > 0) SylvieColors.brand600 else SylvieColors.textSecondary, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(
                                if (state.filter.groupCount > 0) "筛选(${state.filter.groupCount})" else "筛选",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (state.filter.groupCount > 0) SylvieColors.brand700 else SylvieColors.textSecondary,
                            )
                        }
                    }
                }
            }
        }
        if (state.filter.groupCount > 0) {
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                Row(
                    modifier = Modifier
                        .widthIn(max = 1200.dp)
                        .fillMaxWidth()
                        .padding(horizontal = if (mode == LayoutMode.Expanded) 20.dp else 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("已选 ${state.filter.groupCount} 项筛选条件", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.weight(1f))
                    SylvieTextLink("清空筛选", onClick = { viewModel.applyFilter(ProductFilter()) })
                }
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.products.isEmpty() -> GridSkeleton(columns = columns, maxWidth = 1200)
                state.error != null && state.products.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.products.isEmpty() -> {
                    val hasFilter = state.filter.groupCount > 0
                    EmptyState(
                        title = "没有找到相关商品",
                        description = when {
                            hasFilter -> "当前筛选条件下暂无商品，试试放宽筛选条件"
                            state.keyword != null -> "换个关键词试试，或检查输入是否有误"
                            else -> "该分类下暂时没有上架商品"
                        },
                        actionText = when {
                            hasFilter -> "重置筛选"
                            state.keyword != null -> "重新搜索"
                            else -> "去逛逛"
                        },
                        onAction = {
                            when {
                                hasFilter -> viewModel.applyFilter(ProductFilter())
                                state.keyword != null -> navigator.pop()
                                else -> navigator.switchTab(AppTab.HOME)
                            }
                        },
                    )
                }
                else -> LazyVerticalGrid(
                    columns = GridCells.Fixed(columns),
                    state = gridState,
                    modifier = Modifier.widthIn(max = 1200.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(
                        start = if (mode == LayoutMode.Expanded) 20.dp else 12.dp,
                        end = if (mode == LayoutMode.Expanded) 20.dp else 12.dp,
                        top = 10.dp,
                        bottom = 20.dp,
                    ),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.products, key = { it.id }) { product ->
                        SylvieProductCard(
                            name = product.name,
                            subtitle = product.subtitle,
                            imageUrl = product.mainImage,
                            priceMin = product.priceMin,
                            priceMax = product.priceMax,
                            marketPrice = product.marketPrice,
                            salesCount = product.salesCount,
                            tags = product.tags,
                            soldOut = product.soldOut,
                            onClick = { navigator.navigate(ProductDestination(product.id)) },
                        )
                    }
                    item(key = "footer", span = { GridItemSpan(maxLineSpan) }) {
                        LoadMoreFooter(
                            loading = state.loadingMore,
                            hasMore = state.products.size.toLong() < state.total,
                            error = state.loadMoreError,
                            onRetry = { viewModel.retryLoadMore() },
                        )
                    }
                }
            }
        }
    }

    LoadMoreGridEffect(
        gridState = gridState,
        enabled = !state.loading && !state.loadingMore && state.loadMoreError == null && state.products.isNotEmpty() && state.products.size.toLong() < state.total,
        onLoadMore = { viewModel.loadMore() },
    )

    if (showFilter) {
        ProductFilterSheet(
            brands = state.brands,
            attributes = state.attributes,
            initial = state.filter,
            onDismiss = { showFilter = false },
            onApply = { filter ->
                showFilter = false
                viewModel.applyFilter(filter)
            },
        )
    }
}

@Composable
private fun SortPill(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        fontSize = 13.sp,
        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
        color = if (selected) SylvieColors.brand600 else SylvieColors.textSecondary,
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(horizontal = 10.dp, vertical = 6.dp),
    )
}

@Composable
private fun GridSkeleton(columns: Int, maxWidth: Int) {
    Column(
        modifier = Modifier.widthIn(max = maxWidth.dp).fillMaxWidth().padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        repeat(2) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                repeat(columns) { ProductCardSkeleton(modifier = Modifier.weight(1f)) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProductFilterSheet(
    brands: List<BrandDto>,
    attributes: List<CategoryAttributeDto>,
    initial: ProductFilter,
    onDismiss: () -> Unit,
    onApply: (ProductFilter) -> Unit,
) {
    var brandId by remember(initial) { mutableStateOf(initial.brandId) }
    var attrs by remember(initial) { mutableStateOf(initial.attrs) }
    var minPrice by remember(initial) { mutableStateOf(initial.minPrice) }
    var maxPrice by remember(initial) { mutableStateOf(initial.maxPrice) }
    var priceError by remember { mutableStateOf<String?>(null) }

    SylvieModalSheet(
        title = "筛选商品",
        onDismiss = onDismiss,
        maxHeight = 680.dp,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (brands.isNotEmpty()) {
                FilterGroup(title = "品牌") {
                    FilterChip(label = "全部", selected = brandId == null) { brandId = null }
                    brands.forEach { brand ->
                        FilterChip(label = brand.name, selected = brandId == brand.id) {
                            brandId = if (brandId == brand.id) null else brand.id
                        }
                    }
                }
            }
            attributes.forEach { attr ->
                if (attr.values.isNotEmpty()) {
                    FilterGroup(title = attr.name) {
                        attr.values.forEach { value ->
                            val selected = value.value in attrs[attr.id].orEmpty()
                            FilterChip(label = value.value, selected = selected) {
                                val current = attrs[attr.id].orEmpty()
                                val next = if (selected) current - value.value else current + value.value
                                attrs = if (next.isEmpty()) attrs - attr.id else attrs + (attr.id to next)
                            }
                        }
                    }
                }
            }
            Column {
                Text("价格区间（元）", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text, modifier = Modifier.padding(bottom = 8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    SylvieTextField(
                        value = minPrice,
                        onValueChange = { minPrice = it.filter { ch -> ch.isDigit() || ch == '.' }.take(9); priceError = null },
                        placeholder = "最低价",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                    )
                    Text("—", fontSize = 14.sp, color = SylvieColors.textMuted)
                    SylvieTextField(
                        value = maxPrice,
                        onValueChange = { maxPrice = it.filter { ch -> ch.isDigit() || ch == '.' }.take(9); priceError = null },
                        placeholder = "最高价",
                        error = priceError,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                    )
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(
                    text = "重置",
                    onClick = {
                        brandId = null
                        attrs = emptyMap()
                        minPrice = ""
                        maxPrice = ""
                        priceError = null
                    },
                    variant = SylvieButtonVariant.Outline,
                    size = SylvieButtonSize.Large,
                    modifier = Modifier.weight(1f),
                )
                SylvieButton(
                    text = "确定",
                    onClick = {
                        val error = Validators.validatePriceRange(minPrice, maxPrice)
                        if (error != null) {
                            priceError = error
                        } else {
                            onApply(
                                ProductFilter(
                                    brandId = brandId,
                                    attrs = attrs,
                                    minPrice = minPrice.trim(),
                                    maxPrice = maxPrice.trim(),
                                ),
                            )
                        }
                    },
                    size = SylvieButtonSize.Large,
                    modifier = Modifier.weight(1f),
                )
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FilterGroup(title: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            content()
        }
    }
}

@Composable
private fun FilterChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(999.dp),
        color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
        contentColor = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
        border = BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
        modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
    ) {
        Text(
            label,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
        )
    }
}
