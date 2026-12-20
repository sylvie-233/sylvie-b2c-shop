package com.sylvie.shop.client.account.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.account.domain.AccountLabels
import com.sylvie.shop.client.contract.model.PointLogDto
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.CouponCenterDestination
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadMoreEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.LoadMoreGridEffect
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.StrikePrice
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieCouponCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieProductCard
import com.sylvie.shop.client.ui.components.SylvieTabItem
import com.sylvie.shop.client.ui.components.SylvieTabs
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import org.koin.compose.viewmodel.koinViewModel

private val POINT_TABS: List<Pair<String, Int?>> = listOf(
    "全部" to null,
    "下单赠送" to 0,
    "消费抵扣" to 1,
    "退款扣回" to 2,
    "后台调整" to 3,
    "积分过期" to 4,
)

private val COUPON_TABS = listOf("未使用", "已使用", "已过期", "已作废")

// ==================== 积分 ====================

@Composable
fun PointsScreen() {
    val viewModel: PointsViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val listState = rememberLazyListState()

    LaunchedEffect(Unit) { viewModel.load() }
    val selectedIndex = POINT_TABS.indexOfFirst { it.second == state.type }.coerceAtLeast(0)

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "我的积分", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.logs.isEmpty() -> LoadingState()
                state.error != null && state.logs.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 800.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item(key = "balance") {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(Brush.linearGradient(listOf(SylvieColors.brand600, SylvieColors.brand400)))
                                .padding(horizontal = 18.dp, vertical = 18.dp),
                        ) {
                            Column {
                                Text("当前可用积分", color = Color.White.copy(alpha = 0.86f), fontSize = 12.sp)
                                Spacer(Modifier.height(4.dp))
                                Text("${state.balance}", color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Bold)
                                Spacer(Modifier.height(6.dp))
                                Text("100 积分可抵扣 1 元，单笔订单最高抵扣商品金额的 20%", color = Color.White.copy(alpha = 0.82f), fontSize = 11.sp)
                            }
                        }
                    }
                    item(key = "tabs") {
                        SylvieTabs(
                            items = POINT_TABS.map { SylvieTabItem(it.first) },
                            selectedIndex = selectedIndex,
                            onSelect = { viewModel.selectType(POINT_TABS[it].second) },
                        )
                    }
                    if (state.logs.isEmpty()) {
                        item(key = "empty") {
                            EmptyState(title = "暂无积分明细", description = if (state.type != null) "该类型下没有积分记录" else "下单、评价等会员活动可获得积分")
                        }
                    } else {
                        items(state.logs, key = { it.id }) { log ->
                            PointLogRow(log)
                        }
                        item(key = "footer") {
                            LoadMoreFooter(
                                loading = state.loadingMore,
                                hasMore = state.logs.size.toLong() < state.total,
                                onRetry = { viewModel.loadMore() },
                            )
                        }
                    }
                }
            }
        }
    }

    LoadMoreEffect(
        listState = listState,
        enabled = !state.loading && !state.loadingMore && state.logs.isNotEmpty() && state.logs.size.toLong() < state.total,
        onLoadMore = { viewModel.loadMore() },
    )
}

@Composable
private fun PointLogRow(log: PointLogDto) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text(AccountLabels.pointsType(log.type, log.typeText), fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                if (log.remark.isNotBlank()) {
                    Text(log.remark, fontSize = 12.sp, color = SylvieColors.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp))
                }
                Text(
                    TimeUtils.formatDateTime(log.createdAt) + if (log.bizNo.isNotBlank()) " · ${log.bizNo}" else "",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 3.dp),
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(horizontalAlignment = Alignment.End) {
                val positive = log.changeQty >= 0
                Text(
                    (if (positive) "+" else "") + log.changeQty,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (positive) SylvieColors.success600 else SylvieColors.brand600,
                )
                Text("余额 ${log.balanceAfter}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
            }
        }
    }
}

// ==================== 收藏 ====================

