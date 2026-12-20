package com.sylvie.shop.client.catalog.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.catalog.domain.formatGoodRate
import com.sylvie.shop.client.contract.model.AnswerDto
import com.sylvie.shop.client.contract.model.QuestionDto
import com.sylvie.shop.client.contract.model.ReviewDto
import com.sylvie.shop.client.contract.model.ReviewSummaryDto
import com.sylvie.shop.client.core.time.TimeUtils
import kotlinx.datetime.Instant
import kotlin.time.Duration.Companion.days
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.ImagePreviewDialog
import com.sylvie.shop.client.ui.components.ImageThumbGrid
import com.sylvie.shop.client.ui.components.ImageUploadGrid
import com.sylvie.shop.client.ui.components.LoadMoreEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SylvieAvatar
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTabItem
import com.sylvie.shop.client.ui.components.SylvieTabs
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.media.rememberImagePicker
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

private data class ReviewFilterOption(val label: String, val rating: Int?, val hasImage: Boolean)

private val REVIEW_FILTERS = listOf(
    ReviewFilterOption("全部", null, false),
    ReviewFilterOption("有图", null, true),
    ReviewFilterOption("5星", 5, false),
    ReviewFilterOption("4星", 4, false),
    ReviewFilterOption("3星", 3, false),
    ReviewFilterOption("2星", 2, false),
    ReviewFilterOption("1星", 1, false),
)

@Composable
fun RatingStars(rating: Int, size: Dp = 14.dp, modifier: Modifier = Modifier) {
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        repeat(5) { index ->
            Icon(
                imageVector = Icons.Default.Star,
                contentDescription = null,
                tint = if (index < rating) SylvieColors.brand500 else SylvieColors.ink200,
                modifier = Modifier.size(size),
            )
        }
    }
}

// ==================== 商品评价 ====================

