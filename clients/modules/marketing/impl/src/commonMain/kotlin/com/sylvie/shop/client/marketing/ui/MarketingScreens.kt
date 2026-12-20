package com.sylvie.shop.client.marketing.ui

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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.contract.model.ActivityDto
import com.sylvie.shop.client.contract.model.ActivityItemDto
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.marketing.domain.ActivityRules
import com.sylvie.shop.client.marketing.domain.ActivityTimeState
import com.sylvie.shop.client.marketing.domain.MarketingLabels
import com.sylvie.shop.client.navigation.ActivityDetailDestination
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.CountdownText
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.StrikePrice
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCouponCard
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTabItem
import com.sylvie.shop.client.ui.components.SylvieTabs
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import kotlinx.coroutines.delay
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

private val COUPON_FILTER_TABS: List<Pair<String, Int?>> = listOf(
    "全部" to null,
    "满减券" to 0,
    "折扣券" to 1,
    "新人券" to 2,
)

private val ACTIVITY_TYPE_TABS: List<Pair<String, Int?>> = listOf(
    "全部" to null,
    "限时折扣" to 0,
    "满减活动" to 1,
    "满赠活动" to 2,
    "限时秒杀" to 3,
    "新人专享" to 4,
)

private fun activityTone(type: Int): TagTone = when (type) {
    3 -> TagTone.Danger
    4 -> TagTone.Warning
    0 -> TagTone.Brand
    2 -> TagTone.Success
    else -> TagTone.Info
}

// ==================== 领券中心 ====================

@Composable
fun CouponCenterScreen() {
    val viewModel: CouponCenterViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is CouponCenterEvent.ShowMessage -> messenger.show(event.message)
                CouponCenterEvent.RequireLogin -> navigator.navigate(LoginDestination())
            }
        }
    }

    val selectedIndex = COUPON_FILTER_TABS.indexOfFirst { it.second == state.filterType }.coerceAtLeast(0)
    val filtered = state.coupons.filter { state.filterType == null || it.coupon.type == state.filterType }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "领券中心", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.coupons.isEmpty() -> LoadingState()
                state.error != null && state.coupons.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                else -> LazyColumn(
                    modifier = Modifier.widthIn(max = 860.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = if (expanded) 20.dp else 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item(key = "hero") {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(Brush.linearGradient(listOf(SylvieColors.brand600, SylvieColors.brand400)))
                                .padding(horizontal = 18.dp, vertical = 18.dp),
                        ) {
                            Column {
                                Text("领券中心", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                                Text("每日好券限量发放，先到先得；登录后可领取并查看领取记录", color = Color.White.copy(alpha = 0.86f), fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp))
                            }
                        }
                    }
                    item(key = "tabs") {
                        SylvieTabs(
                            items = COUPON_FILTER_TABS.map { SylvieTabItem(it.first) },
                            selectedIndex = selectedIndex,
                            onSelect = { viewModel.selectType(COUPON_FILTER_TABS[it].second) },
                        )
                    }
                    if (filtered.isEmpty()) {
                        item(key = "empty") {
                            EmptyState(
                                title = "暂无可领取的优惠券",
                                description = if (state.filterType != null) "该类型暂无优惠券" else "新的优惠活动正在准备中",
                                actionText = if (state.filterType != null) "查看全部" else "去逛逛",
                                onAction = {
                                    if (state.filterType != null) viewModel.selectType(null) else navigator.switchTab(AppTab.HOME)
                                },
                                icon = SylvieIcons.Ticket,
                            )
                        }
                    } else {
                        items(filtered, key = { it.coupon.id }) { ui ->
                            val coupon = ui.coupon
                            val disabled = ui.soldOut || ui.reachedLimit
                            SylvieCouponCard(
                                name = coupon.name,
                                typeLabel = MarketingLabels.couponType(coupon.type),
                                valueText = MarketingLabels.couponValue(coupon),
                                thresholdText = MarketingLabels.couponThreshold(coupon),
                                scopeText = MarketingLabels.couponScope(coupon),
                                validText = MarketingLabels.couponValid(coupon),
                                description = coupon.description.takeIf { it.isNotBlank() },
                                disabled = disabled,
                                actionText = ui.buttonText,
                                actionEnabled = ui.claimable && state.claimingId == null,
                                actionLoading = state.claimingId == coupon.id,
                                onAction = { viewModel.claim(coupon.id) },
                                progress = ui.progress,
                                progressText = ui.progressText,
                            )
                        }
                        item(key = "space") { Spacer(Modifier.height(10.dp)) }
                    }
                }
            }
        }
    }
}

