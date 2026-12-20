package com.sylvie.shop.client.catalog.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.contract.model.FloorRenderDto
import com.sylvie.shop.client.contract.model.HomeAnnouncementDto
import com.sylvie.shop.client.contract.model.HomeBannerDto
import com.sylvie.shop.client.contract.model.NavItemDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.contract.model.TopicRefDto
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AnnouncementDetailDestination
import com.sylvie.shop.client.navigation.LinkOpenResult
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.navigation.ProductListDestination
import com.sylvie.shop.client.navigation.SearchDestination
import com.sylvie.shop.client.navigation.TopicDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.ProductCardSkeleton
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.SkeletonBox
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieProductCard
import com.sylvie.shop.client.ui.components.SylvieSearchEntry
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import kotlinx.coroutines.delay
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun HomeScreen() {
    val viewModel: HomeViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val mode = LocalLayoutMode.current
    val expanded = mode == LayoutMode.Expanded
    val columns = when (mode) {
        LayoutMode.Expanded -> 4
        LayoutMode.Medium -> 3
        LayoutMode.Compact -> 2
    }

    LaunchedEffect(Unit) { viewModel.load() }

    val openLink: (Int, String) -> Unit = { linkType, linkValue ->
        if (navigator.openLink(linkType, linkValue) == LinkOpenResult.COPIED) {
            messenger.show("链接已复制，可在浏览器打开")
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        if (!expanded) {
            Surface(color = SylvieColors.surface, modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(Brush.linearGradient(listOf(SylvieColors.brand500, SylvieColors.brand400))),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text("S", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(10.dp))
                    SylvieSearchEntry(
                        onClick = { navigator.navigate(SearchDestination()) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.floors.isEmpty() -> HomeSkeleton(expanded)
                state.error != null && state.floors.isEmpty() -> ErrorState(
                    message = state.error ?: "首页内容暂时无法加载",
                    onRetry = { viewModel.load() },
                    modifier = Modifier.fillMaxSize(),
                )
                else -> {
                    val floors = remember(state.floors) { state.floors.filter { it.type != 4 && it.type != 4 } }
                    val hasContent = floors.isNotEmpty() || state.recommendations.isNotEmpty()
                    Column(
                        modifier = Modifier
                            .widthIn(max = 1200.dp)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = if (expanded) 16.dp else 10.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        if (state.announcements.isNotEmpty()) {
                            AnnouncementBar(
                                announcements = state.announcements.take(6),
                                onClick = { announcement -> navigator.navigate(AnnouncementDetailDestination(announcement.id)) },
                            )
                        }
                        floors.forEach { floor ->
                            when (floor.type) {
                                0 -> if (floor.banners.isNotEmpty()) {
                                    BannerCarousel(
                                        banners = floor.banners.sortedBy { it.sort },
                                        expanded = expanded,
                                        onClick = { banner -> openLink(banner.linkType, banner.linkValue) },
                                    )
                                }
                                1 -> if (floor.navItems.isNotEmpty()) {
                                    NavGrid(
                                        items = floor.navItems.take(10),
                                        columns = if (expanded) floor.navItems.size.coerceIn(4, 6) else 4,
                                        onClick = { item -> openLink(item.linkType, item.linkValue) },
                                    )
                                }
                                2 -> floor.topic?.let { topic ->
                                    TopicCard(topic = topic, onClick = { navigator.navigate(TopicDestination(topic.code)) })
                                }
                                3 -> if (floor.products.isNotEmpty()) {
                                    val title = floor.title.ifBlank { floor.name.ifBlank { "精选好物" } }
                                    val sort = inferSortFromTitle(title)
                                    SectionHeader(
                                        title = title,
                                        subtitle = floor.subtitle.takeIf { it.isNotBlank() },
                                        actionText = "查看全部",
                                        onAction = {
                                            navigator.navigate(ProductListDestination(sort = sort, title = title))
                                        },
                                    )
                                    ProductGrid(
                                        products = floor.products,
                                        columns = columns,
                                        onClick = { product -> navigator.navigate(ProductDestination(product.id)) },
                                    )
                                }
                            }
                        }
                        if (state.recommendations.isNotEmpty()) {
                            SectionHeader(title = "为你推荐", subtitle = "根据热门与新品精选")
                            ProductGrid(
                                products = state.recommendations,
                                columns = columns,
                                onClick = { product -> navigator.navigate(ProductDestination(product.id)) },
                            )
                        }
                        if (!hasContent) {
                            EmptyState(
                                title = "商品正在上架中",
                                description = "稍后再来看看，或点击下方按钮刷新",
                                actionText = "刷新",
                                onAction = { viewModel.load() },
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun inferSortFromTitle(title: String): String = when {
    title.contains("新品") -> "newest"
    title.contains("热销") || title.contains("热卖") || title.contains("热") -> "sales"
    else -> "default"
}

@Composable
private fun HomeSkeleton(expanded: Boolean) {
    Column(
        modifier = Modifier
            .widthIn(max = 1200.dp)
            .fillMaxWidth()
            .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        SkeletonBox(Modifier.fillMaxWidth().height(180.dp), RoundedCornerShape(14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(4) {
                Column(modifier = Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    SkeletonBox(Modifier.size(46.dp), RoundedCornerShape(14.dp))
                    Spacer(Modifier.height(6.dp))
                    SkeletonBox(Modifier.width(44.dp).height(12.dp))
                }
            }
        }
        repeat(2) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                repeat(if (expanded) 4 else 2) {
                    ProductCardSkeleton(modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun AnnouncementBar(
    announcements: List<HomeAnnouncementDto>,
    onClick: (HomeAnnouncementDto) -> Unit,
) {
    if (announcements.isEmpty()) return
    var index by remember(announcements) { mutableStateOf(0) }
    LaunchedEffect(announcements.size) {
        if (announcements.size > 1) {
            while (true) {
                delay(3600)
                index = (index + 1) % announcements.size
            }
        }
    }
    val current = announcements[index.coerceIn(0, announcements.lastIndex)]
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(SylvieColors.brand50)
            .clickable(role = Role.Button) { onClick(current) }
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(SylvieIcons.Megaphone, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        if (current.isTop) {
            Text("置顶", fontSize = 10.sp, color = SylvieColors.brand600, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(end = 6.dp))
        }
        Text(
            text = current.title.ifBlank { "商城公告" },
            fontSize = 12.sp,
            color = SylvieColors.brand700,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        if (announcements.size > 1) {
            Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                repeat(announcements.size) { dot ->
                    Box(
                        modifier = Modifier
                            .size(if (dot == index) 5.dp else 4.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (dot == index) SylvieColors.brand500 else SylvieColors.brand200),
                    )
                }
            }
        }
    }
}

@Composable
private fun BannerCarousel(
    banners: List<HomeBannerDto>,
    expanded: Boolean,
    onClick: (HomeBannerDto) -> Unit,
) {
    if (banners.isEmpty()) return
    val pagerState = rememberPagerState(pageCount = { banners.size })
    LaunchedEffect(banners.size) {
        if (banners.size > 1) {
            while (true) {
                delay(5000)
                pagerState.animateScrollToPage((pagerState.currentPage + 1) % banners.size)
            }
        }
    }
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(8f / 3f)
            .clip(RoundedCornerShape(14.dp)),
    ) {
        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
            val banner = banners[page]
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Brush.linearGradient(listOf(SylvieColors.brand100, SylvieColors.brand50)))
                    .clickable(role = Role.Button) { onClick(banner) }
                    .pointerHoverIcon(PointerIcon.Hand),
            ) {
                if (banner.imageUrl.isNotBlank()) {
                    SylvieImage(
                        url = banner.imageUrl,
                        contentDescription = banner.title,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop,
                        backgroundColor = Color.Transparent,
                    )
                } else {
                    Column(
                        modifier = Modifier.align(Alignment.CenterStart).padding(horizontal = 24.dp),
                    ) {
                        Text(banner.title.ifBlank { "Sylvie 精选" }, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = SylvieColors.brand700)
                        Text("品质好物 · 限时优惠", fontSize = 12.sp, color = SylvieColors.brand600, modifier = Modifier.padding(top = 6.dp))
                    }
                }
            }
        }
        if (banners.size > 1) {
            Row(
                modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                repeat(banners.size) { index ->
                    val selected = index == pagerState.currentPage
                    Box(
                        modifier = Modifier
                            .width(if (selected) 16.dp else 6.dp)
                            .height(6.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (selected) Color.White else Color.White.copy(alpha = 0.55f)),
                    )
                }
            }
        }
    }
}

@Composable
private fun NavGrid(
    items: List<NavItemDto>,
    columns: Int,
    onClick: (NavItemDto) -> Unit,
) {
    val rows = items.chunked(columns)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        rows.forEachIndexed { rowIndex, rowItems ->
            val incompleteLastRow = rowItems.size < columns && rowIndex == rows.lastIndex
            val remainder = columns - rowItems.size
            Row(modifier = Modifier.fillMaxWidth()) {
                if (incompleteLastRow) Spacer(Modifier.weight(remainder / 2f))
                rowItems.forEach { item ->
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable(role = Role.Button) { onClick(item) }
                            .pointerHoverIcon(PointerIcon.Hand)
                            .padding(vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(SylvieColors.brand50),
                            contentAlignment = Alignment.Center,
                        ) {
                            val icon = item.icon
                            if (icon.startsWith("http://") || icon.startsWith("https://") || icon.startsWith("/")) {
                                SylvieImage(
                                    url = icon,
                                    contentDescription = item.title,
                                    modifier = Modifier.size(30.dp),
                                    contentScale = ContentScale.Fit,
                                    cornerRadius = 8.dp,
                                    backgroundColor = Color.Transparent,
                                )
                            } else {
                                Icon(SylvieIcons.Category, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(22.dp))
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = item.title,
                            fontSize = 12.sp,
                            color = SylvieColors.textSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (incompleteLastRow) {
                    Spacer(Modifier.weight(remainder / 2f))
                } else {
                    repeat(remainder) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun TopicCard(topic: TopicRefDto, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = SylvieColors.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, SylvieColors.border),
        modifier = Modifier.fillMaxWidth().pointerHoverIcon(PointerIcon.Hand),
    ) {
        Row(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            SylvieImage(
                url = topic.image,
                contentDescription = topic.title,
                modifier = Modifier.width(112.dp).height(68.dp).clip(RoundedCornerShape(9.dp)),
                cornerRadius = 9.dp,
            )
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(topic.title.ifBlank { "精选专题" }, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (topic.subtitle.isNotBlank()) {
                    Text(topic.subtitle, fontSize = 12.sp, color = SylvieColors.textMuted, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp))
                }
                Text("进入专题 ›", fontSize = 12.sp, color = SylvieColors.brand600, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 6.dp))
            }
        }
    }
}

@Composable
fun ProductGrid(
    products: List<ProductCardDto>,
    columns: Int,
    onClick: (ProductCardDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        products.chunked(columns).forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { product ->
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
                        modifier = Modifier.weight(1f),
                        onClick = { onClick(product) },
                    )
                }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}