@Composable
fun FavoritesScreen() {
    val viewModel: FavoritesViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val mode = LocalLayoutMode.current
    val columns = when (mode) {
        LayoutMode.Expanded -> 4
        LayoutMode.Medium -> 3
        LayoutMode.Compact -> 2
    }
    val gridState = rememberLazyGridState()

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is FavoritesEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    val allSelected = state.items.isNotEmpty() && state.items.all { it.product.id in state.selectedProductIds }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "我的收藏",
            onBack = { navigator.pop() },
            actions = {
                if (state.items.isNotEmpty()) {
                    if (state.managing) {
                        SylvieTextLink(
                            text = if (allSelected) "取消全选" else "全选",
                            onClick = { viewModel.toggleSelectAll() },
                            modifier = Modifier.padding(end = 8.dp),
                        )
                    }
                    SylvieTextLink(
                        text = if (state.managing) "完成" else "管理",
                        onClick = { viewModel.toggleManaging() },
                        modifier = Modifier.padding(end = 8.dp),
                    )
                }
            },
        )
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.items.isEmpty() -> LoadingState()
                state.error != null && state.items.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.items.isEmpty() -> EmptyState(
                    title = "还没有收藏商品",
                    description = "在商品详情页点击收藏，喜欢的商品随时回来找",
                    actionText = "去逛逛",
                    onAction = { navigator.switchTab(AppTab.HOME) },
                    icon = Icons.Default.Favorite,
                )
                else -> LazyVerticalGrid(
                    columns = GridCells.Fixed(columns),
                    state = gridState,
                    modifier = Modifier.widthIn(max = 1100.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.items, key = { it.product.id }) { item ->
                        val selected = item.product.id in state.selectedProductIds
                        SylvieProductCard(
                            name = item.product.name,
                            subtitle = item.product.subtitle,
                            imageUrl = item.product.mainImage,
                            priceMin = item.product.priceMin,
                            priceMax = item.product.priceMax,
                            marketPrice = item.product.marketPrice,
                            salesCount = item.product.salesCount,
                            tags = item.product.tags,
                            soldOut = item.product.soldOut,
                            selected = if (state.managing) selected else null,
                            onSelectedChange = { viewModel.toggleSelect(item.product.id) },
                            showSales = false,
                            onClick = {
                                if (state.managing) {
                                    viewModel.toggleSelect(item.product.id)
                                } else {
                                    navigator.navigate(ProductDestination(item.product.id))
                                }
                            },
                        )
                    }
                    item(key = "footer", span = { androidx.compose.foundation.lazy.grid.GridItemSpan(maxLineSpan) }) {
                        LoadMoreFooter(
                            loading = state.loadingMore,
                            hasMore = state.hasMore,
                            onRetry = { viewModel.loadMore() },
                        )
                    }
                }
            }
        }
        if (state.managing && state.items.isNotEmpty()) {
            ReportScreenFooter()
            Surface(color = SylvieColors.surface, shadowElevation = 8.dp, modifier = Modifier.fillMaxWidth()) {
                Column {
                    SylvieDivider()
                    Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                    Row(
                        modifier = Modifier.widthIn(max = 1100.dp).fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            modifier = Modifier
                                .clickable(onClick = { viewModel.toggleSelectAll() })
                                .pointerHoverIcon(PointerIcon.Hand)
                                .padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SylvieCheckbox(checked = allSelected, onCheckedChange = { viewModel.toggleSelectAll() })
                            Spacer(Modifier.width(6.dp))
                            Text("全选", fontSize = 13.sp, color = SylvieColors.textSecondary)
                        }
                        Spacer(Modifier.weight(1f))
                        SylvieButton(
                            text = if (state.selectedProductIds.isNotEmpty()) "取消收藏(${state.selectedProductIds.size})" else "取消收藏",
                            onClick = viewModel::removeSelected,
                            enabled = state.selectedProductIds.isNotEmpty() && !state.removing,
                            loading = state.removing,
                            variant = SylvieButtonVariant.Danger,
                            size = SylvieButtonSize.Small,
                        )
                    }
                    }
                }
            }
        }
    }

    LoadMoreGridEffect(
        gridState = gridState,
        enabled = !state.loading && !state.loadingMore && state.items.isNotEmpty() && state.hasMore,
        onLoadMore = { viewModel.loadMore() },
    )
}

// ==================== 足迹 ====================

@Composable
fun FootprintsScreen() {
    val viewModel: FootprintsViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val listState = rememberLazyListState()
    var showClearConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is FootprintsEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    val groups = remember(state.entries) { state.entries.toDayGroups() }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "浏览足迹",
            onBack = { navigator.pop() },
            actions = {
                if (state.entries.isNotEmpty()) {
                    SylvieTextLink(
                        text = "清空",
                        onClick = { showClearConfirm = true },
                        color = SylvieColors.danger600,
                        modifier = Modifier.padding(end = 8.dp),
                    )
                }
            },
        )
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.entries.isEmpty() -> LoadingState()
                state.error != null && state.entries.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.entries.isEmpty() -> EmptyState(
                    title = "暂无浏览足迹",
                    description = "浏览过的商品会按日期记录在这里，方便再次查看",
                    actionText = "去逛逛",
                    onAction = { navigator.switchTab(AppTab.HOME) },
                )
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 900.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    groups.forEachIndexed { groupIndex, group ->
                        item(key = "group-${groupIndex}-${group.label}") {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(top = if (groupIndex == 0) 0.dp else 8.dp, bottom = 2.dp, start = 4.dp, end = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(group.label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.textSecondary)
                                Spacer(Modifier.width(6.dp))
                                Text("${group.items.size} 件", fontSize = 11.sp, color = SylvieColors.textMuted)
                            }
                        }
                        items(group.items, key = { "${it.product.id}-${it.viewedAt}" }) { item ->
                            FootprintRow(
                                item = item,
                                busy = state.busy,
                                onClick = { navigator.navigate(ProductDestination(item.product.id)) },
                                onDelete = { viewModel.deleteOne(item.product.id) },
                            )
                        }
                    }
                    item(key = "footer") {
                        LoadMoreFooter(
                            loading = state.loadingMore,
                            hasMore = state.hasMore,
                            onRetry = { viewModel.loadMore() },
                        )
                    }
                }
            }
        }
    }

    LoadMoreEffect(
        listState = listState,
        enabled = !state.loading && !state.loadingMore && state.entries.isNotEmpty() && state.hasMore,
        onLoadMore = { viewModel.loadMore() },
    )

    if (showClearConfirm) {
        ConfirmDialog(
            title = "清空浏览足迹",
            message = "确定清空全部浏览足迹吗？清空后无法恢复。",
            confirmText = "确认清空",
            destructive = true,
            loading = state.busy,
            onConfirm = {
                showClearConfirm = false
                viewModel.clearAll()
            },
            onDismiss = { if (!state.busy) showClearConfirm = false },
        )
    }
}

