package com.sylvie.shop.client.content.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.content.domain.ContentLabels
import com.sylvie.shop.client.contract.model.AnnouncementDto
import com.sylvie.shop.client.contract.model.ArticleListDto
import com.sylvie.shop.client.contract.model.FloorRenderDto
import com.sylvie.shop.client.contract.model.HomeBannerDto
import com.sylvie.shop.client.contract.model.NavItemDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.contract.model.TopicResponse
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AnnouncementDetailDestination
import com.sylvie.shop.client.navigation.HelpArticleDestination
import com.sylvie.shop.client.navigation.LinkOpenResult
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.navigation.ProductListDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.HtmlContent
import com.sylvie.shop.client.ui.components.HtmlUtils
import com.sylvie.shop.client.ui.components.LoadMoreEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieProductCard
import com.sylvie.shop.client.ui.components.SylvieSearchBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import kotlinx.coroutines.delay
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

// ==================== 公告列表 ====================

@Composable
fun AnnouncementsScreen() {
    val viewModel: AnnouncementsViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current

    LaunchedEffect(Unit) { viewModel.load() }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "商城公告", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.items.isEmpty() -> LoadingState()
                state.error != null && state.items.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.items.isEmpty() -> EmptyState(title = "暂无公告", description = "商城活动与规则变更会在这里发布", icon = SylvieIcons.Megaphone)
                else -> LazyColumn(
                    modifier = Modifier.widthIn(max = 840.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.items, key = { it.id }) { announcement ->
                        AnnouncementCard(announcement = announcement, onClick = {
                            navigator.navigate(AnnouncementDetailDestination(announcement.id))
                        })
                    }
                }
            }
        }
    }
}

@Composable
private fun AnnouncementCard(announcement: AnnouncementDto, onClick: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (announcement.isTop) {
                    SylvieTag("置顶", TagTone.Brand, small = true)
                    Spacer(Modifier.width(6.dp))
                }
                Text(
                    text = announcement.title,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = SylvieColors.text,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
            }
            val summary = HtmlUtils.plainText(announcement.content, 90)
            if (summary.isNotBlank()) {
                Text(
                    summary,
                    fontSize = 13.sp,
                    lineHeight = 20.sp,
                    color = SylvieColors.textSecondary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
            Row(modifier = Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(ContentLabels.announcementDate(announcement), fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.weight(1f))
                Text("查看详情 ›", fontSize = 12.sp, color = SylvieColors.brand600, fontWeight = FontWeight.Medium)
            }
        }
    }
}

// ==================== 公告详情 ====================

@Composable
fun AnnouncementDetailScreen(announcementId: Long) {
    val viewModel: AnnouncementDetailViewModel = koinViewModel(
        key = "announcement-$announcementId",
        parameters = { parametersOf(announcementId) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    LaunchedEffect(Unit) { viewModel.load() }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "公告详情", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val item = state.item
            when {
                state.loading && item == null -> LoadingState()
                state.notFound -> EmptyState(
                    title = "公告不存在",
                    description = "公告可能已下线或被删除",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                )
                item == null -> ErrorState(state.error ?: "加载失败", onRetry = { viewModel.load() })
                else -> Column(
                    modifier = Modifier
                        .widthIn(max = 800.dp)
                        .fillMaxWidth()
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 14.dp),
                ) {
                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(18.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (item.isTop) {
                                    SylvieTag("置顶", TagTone.Brand, small = true)
                                    Spacer(Modifier.width(6.dp))
                                }
                                Text(
                                    TimeUtils.formatDateTime(item.startAt ?: item.createdAt),
                                    fontSize = 11.sp,
                                    color = SylvieColors.textMuted,
                                )
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(item.title, fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                            Spacer(Modifier.height(12.dp))
                            HtmlContent(html = item.content, emptyText = "暂无公告内容")
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
}

// ==================== 帮助中心 ====================

@Composable
fun HelpScreen() {
    val viewModel: HelpViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val listState = rememberLazyListState()

    LaunchedEffect(Unit) { viewModel.onEnter() }

    Box(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle), contentAlignment = Alignment.TopCenter) {
        Column(
            modifier = Modifier
                .widthIn(max = 900.dp)
                .fillMaxWidth()
                .fillMaxSize()
                .padding(horizontal = if (expanded) 20.dp else 0.dp),
        ) {
            SylviePageTopBar(title = "帮助中心", onBack = { navigator.pop() })
            Surface(color = SylvieColors.surface, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
                    SylvieSearchBar(
                        value = state.keyword,
                        onValueChange = viewModel::setKeyword,
                        placeholder = "搜索帮助文章标题",
                        onSearch = { viewModel.searchNow() },
                        onClear = { viewModel.setKeyword("") },
                    )
                }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                HelpCategoryChip(label = "全部", selected = state.selectedCategoryId == null) { viewModel.selectCategory(null) }
                state.categories.forEach { category ->
                    HelpCategoryChip(label = category.name, selected = state.selectedCategoryId == category.id) {
                        viewModel.selectCategory(category.id)
                    }
                }
            }
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when {
                    state.loading && state.articles.isEmpty() -> LoadingState()
                    state.error != null && state.articles.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.searchNow() })
                    state.articles.isEmpty() -> {
                        val filtered = state.selectedCategoryId != null || state.keyword.isNotBlank()
                        EmptyState(
                            title = "没有找到相关文章",
                            description = if (filtered) "换个关键词或分类试试" else "帮助内容正在完善中",
                            actionText = if (filtered) "重置筛选" else null,
                            onAction = if (filtered) ({ viewModel.clearFilters() }) else null,
                        )
                    }
                    else -> LazyColumn(
                        state = listState,
                        modifier = Modifier.fillMaxWidth().fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        items(state.articles, key = { it.id }) { article ->
                            HelpArticleCard(article = article, onClick = {
                                navigator.navigate(HelpArticleDestination(article.id))
                            })
                        }
                        item(key = "footer") {
                            LoadMoreFooter(
                                loading = state.loadingMore,
                                hasMore = state.articles.size.toLong() < state.total,
                                error = state.loadMoreError,
                                onRetry = { viewModel.retryLoadMore() },
                            )
                        }
                    }
                }
            }
        }
    }

    LoadMoreEffect(
        listState = listState,
        enabled = !state.loading && !state.loadingMore && state.loadMoreError == null && state.articles.isNotEmpty() && state.articles.size.toLong() < state.total,
        onLoadMore = { viewModel.loadMore() },
    )
}