// ==================== 活动列表 ====================

@Composable
fun ActivitiesScreen() {
    val viewModel: ActivitiesViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    LaunchedEffect(Unit) { viewModel.load() }
    val selectedIndex = ACTIVITY_TYPE_TABS.indexOfFirst { it.second == state.selectedType }.coerceAtLeast(0)
    // 每秒推进当前时间，活动到点自动从“进行中/即将开始”切换为“已结束”，并触发一次列表刷新
    val now by produceState(TimeUtils.now()) {
        while (true) {
            delay(1000)
            value = TimeUtils.now()
        }
    }
    val endedIds = remember(state.activities, now) {
        state.activities.filter { ActivityRules.state(it, now) == ActivityTimeState.ENDED }.map { it.id }.toSet()
    }
    var handledEndedIds by remember { mutableStateOf(emptySet<Long>()) }
    LaunchedEffect(endedIds) {
        val newlyEnded = endedIds - handledEndedIds
        if (newlyEnded.isNotEmpty() && !state.loading) {
            handledEndedIds = handledEndedIds + newlyEnded
            viewModel.load()
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "限时活动", onBack = { navigator.pop() })
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Box(
                modifier = Modifier
                    .widthIn(max = 900.dp)
                    .fillMaxWidth()
                    .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 10.dp),
            ) {
                SylvieTabs(
                    items = ACTIVITY_TYPE_TABS.map { SylvieTabItem(it.first) },
                    selectedIndex = selectedIndex,
                    onSelect = { viewModel.selectType(ACTIVITY_TYPE_TABS[it].second) },
                )
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.activities.isEmpty() -> LoadingState()
                state.error != null && state.activities.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.activities.isEmpty() -> EmptyState(
                    title = "暂无进行中的活动",
                    description = if (state.selectedType != null) "该类型暂无活动，去看看其他活动吧" else "新的优惠活动正在准备中",
                    actionText = if (state.selectedType != null) "查看全部活动" else "去逛逛",
                    onAction = {
                        if (state.selectedType != null) viewModel.selectType(null) else navigator.switchTab(AppTab.HOME)
                    },
                    icon = SylvieIcons.Flash,
                )
                else -> LazyColumn(
                    modifier = Modifier.widthIn(max = 900.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = if (expanded) 20.dp else 12.dp, vertical = 2.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(state.activities, key = { it.id }) { activity ->
                        ActivityCard(
                            activity = activity,
                            timeState = ActivityRules.state(activity, now),
                            onClick = { navigator.navigate(ActivityDetailDestination(activity.id)) },
                        )
                    }
                    item(key = "space") { Spacer(Modifier.height(14.dp)) }
                }
            }
        }
    }
}

