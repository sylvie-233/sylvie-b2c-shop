package com.sylvie.shop.client.catalog.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.contract.model.CategoryNodeDto
import com.sylvie.shop.client.navigation.ProductListDestination
import com.sylvie.shop.client.navigation.SearchDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieSearchEntry
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun CategoryScreen(initialCategoryId: Long? = null) {
    val viewModel: CategoryViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val mode = LocalLayoutMode.current
    val expanded = mode == LayoutMode.Expanded

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(initialCategoryId, state.tree) {
        if (initialCategoryId != null && state.tree.isNotEmpty()) {
            viewModel.focusCategory(initialCategoryId)
        }
    }

    val selectedPrimary = state.tree.firstOrNull { it.id == state.selectedPrimaryId } ?: state.tree.firstOrNull()

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        if (!expanded) {
            Surface(color = SylvieColors.surface, modifier = Modifier.fillMaxWidth()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                ) {
                    SylvieSearchEntry(onClick = { navigator.navigate(SearchDestination()) })
                }
            }
        } else {
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                Row(
                    modifier = Modifier
                        .widthIn(max = 1200.dp)
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("商品分类", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                    Spacer(Modifier.width(10.dp))
                    Text("左侧选择一级类目，右侧浏览子类目与商品", fontSize = 12.sp, color = SylvieColors.textMuted)
                }
            }
        }

        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.tree.isEmpty() -> LoadingState()
                state.error != null && state.tree.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.tree.isEmpty() -> EmptyState(title = "暂无商品分类", description = "商家正在整理商品分类")
                else -> Row(
                    modifier = Modifier
                        .widthIn(max = 1200.dp)
                        .fillMaxWidth()
                        .fillMaxHeight()
                        .padding(horizontal = if (expanded) 20.dp else 0.dp)
                        .padding(bottom = if (expanded) 16.dp else 0.dp),
                ) {
                    CategorySidebar(
                        categories = state.tree,
                        selectedId = selectedPrimary?.id,
                        width = if (expanded) 200.dp else 96.dp,
                        onSelect = viewModel::selectPrimary,
                    )
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .padding(start = if (expanded) 14.dp else 0.dp),
                    ) {
                        if (selectedPrimary == null) {
                            EmptyState(title = "请选择左侧分类")
                        } else {
                            CategoryDetailPane(
                                primary = selectedPrimary,
                                columns = when (mode) {
                                    LayoutMode.Expanded -> 5
                                    LayoutMode.Medium -> 4
                                    LayoutMode.Compact -> 3
                                },
                                onOpenList = { id, name -> navigator.navigate(ProductListDestination(categoryId = id, title = name)) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CategorySidebar(
    categories: List<CategoryNodeDto>,
    selectedId: Long?,
    width: androidx.compose.ui.unit.Dp,
    onSelect: (Long) -> Unit,
) {
    Surface(color = SylvieColors.surface, modifier = Modifier.width(width).fillMaxHeight()) {
        Column(modifier = Modifier.fillMaxHeight().verticalScroll(rememberScrollState())) {
            categories.forEach { category ->
                val selected = category.id == selectedId
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(if (selected) SylvieColors.surfaceSubtle else SylvieColors.surface)
                        .clickable { onSelect(category.id) }
                        .pointerHoverIcon(PointerIcon.Hand),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .width(3.dp)
                            .height(46.dp)
                            .background(if (selected) SylvieColors.brand500 else Color.Transparent),
                    )
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                    ) {
                        Text(
                            text = category.name,
                            fontSize = 13.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun CategoryDetailPane(
    primary: CategoryNodeDto,
    columns: Int,
    onOpenList: (Long, String) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(if (LocalLayoutMode.current == LayoutMode.Expanded) SylvieColors.surface else SylvieColors.surfaceSubtle)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = if (LocalLayoutMode.current == LayoutMode.Expanded) 20.dp else 12.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Surface(
            color = SylvieColors.brand50,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                CategoryIcon(node = primary, size = 48.dp)
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(primary.name, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                    Text(
                        if (primary.children.isEmpty()) "查看该分类全部商品" else "共 ${primary.children.size} 个二级分类",
                        fontSize = 12.sp,
                        color = SylvieColors.textMuted,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
                SylvieButton(
                    text = "查看全部",
                    onClick = { onOpenList(primary.id, primary.name) },
                    variant = SylvieButtonVariant.Primary,
                    size = SylvieButtonSize.Small,
                )
            }
        }

        if (primary.children.isEmpty()) {
            EmptyState(
                title = "该分类下暂无子分类",
                actionText = "查看全部商品",
                onAction = { onOpenList(primary.id, primary.name) },
            )
        } else {
            primary.children.forEach { child ->
                if (child.children.isEmpty()) {
                    Surface(
                        onClick = { onOpenList(child.id, child.name) },
                        shape = RoundedCornerShape(12.dp),
                        color = SylvieColors.surface,
                        border = androidx.compose.foundation.BorderStroke(1.dp, SylvieColors.border),
                        modifier = Modifier.fillMaxWidth().pointerHoverIcon(PointerIcon.Hand),
                    ) {
                        Row(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            CategoryIcon(node = child, size = 44.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(child.name, fontSize = 15.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                                Text("查看分类商品", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                            }
                            Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SectionHeader(
                            title = child.name,
                            actionText = "全部",
                            onAction = { onOpenList(child.id, child.name) },
                        )
                        CategoryTileGrid(
                            items = child.children,
                            columns = columns,
                            onClick = { node -> onOpenList(node.id, node.name) },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun CategoryTileGrid(
    items: List<CategoryNodeDto>,
    columns: Int,
    onClick: (CategoryNodeDto) -> Unit,
) {
    val tileColumns = if (items.size <= 2) 2 else columns
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items.chunked(tileColumns).forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { node ->
                    Surface(
                        onClick = { onClick(node) },
                        shape = RoundedCornerShape(12.dp),
                        color = SylvieColors.surface,
                        border = androidx.compose.foundation.BorderStroke(1.dp, SylvieColors.border),
                        modifier = Modifier.weight(1f).pointerHoverIcon(PointerIcon.Hand),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp, horizontal = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            CategoryIcon(node = node, size = 46.dp)
                            Spacer(Modifier.height(7.dp))
                            Text(
                                text = node.name,
                                fontSize = 12.sp,
                                color = SylvieColors.textSecondary,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                textAlign = TextAlign.Center,
                                lineHeight = 16.sp,
                            )
                        }
                    }
                }
                repeat(tileColumns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun CategoryIcon(node: CategoryNodeDto, size: androidx.compose.ui.unit.Dp) {
    Box(
        modifier = Modifier
            .size(size)
            .clip(RoundedCornerShape(if (size > 40.dp) 13.dp else 10.dp))
            .background(SylvieColors.brand50),
        contentAlignment = Alignment.Center,
    ) {
        val icon = node.iconUrl
        if (icon.startsWith("http://") || icon.startsWith("https://") || icon.startsWith("/")) {
            SylvieImage(
                url = icon,
                contentDescription = node.name,
                modifier = Modifier.size(size * 0.62f),
                contentScale = ContentScale.Fit,
                cornerRadius = 8.dp,
                backgroundColor = Color.Transparent,
            )
        } else {
            Text(
                text = node.name.take(1),
                fontSize = (size.value * 0.38f).sp,
                fontWeight = FontWeight.Bold,
                color = SylvieColors.brand700,
            )
        }
    }
}