@Composable
private fun FootprintRow(
    item: FootprintItemUi,
    busy: Boolean,
    onClick: () -> Unit,
    onDelete: () -> Unit,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth().alpha(if (busy) 0.7f else 1f), onClick = onClick) {
        Row(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            SylvieImage(
                url = item.product.mainImage,
                contentDescription = item.product.name,
                modifier = Modifier.size(72.dp).clip(RoundedCornerShape(8.dp)),
                cornerRadius = 8.dp,
            )
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    item.product.name,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.text,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Row(modifier = Modifier.padding(top = 5.dp), verticalAlignment = Alignment.Bottom) {
                    PriceText(item.product.priceMin, size = PriceSize.Small)
                    if (com.sylvie.shop.client.core.money.Money.parseCents(item.product.marketPrice) > com.sylvie.shop.client.core.money.Money.parseCents(item.product.priceMin)) {
                        Spacer(Modifier.width(5.dp))
                        StrikePrice(item.product.marketPrice)
                    }
                }
                Text(
                    "浏览于 ${TimeUtils.formatDateTime(item.viewedAt)}",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 3.dp),
                )
            }
            Spacer(Modifier.width(8.dp))
            SylvieTextLink("删除", onClick = { if (!busy) onDelete() }, color = SylvieColors.danger600)
        }
    }
}

// ==================== 我的优惠券 ====================

@Composable
fun MyCouponsScreen() {
    val viewModel: MyCouponsViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is MyCouponsEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    val tabItems = COUPON_TABS.mapIndexed { index, label ->
        SylvieTabItem(label = label, badge = state.coupons.count { it.status == index }.takeIf { it > 0 })
    }
    val filtered = state.coupons.filter { it.status == state.tabIndex }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "我的优惠券",
            onBack = { navigator.pop() },
            actions = {
                SylvieTextLink(
                    text = "领券中心",
                    onClick = { navigator.navigate(CouponCenterDestination) },
                    modifier = Modifier.padding(end = 8.dp),
                )
            },
        )
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Box(
                modifier = Modifier
                    .widthIn(max = 800.dp)
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            ) {
                SylvieTabs(
                    items = tabItems,
                    selectedIndex = state.tabIndex,
                    onSelect = viewModel::selectTab,
                )
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.coupons.isEmpty() -> LoadingState()
                state.error != null && state.coupons.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                filtered.isEmpty() -> EmptyState(
                    title = if (state.tabIndex == 0) "暂无可用优惠券" else "暂无相关优惠券",
                    description = if (state.tabIndex == 0) "去领券中心看看，领取满减券与新人券" else "切换其他状态查看优惠券",
                    actionText = if (state.tabIndex == 0) "去领券中心" else "查看未使用",
                    onAction = {
                        if (state.tabIndex == 0) navigator.navigate(CouponCenterDestination) else viewModel.selectTab(0)
                    },
                    icon = com.sylvie.shop.client.ui.icons.SylvieIcons.Ticket,
                )
                else -> LazyColumn(
                    modifier = Modifier.widthIn(max = 800.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 2.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(filtered, key = { it.id }) { coupon ->
                        val unused = coupon.status == 0
                        SylvieCouponCard(
                            name = coupon.name,
                            typeLabel = coupon.typeLabel,
                            valueText = coupon.valueText,
                            thresholdText = coupon.thresholdText,
                            scopeText = coupon.scopeText,
                            validText = coupon.validText,
                            disabled = !unused,
                            statusLabel = if (!unused) coupon.statusLabel else null,
                            actionText = if (unused) "去使用" else null,
                            onAction = if (unused) ({ navigator.switchTab(AppTab.HOME) }) else null,
                        )
                    }
                    item(key = "bottom") { Spacer(Modifier.height(12.dp)) }
                }
            }
        }
    }
}