@Composable
private fun ActivityCard(activity: ActivityDto, timeState: ActivityTimeState, onClick: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(2.2f)
                    .background(Brush.linearGradient(listOf(SylvieColors.brand50, SylvieColors.surfaceMuted))),
            ) {
                if (activity.coverUrl.isNotBlank()) {
                    SylvieImage(
                        url = activity.coverUrl,
                        contentDescription = activity.name,
                        modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp),
                        contentScale = ContentScale.Fit,
                        backgroundColor = Color.Transparent,
                    )
                } else {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(Brush.linearGradient(listOf(SylvieColors.brand100, SylvieColors.brand50))),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(SylvieIcons.Flash, contentDescription = null, tint = SylvieColors.brand500, modifier = Modifier.size(42.dp))
                    }
                }
                Row(
                    modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    SylvieTag(MarketingLabels.activityType(activity.type), activityTone(activity.type))
                    SylvieTag(
                        ActivityRules.stateLabel(timeState),
                        when (timeState) {
                            ActivityTimeState.UPCOMING -> TagTone.Info
                            ActivityTimeState.ONGOING -> TagTone.Success
                            ActivityTimeState.ENDED -> TagTone.Neutral
                        },
                    )
                }
            }
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                Text(activity.name, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    "${TimeUtils.formatDateTime(activity.startAt)} ~ ${TimeUtils.formatDateTime(activity.endAt)}",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 4.dp),
                )
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        activity.items.take(4).forEach { item ->
                            SylvieImage(
                                url = item.imageUrl,
                                contentDescription = item.productName,
                                modifier = Modifier.size(46.dp).clip(RoundedCornerShape(7.dp)),
                                cornerRadius = 7.dp,
                            )
                        }
                    }
                    Spacer(Modifier.weight(1f))
                    Column(horizontalAlignment = Alignment.End) {
                        Text("共 ${activity.items.size} 件活动商品", fontSize = 12.sp, color = SylvieColors.textSecondary)
                        Row(
                            modifier = Modifier.padding(top = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("查看活动", fontSize = 12.sp, color = SylvieColors.brand600, fontWeight = FontWeight.Medium)
                            Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(15.dp))
                        }
                    }
                }
            }
        }
    }
}

// ==================== 活动详情 ====================