@Composable
fun ProductReviewsScreen(productId: Long) {
    val viewModel: ReviewsViewModel = koinViewModel(
        key = "reviews-$productId",
        parameters = { parametersOf(productId) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val listState = rememberLazyListState()
    var previewImage by remember { mutableStateOf<String?>(null) }
    val pickAppendImage = rememberImagePicker { picked -> viewModel.addAppendImage(picked) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is ReviewsEvent.ShowMessage -> messenger.show(event.message)
                ReviewsEvent.RequireLogin -> navigator.navigate(LoginDestination())
            }
        }
    }

    val filterIndex = REVIEW_FILTERS.indexOfFirst { it.rating == state.rating && it.hasImage == state.hasImage }.coerceAtLeast(0)

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "商品评价", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.reviews.isEmpty() -> LoadingState()
                state.error != null && state.reviews.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 840.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    state.summary?.let { summary ->
                        item(key = "summary") { ReviewSummaryCard(summary) }
                    }
                    item(key = "filters") {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
                                SylvieTabs(
                                    items = REVIEW_FILTERS.map { SylvieTabItem(it.label) },
                                    selectedIndex = filterIndex,
                                    onSelect = { index ->
                                        val option = REVIEW_FILTERS[index]
                                        viewModel.selectFilter(option.rating, option.hasImage)
                                    },
                                    scrollable = false,
                                )
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    "共 ${state.total} 条评价",
                                    fontSize = 12.sp,
                                    color = SylvieColors.textMuted,
                                    modifier = Modifier.weight(1f),
                                )
                                SylvieTextLink(
                                    text = if (state.sort == "newest") "排序：最新" else "排序：有图优先",
                                    onClick = viewModel::toggleSort,
                                    color = SylvieColors.textSecondary,
                                )
                            }
                        }
                    }
                    if (state.reviews.isEmpty()) {
                        item(key = "empty") {
                            EmptyState(
                                title = "暂无评价",
                                description = if (state.rating != null || state.hasImage) "当前筛选条件下暂无评价" else "购买并完成订单后即可发表评价",
                                actionText = if (state.rating != null || state.hasImage) "查看全部评价" else null,
                                onAction = if (state.rating != null || state.hasImage) {
                                    { viewModel.selectFilter(null, false) }
                                } else null,
                            )
                        }
                    } else {
                        items(state.reviews, key = { it.id }) { review ->
                            ReviewCard(
                                review = review,
                                liking = review.id in state.likingIds,
                                onLike = { viewModel.toggleLike(review) },
                                onAppend = { viewModel.openAppend(review) },
                                onPreview = { previewImage = it },
                            )
                        }
                        item(key = "footer") {
                            LoadMoreFooter(
                                loading = state.loadingMore,
                                hasMore = state.reviews.size.toLong() < state.total,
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
        enabled = !state.loading && !state.loadingMore && state.reviews.isNotEmpty() && state.reviews.size.toLong() < state.total,
        onLoadMore = { viewModel.loadMore() },
    )

    state.appendTarget?.let { target ->
        SylvieModalSheet(title = "追加评价", onDismiss = { viewModel.closeAppend() }) {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SylvieColors.surfaceMuted)
                        .padding(10.dp),
                ) {
                    Text("原评价", fontSize = 11.sp, color = SylvieColors.textMuted)
                    Text(
                        target.content.ifBlank { "（无文字内容）" },
                        fontSize = 13.sp,
                        color = SylvieColors.textSecondary,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                SylvieTextField(
                    value = state.appendContent,
                    onValueChange = viewModel::setAppendContent,
                    label = "追评内容 *",
                    placeholder = "使用一段时间后的感受，或补充说明（必填，最多 500 字）",
                    singleLine = false,
                    minLines = 4,
                    maxLines = 6,
                    supportingText = "${state.appendContent.length}/${ReviewsViewModel.CONTENT_MAX}",
                )
                Column {
                    Text("追评图片（选填，最多 9 张）", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                    Spacer(Modifier.height(8.dp))
                    ImageUploadGrid(
                        images = state.appendImages,
                        maxCount = ReviewsViewModel.IMAGE_MAX,
                        uploading = state.appendUploading,
                        onAdd = pickAppendImage,
                        onRemove = viewModel::removeAppendImage,
                        onPreview = { previewImage = it },
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    SylvieButton(
                        text = "取消",
                        onClick = viewModel::closeAppend,
                        enabled = !state.appendSubmitting && !state.appendUploading,
                        variant = SylvieButtonVariant.Outline,
                        modifier = Modifier.weight(1f),
                    )
                    SylvieButton(
                        text = "发布追评",
                        onClick = viewModel::submitAppend,
                        enabled = !state.appendSubmitting && !state.appendUploading,
                        loading = state.appendSubmitting,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }

    previewImage?.let { ImagePreviewDialog(url = it, onDismiss = { previewImage = null }) }
}

@Composable
private fun ReviewSummaryCard(summary: ReviewSummaryDto) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.widthIn(min = 92.dp).padding(end = 8.dp)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(formatGoodRate(summary.goodRate), fontSize = 26.sp, fontWeight = FontWeight.Bold, color = SylvieColors.brand600)
                        Text("好评", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(bottom = 4.dp, start = 2.dp))
                    }
                    Text("共 ${summary.reviewCount} 条评价", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    (5 downTo 1).forEach { star ->
                        val count = summary.ratingCounts[star.toString()] ?: 0
                        val fraction = if (summary.reviewCount > 0) count.toFloat() / summary.reviewCount else 0f
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("$star 星", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.width(30.dp))
                            Box(
                                modifier = Modifier.weight(1f).height(6.dp).clip(RoundedCornerShape(999.dp)).background(SylvieColors.ink100),
                            ) {
                                if (fraction > 0f) {
                                    Box(
                                        modifier = Modifier.fillMaxWidth(fraction.coerceIn(0f, 1f)).height(6.dp).clip(RoundedCornerShape(999.dp)).background(SylvieColors.brand400),
                                    )
                                }
                            }
                            Text(count.toString(), fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.width(34.dp).padding(start = 6.dp))
                        }
                    }
                }
            }
            if (summary.withImageCount > 0) {
                Spacer(Modifier.height(8.dp))
                SylvieTag("有图评价 ${summary.withImageCount} 条", TagTone.Info, small = true)
            }
        }
    }
}

