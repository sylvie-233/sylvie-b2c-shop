package com.sylvie.shop.client.order.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.contract.model.OrderItemDetailDto
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.ImagePreviewDialog
import com.sylvie.shop.client.ui.components.ImageUploadGrid
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.media.rememberImagePicker
import com.sylvie.shop.client.ui.theme.SylvieColors
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

private val RATING_LABELS = mapOf(
    1 to "非常差",
    2 to "较差",
    3 to "一般",
    4 to "满意",
    5 to "非常满意",
)

@Composable
fun ReviewCreateScreen(orderNo: String, orderItemId: Long? = null) {
    val viewModel: ReviewCreateViewModel = koinViewModel(
        key = "review-create-$orderNo-${orderItemId ?: "any"}",
        parameters = { parametersOf(ReviewCreateArgs(orderNo, orderItemId)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    var previewImage by remember { mutableStateOf<String?>(null) }
    val pickImage = rememberImagePicker { picked -> viewModel.addImage(picked) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is ReviewCreateEvent.ShowMessage -> messenger.show(event.message)
                is ReviewCreateEvent.Submitted -> {
                    messenger.show(event.message)
                    navigator.pop()
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "评价晒单", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val order = state.order
            when {
                state.loading -> LoadingState()
                state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                order == null -> ErrorState("订单加载失败", onRetry = { viewModel.load() })
                state.eligibleItems.isEmpty() -> EmptyState(
                    title = "暂无可评价的商品",
                    description = "订单完成后 15 天内、商品未评价且未全额退款才可评价",
                    actionText = "返回订单",
                    onAction = { navigator.pop() },
                )
                else -> ReviewFormContent(
                    state = state,
                    onSelectItem = viewModel::selectItem,
                    onRatingChange = viewModel::setRating,
                    onContentChange = viewModel::setContent,
                    onToggleAnonymous = viewModel::toggleAnonymous,
                    onAddImage = { pickImage() },
                    onRemoveImage = viewModel::removeImage,
                    onPreviewImage = { previewImage = it },
                )
            }
        }
        if (state.order != null && state.eligibleItems.isNotEmpty()) {
            ReportScreenFooter(66.dp)
            Surface(color = SylvieColors.surface, shadowElevation = 8.dp, modifier = Modifier.fillMaxWidth()) {
                Column {
                    SylvieDivider()
                    Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                        Row(
                            modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                "评价提交后将在审核通过后展示",
                                fontSize = 11.sp,
                                color = SylvieColors.textMuted,
                                modifier = Modifier.weight(1f),
                            )
                            SylvieButton(
                                text = "提交评价",
                                onClick = viewModel::submit,
                                enabled = !state.uploading && !state.submitting && state.selectedItemId != null,
                                loading = state.submitting,
                                size = SylvieButtonSize.Medium,
                            )
                        }
                    }
                }
            }
        }
    }

    previewImage?.let { ImagePreviewDialog(url = it, onDismiss = { previewImage = null }) }
}

@Composable
private fun ReviewFormContent(
    state: ReviewCreateUiState,
    onSelectItem: (Long) -> Unit,
    onRatingChange: (Int) -> Unit,
    onContentChange: (String) -> Unit,
    onToggleAnonymous: () -> Unit,
    onAddImage: () -> Unit,
    onRemoveImage: (Int) -> Unit,
    onPreviewImage: (String) -> Unit,
) {
    Column(
        modifier = Modifier
            .widthIn(max = 720.dp)
            .fillMaxWidth()
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SylvieCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                Text("评价商品", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                Spacer(Modifier.height(8.dp))
                if (state.eligibleItems.size > 1) {
                    Text("请选择要评价的商品", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(bottom = 8.dp))
                }
                state.eligibleItems.forEach { item ->
                    val selected = item.id == state.selectedItemId
                    Surface(
                        onClick = { if (state.eligibleItems.size > 1) onSelectItem(item.id) },
                        shape = RoundedCornerShape(10.dp),
                        color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
                        border = BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 8.dp)
                            .then(if (state.eligibleItems.size > 1) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier),
                    ) {
                        Row(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            SylvieImage(
                                url = item.imageUrl,
                                contentDescription = item.productName,
                                modifier = Modifier.size(56.dp).clip(RoundedCornerShape(8.dp)),
                                cornerRadius = 8.dp,
                            )
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(item.productName, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                if (item.skuName.isNotBlank()) {
                                    Text(item.skuName, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                                }
                                Text("实付 ${Money.format(item.payAmount, symbol = true)} · ${item.quantity} 件", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 3.dp))
                            }
                            if (state.eligibleItems.size > 1) {
                                SylvieCheckbox(checked = selected, onCheckedChange = { onSelectItem(item.id) })
                            }
                        }
                    }
                }
            }
        }

        SylvieCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                Text("商品评分", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    (1..5).forEach { star ->
                        Icon(
                            imageVector = Icons.Default.Star,
                            contentDescription = "$star 星",
                            tint = if (star <= state.rating) SylvieColors.brand500 else SylvieColors.ink200,
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .clickable { onRatingChange(star) }
                                .pointerHoverIcon(PointerIcon.Hand)
                                .padding(2.dp),
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(
                        RATING_LABELS[state.rating] ?: "",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = SylvieColors.brand600,
                    )
                }
                Spacer(Modifier.height(12.dp))
                SylvieTextField(
                    value = state.content,
                    onValueChange = onContentChange,
                    label = "评价内容（选填）",
                    placeholder = "分享商品体验、做工、使用感受等，帮助其他买家（最多 500 字）",
                    singleLine = false,
                    minLines = 5,
                    maxLines = 8,
                    supportingText = "${state.content.length}/500",
                )
                Spacer(Modifier.height(14.dp))
                Text("晒图（选填，最多 9 张）", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                Spacer(Modifier.height(8.dp))
                ImageUploadGrid(
                    images = state.images,
                    maxCount = ReviewCreateViewModel.IMAGE_MAX,
                    uploading = state.uploading,
                    onAdd = onAddImage,
                    onRemove = onRemoveImage,
                    onPreview = onPreviewImage,
                )
                Text("支持 JPG / PNG / WebP / GIF，单张不超过 5MB", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
            }
        }

        SylvieCard(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onToggleAnonymous)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SylvieCheckbox(checked = state.anonymous, onCheckedChange = { onToggleAnonymous() })
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text("匿名评价", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    Text("开启后其他用户看不到你的昵称和头像", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                }
            }
        }
        Spacer(Modifier.height(4.dp))
    }
}