@Composable
fun ActivityDetailScreen(activityId: Long) {
    val viewModel: ActivityDetailViewModel = koinViewModel(
        key = "activity-$activityId",
        parameters = { parametersOf(activityId) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    var now by remember { mutableStateOf(TimeUtils.now()) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(Unit) {
        while (true) {
            delay(1000)
            now = TimeUtils.now()
        }
    }

    val openProduct: (ActivityItemDto) -> Unit = { item ->
        viewModel.trackClick()
        navigator.navigate(ProductDestination(item.productId))
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "活动详情", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val activity = state.activity
            when {
                state.loading && activity == null -> LoadingState()
                state.notFound -> EmptyState(
                    title = "活动不存在或已下线",
                    description = "去看看其他正在进行的活动吧",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                )
                activity == null -> ErrorState(state.error ?: "活动加载失败", onRetry = { viewModel.load() })
                else -> {
                    val timeState = ActivityRules.state(activity, now)
                    Column(
                        modifier = Modifier
                            .widthIn(max = 900.dp)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(2.6f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Brush.linearGradient(listOf(SylvieColors.brand100, SylvieColors.brand50))),
                        ) {
                            if (activity.coverUrl.isNotBlank()) {
                                SylvieImage(
                                    url = activity.coverUrl,
                                    contentDescription = activity.name,
                                    modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp),
                                    contentScale = ContentScale.Fit,
                                    cornerRadius = 14.dp,
                                    backgroundColor = Color.Transparent,
                                )
                            } else {
                                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                    Icon(SylvieIcons.Flash, contentDescription = null, tint = SylvieColors.brand500, modifier = Modifier.size(52.dp))
                                }
                            }
                            Row(
                                modifier = Modifier.align(Alignment.TopStart).padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                SylvieTag(MarketingLabels.activityType(activity.type), activityTone(activity.type))
                                SylvieTag(
                                    ActivityRules.stateLabel(timeState),
                                    when (timeState) {
                                        ActivityTimeState.UPCOMING -> TagTone.Info
                                        ActivityTimeState.ONGOING -> TagTone.Success
                                        ActivityTimeState.ENDED -> TagTone.Neutral
                                    },
                                )
                            }
                        }

                        SylvieCard(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                                Text(activity.name, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                                Spacer(Modifier.height(8.dp))
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (timeState == ActivityTimeState.UPCOMING) {
                                        Text("距开始", fontSize = 12.sp, color = SylvieColors.textSecondary)
                                        CountdownText(activity.startAt, expiredText = "活动已开始", color = SylvieColors.brand600, fontSize = 13)
                                    } else if (timeState == ActivityTimeState.ONGOING) {
                                        Text("距结束", fontSize = 12.sp, color = SylvieColors.textSecondary)
                                        CountdownText(activity.endAt, expiredText = "活动已结束", color = SylvieColors.danger600, fontSize = 13)
                                    } else {
                                        Text("活动已结束，感谢关注", fontSize = 12.sp, color = SylvieColors.textMuted)
                                    }
                                }
                                Text(
                                    "活动时间：${TimeUtils.formatDateTime(activity.startAt)} ~ ${TimeUtils.formatDateTime(activity.endAt)}",
                                    fontSize = 12.sp,
                                    color = SylvieColors.textMuted,
                                    modifier = Modifier.padding(top = 6.dp),
                                )
                                if (activity.limitPerUser > 0) {
                                    Text("活动期间每人限购 ${activity.limitPerUser} 件", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 3.dp))
                                }
                                if (activity.description.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    Text(activity.description, fontSize = 13.sp, lineHeight = 20.sp, color = SylvieColors.textSecondary)
                                }
                            }
                        }

                        SectionHeader(title = "活动商品（${activity.items.size}）")
                        if (activity.items.isEmpty()) {
                            SylvieCard(modifier = Modifier.fillMaxWidth()) {
                                Text("活动商品准备中，请稍后再来", fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(16.dp))
                            }
                        } else {
                            activity.items.forEach { item ->
                                ActivityItemCard(
                                    item = item,
                                    activityType = activity.type,
                                    timeState = timeState,
                                    onBuy = { openProduct(item) },
                                )
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun ActivityItemCard(
    item: ActivityItemDto,
    activityType: Int,
    timeState: ActivityTimeState,
    onBuy: () -> Unit,
) {
    val soldOut = ActivityRules.itemSoldOut(item)
    val canBuy = ActivityRules.canBuy(item, timeState)
    val progress = ActivityRules.progress(item)
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onBuy) {
        Row(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.Top) {
            Box(modifier = Modifier.size(92.dp)) {
                SylvieImage(
                    url = item.imageUrl,
                    contentDescription = item.productName,
                    modifier = Modifier.size(92.dp).clip(RoundedCornerShape(10.dp)),
                    cornerRadius = 10.dp,
                )
                if (soldOut) {
                    Box(
                        modifier = Modifier.matchParentSize().clip(RoundedCornerShape(10.dp)).background(Color(0x7309090B)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            if (item.skuStatus != 1) "已下架" else "已售罄",
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(item.productName, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (item.skuName.isNotBlank()) {
                    Text(item.skuName, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                }
                Row(modifier = Modifier.padding(top = 6.dp), verticalAlignment = Alignment.Bottom) {
                    PriceText(item.activityPrice, size = PriceSize.Small)
                    if (com.sylvie.shop.client.core.money.Money.parseCents(item.originalPrice) > com.sylvie.shop.client.core.money.Money.parseCents(item.activityPrice)) {
                        Spacer(Modifier.width(6.dp))
                        StrikePrice(item.originalPrice)
                    }
                }
                Row(modifier = Modifier.padding(top = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        ActivityRules.stockText(item),
                        fontSize = 11.sp,
                        color = if (soldOut) SylvieColors.danger600 else SylvieColors.textMuted,
                    )
                    if (item.limitPerUser > 0) {
                        Spacer(Modifier.width(8.dp))
                        Text("每人限购 ${item.limitPerUser} 件", fontSize = 11.sp, color = SylvieColors.textMuted)
                    }
                }
                if (progress != null) {
                    Spacer(Modifier.height(6.dp))
                    Box(
                        modifier = Modifier.fillMaxWidth().height(5.dp).clip(RoundedCornerShape(999.dp)).background(SylvieColors.ink100),
                    ) {
                        Box(
                            modifier = Modifier.fillMaxWidth(progress.first).height(5.dp).clip(RoundedCornerShape(999.dp)).background(SylvieColors.brand500),
                        )
                    }
                    Text(progress.second, fontSize = 10.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 3.dp))
                }
                Spacer(Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    SylvieButton(
                        text = ActivityRules.buyButtonText(item, timeState, activityType),
                        onClick = onBuy,
                        enabled = canBuy,
                        variant = if (canBuy) SylvieButtonVariant.Primary else SylvieButtonVariant.Outline,
                        size = SylvieButtonSize.Small,
                    )
                }
            }
        }
    }
}