@Composable
private fun ReviewCard(
    review: ReviewDto,
    liking: Boolean,
    onLike: () -> Unit,
    onAppend: () -> Unit,
    onPreview: (String) -> Unit,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SylvieAvatar(
                    url = review.userAvatar.takeIf { !review.isAnonymous } ?: "",
                    name = review.userNickname,
                    size = 36.dp,
                )
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        review.userNickname.ifBlank { "匿名用户" },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = SylvieColors.text,
                    )
                    Text(
                        listOf(review.skuName.takeIf { it.isNotBlank() }, TimeUtils.formatDateTime(review.createdAt))
                            .filterNotNull().joinToString(" · "),
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                RatingStars(review.rating)
            }
            if (review.content.isNotBlank()) {
                Text(
                    review.content,
                    fontSize = 14.sp,
                    lineHeight = 22.sp,
                    color = SylvieColors.text,
                    modifier = Modifier.padding(top = 10.dp),
                )
            }
            if (review.images.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                ImageThumbGrid(images = review.images, onPreview = onPreview)
            }
            if (review.appendContent.isNotBlank() || review.appendImages.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SylvieColors.surfaceMuted)
                        .padding(10.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        SylvieTag("追评", TagTone.Neutral, small = true)
                        if (review.appendAt != null) {
                            Spacer(Modifier.width(6.dp))
                            Text(TimeUtils.formatDateTime(review.appendAt), fontSize = 11.sp, color = SylvieColors.textMuted)
                        }
                    }
                    if (review.appendContent.isNotBlank()) {
                        Text(
                            review.appendContent,
                            fontSize = 13.sp,
                            lineHeight = 20.sp,
                            color = SylvieColors.textSecondary,
                            modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                    if (review.appendImages.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        ImageThumbGrid(images = review.appendImages, onPreview = onPreview, cellSize = 68.dp)
                    }
                }
            }
            if (review.merchantReply.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SylvieColors.brand50)
                        .padding(10.dp),
                ) {
                    Text("商家回复", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = SylvieColors.brand700)
                    Text(
                        review.merchantReply,
                        fontSize = 13.sp,
                        lineHeight = 20.sp,
                        color = SylvieColors.brand700,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                // 发布时间已在上方昵称下方展示，这里仅保留占位以让点赞/追评右对齐
                Spacer(Modifier.weight(1f))
                if (review.liked) {
                    Text(
                        "已赞 ${"${review.likeCount}".takeIf { review.likeCount > 0 } ?: ""}".trim(),
                        fontSize = 12.sp,
                        color = SylvieColors.brand600,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier
                            .clickable(enabled = !liking, role = Role.Button, onClick = onLike)
                            .pointerHoverIcon(PointerIcon.Hand)
                            .padding(horizontal = 6.dp, vertical = 4.dp),
                    )
                } else {
                    SylvieTextLink(
                        text = if (review.likeCount > 0) "赞 ${review.likeCount}" else "赞",
                        onClick = { if (!liking) onLike() },
                        color = SylvieColors.textSecondary,
                    )
                }
                Spacer(Modifier.width(8.dp))
                if (review.mine == true && review.appendContent.isBlank() && canAppendByTime(review.createdAt)) {
                    SylvieTextLink(text = "追评", onClick = onAppend, color = SylvieColors.textSecondary)
                } else if (review.appendContent.isNotBlank()) {
                    Text("已追评", fontSize = 12.sp, color = SylvieColors.ink400, modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp))
                }
            }
        }
    }
}

// ==================== 商品问答 ====================

