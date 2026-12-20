package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.sylvie.shop.client.runtime.copyTextToClipboard
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import kotlinx.coroutines.flow.distinctUntilChanged

/**
 * 自适应弹层：手机为底部 BottomSheet；桌面为居中 Dialog（ESC/点击遮罩关闭）。
 * 用于优惠券选择、发票填写、SKU 选择、地址选择、物流详情等。
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SylvieModalSheet(
    title: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    maxHeight: Dp = 640.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    if (expanded) {
        Dialog(onDismissRequest = onDismiss) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = SylvieColors.surface,
                tonalElevation = 0.dp,
                shadowElevation = 16.dp,
                modifier = modifier.widthIn(min = 420.dp, max = 560.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = maxHeight)
                        .padding(20.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            title,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = SylvieColors.text,
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "关闭", tint = SylvieColors.textSecondary, modifier = Modifier.size(20.dp))
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    content()
                }
            }
        }
    } else {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = onDismiss,
            sheetState = sheetState,
            shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
            containerColor = SylvieColors.surface,
            dragHandle = { BottomSheetDefaults.DragHandle(color = SylvieColors.ink300) },
            modifier = modifier,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = maxHeight)
                    .imePadding()
                    .padding(horizontal = 16.dp)
                    .navigationBarsPadding()
                    .padding(bottom = 14.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        title,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SylvieColors.text,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) {
                        Icon(Icons.Default.Close, contentDescription = "关闭", tint = SylvieColors.textSecondary, modifier = Modifier.size(20.dp))
                    }
                }
                Spacer(Modifier.height(8.dp))
                content()
            }
        }
    }
}

@Composable
fun ConfirmDialog(
    title: String,
    message: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    confirmText: String = "确定",
    dismissText: String = "取消",
    destructive: Boolean = false,
    loading: Boolean = false,
) {
    AlertDialog(
        onDismissRequest = { if (!loading) onDismiss() },
        containerColor = SylvieColors.surface,
        shape = RoundedCornerShape(16.dp),
        title = {
            Text(title, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
        },
        text = {
            Text(message, fontSize = 14.sp, lineHeight = 22.sp, color = SylvieColors.textSecondary)
        },
        confirmButton = {
            SylvieButton(
                text = confirmText,
                onClick = onConfirm,
                enabled = !loading,
                loading = loading,
                variant = if (destructive) SylvieButtonVariant.Danger else SylvieButtonVariant.Primary,
                size = SylvieButtonSize.Small,
            )
        },
        dismissButton = {
            SylvieButton(
                text = dismissText,
                onClick = onDismiss,
                enabled = !loading,
                variant = SylvieButtonVariant.Outline,
                size = SylvieButtonSize.Small,
            )
        },
    )
}

@Composable
fun SylvieAvatar(
    url: String?,
    name: String?,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
) {
    val initial = name?.trim()?.take(1)?.ifEmpty { "S" } ?: "S"
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(SylvieColors.brand100)
            .border(1.dp, SylvieColors.brand200, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        if (!url.isNullOrBlank()) {
            SylvieImage(url, contentDescription = name, modifier = Modifier.size(size), contentScale = ContentScale.Crop)
        } else {
            Text(initial, color = SylvieColors.brand700, fontSize = (size.value * 0.4f).sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun CopyableText(
    text: String,
    modifier: Modifier = Modifier,
    label: String? = null,
    color: Color = SylvieColors.text,
    fontSize: Int = 13,
) {
    val messenger = LocalUiMessenger.current
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (!label.isNullOrBlank()) {
            Text(label, fontSize = fontSize.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(end = 6.dp))
        }
        Text(text, fontSize = fontSize.sp, color = color, fontWeight = FontWeight.Medium)
        Spacer(Modifier.width(6.dp))
        Text(
            "复制",
            fontSize = 11.sp,
            color = SylvieColors.brand600,
            modifier = Modifier
                .clip(RoundedCornerShape(6.dp))
                .border(1.dp, SylvieColors.brand200, RoundedCornerShape(6.dp))
                .clickable(role = Role.Button) {
                    if (copyTextToClipboard(text)) messenger.show("已复制") else messenger.show("复制失败，请手动选择复制")
                }
                .pointerHoverIcon(PointerIcon.Hand)
                .padding(horizontal = 6.dp, vertical = 2.dp),
        )
    }
}

/**
 * 列表滚动接近底部时触发加载更多（LazyColumn）。
 * 同一批数据（totalItemsCount 不变）只自动触发一次：加载失败后不会在 enabled 恢复时立即无限重试，
 * 需要用户滚动离开底部再回来或点击“加载失败，点击重试”。
 */
@Composable
fun LoadMoreEffect(
    listState: LazyListState,
    enabled: Boolean,
    onLoadMore: () -> Unit,
    threshold: Int = 3,
) {
    val currentOnLoadMore by rememberUpdatedState(onLoadMore)
    val currentEnabled by rememberUpdatedState(enabled)
    LaunchedEffect(listState) {
        var lastTriggeredCount = -1
        snapshotFlow {
            val info = listState.layoutInfo
            val lastVisible = info.visibleItemsInfo.lastOrNull()?.index ?: -1
            val nearEnd = info.totalItemsCount > 0 && lastVisible >= info.totalItemsCount - threshold
            Triple(nearEnd, info.totalItemsCount, currentEnabled)
        }
            .distinctUntilChanged()
            .collect { (nearEnd, count, canLoad) ->
                if (!nearEnd || count <= 0) {
                    if (!nearEnd) lastTriggeredCount = -1
                    return@collect
                }
                if (canLoad && lastTriggeredCount != count) {
                    lastTriggeredCount = count
                    currentOnLoadMore()
                }
            }
    }
}

/** 网格滚动接近底部时触发加载更多（LazyVerticalGrid），防重复触发策略同 [LoadMoreEffect]。 */
@Composable
fun LoadMoreGridEffect(
    gridState: LazyGridState,
    enabled: Boolean,
    onLoadMore: () -> Unit,
    threshold: Int = 6,
) {
    val currentOnLoadMore by rememberUpdatedState(onLoadMore)
    val currentEnabled by rememberUpdatedState(enabled)
    LaunchedEffect(gridState) {
        var lastTriggeredCount = -1
        snapshotFlow {
            val info = gridState.layoutInfo
            val lastVisible = info.visibleItemsInfo.lastOrNull()?.index ?: -1
            val nearEnd = info.totalItemsCount > 0 && lastVisible >= info.totalItemsCount - threshold
            Triple(nearEnd, info.totalItemsCount, currentEnabled)
        }
            .distinctUntilChanged()
            .collect { (nearEnd, count, canLoad) ->
                if (!nearEnd || count <= 0) {
                    if (!nearEnd) lastTriggeredCount = -1
                    return@collect
                }
                if (canLoad && lastTriggeredCount != count) {
                    lastTriggeredCount = count
                    currentOnLoadMore()
                }
            }
    }
}

/** 桌面列表滚动条占位（保证组件参数一致的轻量封装）。 */
@Composable
fun ClickableRow(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    content: @Composable () -> Unit,
) {
    Row(
        modifier = modifier
            .clickable(
                enabled = enabled,
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                role = Role.Button,
                onClick = onClick,
            )
            .then(if (enabled) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Start,
        content = { content() },
    )
}

@Suppress("unused")
private val keepPadding = PaddingValues(0.dp)