@Composable
private fun HelpCategoryChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(999.dp),
        color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
        contentColor = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
        modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
    ) {
        Text(
            label,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
        )
    }
}

@Composable
private fun HelpArticleCard(article: ArticleListDto, onClick: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Row(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (article.coverUrl.isNotBlank()) {
                SylvieImage(
                    url = article.coverUrl,
                    contentDescription = article.title,
                    modifier = Modifier.size(width = 92.dp, height = 68.dp).clip(RoundedCornerShape(8.dp)),
                    cornerRadius = 8.dp,
                )
                Spacer(Modifier.width(10.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    article.title,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.text,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (article.summary.isNotBlank()) {
                    Text(
                        article.summary,
                        fontSize = 12.sp,
                        lineHeight = 18.sp,
                        color = SylvieColors.textSecondary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                Row(modifier = Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (article.categoryName.isNotBlank()) {
                        SylvieTag(article.categoryName, TagTone.Neutral, small = true)
                        Spacer(Modifier.width(6.dp))
                    }
                    Text(
                        listOfNotNull(
                            article.publishedAt?.let { TimeUtils.formatDate(it) },
                            "阅读 ${article.viewCount}",
                        ).joinToString(" · "),
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                    )
                }
            }
        }
    }
}

// ==================== 帮助文章详情 ====================

@Composable
fun HelpArticleScreen(articleId: Long) {
    val viewModel: ArticleDetailViewModel = koinViewModel(
        key = "article-$articleId",
        parameters = { parametersOf(articleId) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    LaunchedEffect(Unit) { viewModel.load() }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "帮助文章", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val article = state.article
            when {
                state.loading && article == null -> LoadingState()
                state.notFound -> EmptyState(
                    title = "文章不存在或已下线",
                    actionText = "返回帮助中心",
                    onAction = { navigator.pop() },
                )
                article == null -> ErrorState(state.error ?: "加载失败", onRetry = { viewModel.load() })
                else -> Column(
                    modifier = Modifier
                        .widthIn(max = 800.dp)
                        .fillMaxWidth()
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 14.dp),
                ) {
                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(18.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (article.categoryName.isNotBlank()) {
                                    SylvieTag(article.categoryName, TagTone.Brand, small = true)
                                    Spacer(Modifier.width(8.dp))
                                }
                                Text(
                                    listOfNotNull(
                                        article.publishedAt?.let { TimeUtils.formatDate(it) },
                                        "阅读 ${article.viewCount}",
                                    ).joinToString(" · "),
                                    fontSize = 11.sp,
                                    color = SylvieColors.textMuted,
                                )
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(article.title, fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                            if (article.coverUrl.isNotBlank()) {
                                Spacer(Modifier.height(12.dp))
                                SylvieImage(
                                    url = article.coverUrl,
                                    contentDescription = article.title,
                                    modifier = Modifier.fillMaxWidth().aspectRatio(2.4f),
                                    contentScale = ContentScale.Crop,
                                    cornerRadius = 10.dp,
                                )
                            }
                            Spacer(Modifier.height(14.dp))
                            HtmlContent(html = article.content, emptyText = "暂无文章内容")
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
}

// ==================== 专题页 ====================

@Composable
fun TopicScreen(code: String) {
    val viewModel: TopicViewModel = koinViewModel(
        key = "topic-$code",
        parameters = { parametersOf(code) },
    )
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
        SylviePageTopBar(title = "专题详情", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val topic = state.topic
            when {
                state.loading && topic == null -> LoadingState()
                state.notFound -> EmptyState(
                    title = "专题不存在或已下线",
                    description = "去看看其他精选专题吧",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                )
                topic == null -> ErrorState(state.error ?: "加载失败", onRetry = { viewModel.load() })
                else -> TopicContent(
                    topic = topic,
                    expanded = expanded,
                    columns = columns,
                    openLink = openLink,
                    onProduct = { navigator.navigate(ProductDestination(it.id)) },
                    onAnnouncement = { navigator.navigate(AnnouncementDetailDestination(it.id)) },
                    onSeeMore = { title -> navigator.navigate(ProductListDestination(title = title)) },
                )
            }
        }
    }
}

@Composable
private fun TopicContent(
    topic: TopicResponse,
    expanded: Boolean,
    columns: Int,
    openLink: (Int, String) -> Unit,
    onProduct: (ProductCardDto) -> Unit,
    onAnnouncement: (AnnouncementDto) -> Unit,
    onSeeMore: (String) -> Unit,
) {
    val floors = remember(topic.floors) { topic.floors.sortedBy { it.sort }.filter { it.type != 2 } }
    Column(
        modifier = Modifier
            .widthIn(max = 1100.dp)
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = if (expanded) 16.dp else 10.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(if (expanded) 3.2f else 2.3f)
                .clip(RoundedCornerShape(14.dp))
                .background(Brush.linearGradient(listOf(SylvieColors.brand100, SylvieColors.brand50))),
        ) {
            if (topic.coverUrl.isNotBlank()) {
                SylvieImage(
                    url = topic.coverUrl,
                    contentDescription = topic.title,
                    modifier = Modifier.fillMaxSize(),
                    contentScale = ContentScale.Crop,
                    cornerRadius = 14.dp,
                )
            } else {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(topic.title, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = SylvieColors.brand700)
                        if (topic.shareDesc.isNotBlank()) {
                            Text(topic.shareDesc, fontSize = 12.sp, color = SylvieColors.brand600, modifier = Modifier.padding(top = 6.dp))
                        }
                    }
                }
            }
        }
        Column {
            Text(topic.title.ifBlank { "精选专题" }, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
            if (topic.shareDesc.isNotBlank()) {
                Text(topic.shareDesc, fontSize = 13.sp, lineHeight = 20.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(top = 5.dp))
            }
        }

        floors.forEach { floor ->
            when (floor.type) {
                0 -> if (floor.banners.isNotEmpty()) {
                    TopicBannerCarousel(
                        banners = floor.banners.sortedBy { it.sort },
                        expanded = expanded,
                        onClick = { banner -> openLink(banner.linkType, banner.linkValue) },
                    )
                }
                1 -> if (floor.navItems.isNotEmpty()) {
                    TopicNavGrid(
                        items = floor.navItems.take(10),
                        columns = if (expanded) floor.navItems.size.coerceIn(4, 6) else 4,
                        onClick = { item -> openLink(item.linkType, item.linkValue) },
                    )
                }
                3 -> if (floor.products.isNotEmpty()) {
                    val title = floor.title.ifBlank { floor.name.ifBlank { "精选好物" } }
                    SectionHeader(
                        title = title,
                        subtitle = floor.subtitle.takeIf { it.isNotBlank() },
                        actionText = "查看更多",
                        onAction = { onSeeMore(title) },
                    )
                    TopicProductGrid(products = floor.products, columns = columns, onClick = onProduct)
                }
                4 -> if (floor.announcements.isNotEmpty()) {
                    TopicAnnouncements(announcements = floor.announcements, onClick = onAnnouncement)
                }
            }
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun TopicBannerCarousel(
    banners: List<HomeBannerDto>,
    expanded: Boolean,
    onClick: (HomeBannerDto) -> Unit,
) {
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
                    .background(SylvieColors.brand50)
                    .clickable { onClick(banner) }
                    .pointerHoverIcon(PointerIcon.Hand),
            ) {
                if (banner.imageUrl.isNotBlank()) {
                    SylvieImage(
                        url = banner.imageUrl,
                        contentDescription = banner.title,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop,
                    )
                } else {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Text(banner.title.ifBlank { "Sylvie 精选" }, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.brand700)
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
private fun TopicNavGrid(items: List<NavItemDto>, columns: Int, onClick: (NavItemDto) -> Unit) {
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
                            .clickable { onClick(item) }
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
                        Text(item.title, fontSize = 12.sp, color = SylvieColors.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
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
private fun TopicProductGrid(products: List<ProductCardDto>, columns: Int, onClick: (ProductCardDto) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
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

@Composable
private fun TopicAnnouncements(announcements: List<com.sylvie.shop.client.contract.model.HomeAnnouncementDto>, onClick: (AnnouncementDto) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        announcements.forEach { item ->
            SylvieCard(
                modifier = Modifier.fillMaxWidth(),
                onClick = {
                    onClick(
                        AnnouncementDto(
                            id = item.id,
                            title = item.title,
                            content = item.content,
                            isTop = item.isTop,
                            startAt = item.startAt,
                            endAt = item.endAt,
                            status = 1,
                            createdAt = item.startAt.orEmpty(),
                        ),
                    )
                },
            ) {
                Row(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(SylvieIcons.Megaphone, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(item.title.ifBlank { "商城公告" }, fontSize = 13.sp, color = SylvieColors.text, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(16.dp))
                }
            }
        }
    }
}