@Composable
fun ProductQuestionsScreen(productId: Long) {
    val viewModel: QuestionsViewModel = koinViewModel(
        key = "questions-$productId",
        parameters = { parametersOf(productId) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val listState = rememberLazyListState()

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is QuestionsEvent.ShowMessage -> messenger.show(event.message)
                QuestionsEvent.RequireLogin -> navigator.navigate(LoginDestination())
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "商品问答",
            onBack = { navigator.pop() },
            actions = {
                SylvieTextLink("我要提问", onClick = viewModel::openAsk, modifier = Modifier.padding(end = 8.dp))
            },
        )
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.questions.isEmpty() -> LoadingState()
                state.error != null && state.questions.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.questions.isEmpty() -> EmptyState(
                    title = "暂无问答",
                    description = "对商品有疑问？来提出第一个问题吧",
                    actionText = "我要提问",
                    onAction = viewModel::openAsk,
                )
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 840.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item(key = "header") {
                        Text(
                            "商品问答由已购买或了解商品的用户回答，审核通过后展示",
                            fontSize = 11.sp,
                            color = SylvieColors.textMuted,
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
                        )
                    }
                    items(state.questions, key = { it.id }) { question ->
                        QuestionCard(question = question, onAnswer = { viewModel.openAnswer(question) })
                    }
                    item(key = "footer") {
                        LoadMoreFooter(
                            loading = state.loadingMore,
                            hasMore = state.questions.size.toLong() < state.total,
                            onRetry = { viewModel.loadMore() },
                        )
                    }
                }
            }
        }
    }

    LoadMoreEffect(
        listState = listState,
        enabled = !state.loading && !state.loadingMore && state.questions.isNotEmpty() && state.questions.size.toLong() < state.total,
        onLoadMore = { viewModel.loadMore() },
    )

    if (state.showAskSheet) {
        SylvieModalSheet(title = "我要提问", onDismiss = { viewModel.closeAsk() }) {
            Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SylvieTextField(
                    value = state.askContent,
                    onValueChange = viewModel::setAskContent,
                    label = "问题描述",
                    placeholder = "请描述你想了解的商品问题（最多 200 字）",
                    singleLine = false,
                    minLines = 4,
                    maxLines = 6,
                    supportingText = "${state.askContent.length}/${QuestionsViewModel.ASK_MAX}",
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { viewModel.setAskAnonymous(!state.askAnonymous) }
                        .pointerHoverIcon(PointerIcon.Hand)
                        .padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SylvieCheckbox(checked = state.askAnonymous, onCheckedChange = { viewModel.setAskAnonymous(it) })
                    Spacer(Modifier.width(8.dp))
                    Text("匿名提问", fontSize = 13.sp, color = SylvieColors.textSecondary)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    SylvieButton(
                        text = "取消",
                        onClick = viewModel::closeAsk,
                        enabled = !state.askSubmitting,
                        variant = SylvieButtonVariant.Outline,
                        modifier = Modifier.weight(1f),
                    )
                    SylvieButton(
                        text = "提交问题",
                        onClick = viewModel::submitAsk,
                        enabled = !state.askSubmitting,
                        loading = state.askSubmitting,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }

    state.answerTarget?.let { target ->
        SylvieModalSheet(title = "回答问题", onDismiss = { viewModel.closeAnswer() }) {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SylvieColors.surfaceMuted)
                        .padding(10.dp),
                ) {
                    Text("问题", fontSize = 11.sp, color = SylvieColors.textMuted)
                    Text(target.content, fontSize = 13.sp, lineHeight = 20.sp, color = SylvieColors.text, modifier = Modifier.padding(top = 4.dp))
                }
                SylvieTextField(
                    value = state.answerContent,
                    onValueChange = viewModel::setAnswerContent,
                    label = "回答内容",
                    placeholder = "分享你的了解或使用经验（最多 500 字）",
                    singleLine = false,
                    minLines = 4,
                    maxLines = 6,
                    supportingText = "${state.answerContent.length}/${QuestionsViewModel.ANSWER_MAX}",
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    SylvieButton(
                        text = "取消",
                        onClick = viewModel::closeAnswer,
                        enabled = !state.answerSubmitting,
                        variant = SylvieButtonVariant.Outline,
                        modifier = Modifier.weight(1f),
                    )
                    SylvieButton(
                        text = "提交回答",
                        onClick = viewModel::submitAnswer,
                        enabled = !state.answerSubmitting,
                        loading = state.answerSubmitting,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}

@Composable
private fun QuestionCard(question: QuestionDto, onAnswer: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                SylvieTag("问", TagTone.Brand, small = true)
                Spacer(Modifier.width(8.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(question.content, fontSize = 14.sp, lineHeight = 21.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    Text(
                        listOf(
                            question.userNickname.ifBlank { "匿名用户" },
                            TimeUtils.formatDateTime(question.createdAt),
                            "${question.answerCount} 个回答",
                        ).joinToString(" · "),
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
            if (question.answers.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                SylvieDivider()
                Spacer(Modifier.height(10.dp))
                question.answers.forEachIndexed { index, answer ->
                    AnswerRow(answer)
                    if (index != question.answers.lastIndex) Spacer(Modifier.height(8.dp))
                }
            } else {
                Text("暂无回答", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 10.dp))
            }
            Spacer(Modifier.height(8.dp))
            Row {
                Spacer(Modifier.weight(1f))
                SylvieTextLink("我要回答", onClick = onAnswer, color = SylvieColors.textSecondary)
            }
        }
    }
}

@Composable
private fun AnswerRow(answer: AnswerDto) {
    Row(verticalAlignment = Alignment.Top) {
        SylvieTag("答", if (answer.isMerchant) TagTone.Danger else TagTone.Neutral, small = true)
        Spacer(Modifier.width(8.dp))
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    answer.userNickname.ifBlank { if (answer.isMerchant) "商家" else "用户" },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.textSecondary,
                )
                if (answer.isMerchant) {
                    Spacer(Modifier.width(5.dp))
                    SylvieTag("商家", TagTone.Danger, small = true)
                }
                Spacer(Modifier.width(6.dp))
                Text(TimeUtils.formatDateTime(answer.createdAt), fontSize = 11.sp, color = SylvieColors.textMuted)
            }
            Text(
                answer.content,
                fontSize = 13.sp,
                lineHeight = 20.sp,
                color = SylvieColors.text,
                modifier = Modifier.padding(top = 3.dp),
            )
        }
    }
}

/** 与后端追评规则保持一致：仅 30 天内的评价可追评。 */
private fun canAppendByTime(createdAt: String?, now: Instant = TimeUtils.now()): Boolean {
    val created = TimeUtils.parse(createdAt) ?: return true
    return now - created < ReviewsViewModel.APPEND_WINDOW_DAYS.days
}
