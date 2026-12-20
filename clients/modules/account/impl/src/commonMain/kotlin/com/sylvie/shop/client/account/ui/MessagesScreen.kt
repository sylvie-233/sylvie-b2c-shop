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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.account.domain.AccountLabels
import com.sylvie.shop.client.contract.model.NotificationDto
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadMoreEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTabItem
import com.sylvie.shop.client.ui.components.SylvieTabs
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel

private val MESSAGE_TAB_LABELS = listOf("全部", "系统", "订单", "营销")

@Composable
fun MessageListScreen() {
    val viewModel: MessagesViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val listState = rememberLazyListState()

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is MessagesEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    val tabItems = MESSAGE_TAB_LABELS.mapIndexed { index, label ->
        SylvieTabItem(label = label, badge = if (index == 0) state.unreadCount.takeIf { it > 0 } else null)
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "消息中心",
            onBack = { navigator.pop() },
            actions = {
                if (state.unreadCount > 0) {
                    SylvieTextLink(
                        text = if (state.markingAll) "标记中..." else "全部已读",
                        onClick = { if (!state.markingAll) viewModel.markAllRead() },
                        modifier = Modifier.padding(end = 8.dp),
                    )
                }
            },
        )
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Box(
                modifier = Modifier
                    .widthIn(max = 840.dp)
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            ) {
                SylvieTabs(items = tabItems, selectedIndex = state.tabIndex, onSelect = viewModel::selectTab)
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.items.isEmpty() -> LoadingState()
                state.error != null && state.items.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.items.isEmpty() -> EmptyState(
                    title = "暂无消息",
                    description = "订单状态变更、优惠活动等通知会显示在这里",
                    actionText = if (state.tabIndex != 0) "查看全部消息" else "去逛逛",
                    onAction = {
                        if (state.tabIndex != 0) viewModel.selectTab(0) else navigator.switchTab(AppTab.HOME)
                    },
                    icon = Icons.Default.Notifications,
                )
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 840.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 2.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(state.items, key = { it.id }) { message ->
                        MessageCard(
                            message = message,
                            expanded = state.expandedId == message.id,
                            onClick = { viewModel.toggleExpand(message) },
                        )
                    }
                    item(key = "footer") {
                        LoadMoreFooter(
                            loading = state.loadingMore,
                            hasMore = state.items.size.toLong() < state.total,
                            onRetry = { viewModel.loadMore() },
                        )
                    }
                }
            }
        }
    }

    LoadMoreEffect(
        listState = listState,
        enabled = !state.loading && !state.loadingMore && state.items.isNotEmpty() && state.items.size.toLong() < state.total,
        onLoadMore = { viewModel.loadMore() },
    )
}

@Composable
private fun MessageCard(message: NotificationDto, expanded: Boolean, onClick: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (!message.isRead) {
                    Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(SylvieColors.brand500))
                    Spacer(Modifier.width(6.dp))
                }
                SylvieTag(
                    text = AccountLabels.messageType(message.type),
                    tone = when (message.type) {
                        1 -> TagTone.Info
                        2 -> TagTone.Warning
                        else -> TagTone.Neutral
                    },
                    small = true,
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = message.title,
                    fontSize = 14.sp,
                    fontWeight = if (message.isRead) FontWeight.Normal else FontWeight.SemiBold,
                    color = if (message.isRead) SylvieColors.textSecondary else SylvieColors.text,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
            }
            Spacer(Modifier.height(6.dp))
            Text(
                text = message.content,
                fontSize = 13.sp,
                lineHeight = 20.sp,
                color = if (message.isRead) SylvieColors.textMuted else SylvieColors.textSecondary,
                maxLines = if (expanded) Int.MAX_VALUE else 2,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    TimeUtils.formatDateTime(message.createdAt),
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.weight(1f),
                )
                if (expanded) {
                    Text(
                        if (message.isRead) "已读" else "阅读后自动标记已读",
                        fontSize = 11.sp,
                        color = if (message.isRead) SylvieColors.textMuted else SylvieColors.brand600,
                    )
                } else if (!message.isRead) {
                    Text("展开查看", fontSize = 11.sp, color = SylvieColors.brand600)
                }
            }
        }
    }
}
