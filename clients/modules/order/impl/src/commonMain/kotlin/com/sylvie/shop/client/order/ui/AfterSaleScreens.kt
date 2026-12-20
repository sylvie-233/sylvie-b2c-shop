package com.sylvie.shop.client.order.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ShoppingCart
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.contract.model.AfterSaleDetailDto
import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.OrderItemDetailDto
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AfterSaleDetailDestination
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.order.domain.AfterSaleStatus
import com.sylvie.shop.client.order.domain.AfterSaleType
import com.sylvie.shop.client.order.domain.OrderLabels
import com.sylvie.shop.client.order.domain.OrderRules
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.ImagePreviewDialog
import com.sylvie.shop.client.ui.components.ImageThumbGrid
import com.sylvie.shop.client.ui.components.ImageUploadGrid
import com.sylvie.shop.client.ui.components.InfoRow
import com.sylvie.shop.client.ui.components.InfoParagraph
import com.sylvie.shop.client.ui.components.LoadMoreEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.QuantityStepper
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieIconButton
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTabItem
import com.sylvie.shop.client.ui.components.SylvieTabs
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.media.rememberImagePicker
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf
import kotlin.math.ceil

private val AFTER_SALE_TABS: List<Pair<String, Int?>> = listOf(
    "全部" to null,
    "待审核" to 0,
    "待寄回" to 1,
    "待收货" to 2,
    "退款中" to 3,
    "换货发货" to 4,
    "已完成" to 5,
    "已拒绝" to 6,
    "已关闭" to 7,
)

// ==================== 售后列表 ====================

@Composable
fun AfterSaleListScreen(initialStatus: Int? = null) {
    val viewModel: AfterSaleListViewModel = koinViewModel(
        key = "after-sale-list-${initialStatus ?: "all"}",
        parameters = { parametersOf(AfterSaleListArgs(initialStatus)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val listState = rememberLazyListState()

    LaunchedEffect(Unit) { viewModel.load() }

    val selectedIndex = AFTER_SALE_TABS.indexOfFirst { it.second == state.status }.coerceAtLeast(0)

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "售后记录",
            onBack = { navigator.pop() },
            actions = {
                SylvieIconButton(
                    icon = Icons.Default.Refresh,
                    contentDescription = "刷新",
                    onClick = { viewModel.load() },
                    tint = SylvieColors.textSecondary,
                )
            },
        )
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Box(
                modifier = Modifier
                    .widthIn(max = 1000.dp)
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            ) {
                SylvieTabs(
                    items = AFTER_SALE_TABS.map { SylvieTabItem(it.first) },
                    selectedIndex = selectedIndex,
                    onSelect = { viewModel.selectStatus(AFTER_SALE_TABS[it].second) },
                )
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.items.isEmpty() -> LoadingState()
                state.error != null && state.items.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.items.isEmpty() -> EmptyState(
                    title = "暂无售后记录",
                    description = if (state.status != null) "当前状态下没有售后记录" else "已完成的订单可在订单详情中申请售后",
                    actionText = if (state.status != null) "查看全部售后" else "去逛逛",
                    onAction = {
                        if (state.status != null) viewModel.selectStatus(null) else navigator.switchTab(AppTab.HOME)
                    },
                    icon = Icons.Default.ShoppingCart,
                )
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 1000.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.items, key = { it.afterSaleNo }) { record ->
                        AfterSaleListCard(record = record, onClick = {
                            navigator.navigate(AfterSaleDetailDestination(record.afterSaleNo))
                        })
                    }
                    item(key = "footer") {
                        LoadMoreFooter(loading = state.loadingMore, hasMore = state.items.size.toLong() < state.total, onRetry = { viewModel.loadMore() })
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
private fun AfterSaleListCard(record: AfterSaleListItemDto, onClick: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    record.afterSaleNo,
                    fontSize = 12.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                AfterSaleStatusTag(record.status)
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                SylvieImage(
                    url = record.imageUrl,
                    contentDescription = record.productName,
                    modifier = Modifier.size(64.dp).clip(RoundedCornerShape(8.dp)),
                    cornerRadius = 8.dp,
                )
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        record.productName,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = SylvieColors.text,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (record.skuName.isNotBlank()) {
                        Text(record.skuName, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                    }
                    Row(modifier = Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        SylvieTag(OrderLabels.afterSaleType(record.type), TagTone.Brand, small = true)
                        Spacer(Modifier.width(6.dp))
                        SylvieTag("数量 ${record.quantity}", TagTone.Neutral, small = true)
                        Spacer(Modifier.weight(1f))
                        Text("申请 ${Money.format(record.applyAmount, symbol = true)}", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("申请时间：${TimeUtils.formatDateTime(record.createdAt)}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.weight(1f))
                Text("查看详情 ›", fontSize = 12.sp, color = SylvieColors.brand600, fontWeight = FontWeight.Medium)
            }
        }
    }
}

// ==================== 售后详情 ====================

@Composable
fun AfterSaleDetailScreen(afterSaleNo: String) {
    val viewModel: AfterSaleDetailViewModel = koinViewModel(
        key = "after-sale-detail-$afterSaleNo",
        parameters = { parametersOf(afterSaleNo) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current

    var showCancelConfirm by remember { mutableStateOf(false) }
    var showShipSheet by remember { mutableStateOf(false) }
    var showAppealSheet by remember { mutableStateOf(false) }
    var previewImage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is AfterSaleDetailEvent.ShowMessage -> messenger.show(event.message)
                is AfterSaleDetailEvent.ActionSuccess -> {
                    messenger.show(event.message)
                    showShipSheet = false
                    showAppealSheet = false
                    showCancelConfirm = false
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "售后详情", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val detail = state.detail
            when {
                state.loading && detail == null -> LoadingState()
                detail == null && state.notFound -> EmptyState(
                    title = "售后单不存在",
                    description = "售后单可能已被关闭或不属于当前账号",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                )
                detail == null -> ErrorState(state.error ?: "加载失败", onRetry = { viewModel.load() })
                else -> Column(
                    modifier = Modifier
                        .widthIn(max = 800.dp)
                        .fillMaxWidth()
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    AfterSaleStatusCard(
                        detail = detail,
                        busy = state.busyAction != null,
                        onCancel = { showCancelConfirm = true },
                        onShipBack = { showShipSheet = true },
                        onAppeal = { showAppealSheet = true },
                    )
                    AfterSaleItemCard(detail = detail, onOpenProduct = { navigator.navigate(ProductDestination(detail.item.productId)) })
                    AfterSaleIssueCard(detail = detail, onPreview = { previewImage = it })
                    val hasRefundOrLogistics = Money.parseCents(detail.approvedAmount) > 0L ||
                        Money.parseCents(detail.refundAmount) > 0L ||
                        detail.refundNo.isNotBlank() || detail.returnTrackingNo.isNotBlank() ||
                        detail.exchangeTrackingNo.isNotBlank() || detail.auditedAt != null || detail.finishedAt != null
                    if (hasRefundOrLogistics) {
                        AfterSaleLogisticsCard(detail = detail)
                    }
                    if (detail.logs.isNotEmpty()) {
                        AfterSaleTimelineCard(detail = detail)
                    }
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
    }

    if (showCancelConfirm) {
        ConfirmDialog(
            title = "取消售后申请",
            message = "确定取消该售后申请吗？取消后订单将恢复正常状态。",
            confirmText = "确认取消",
            destructive = true,
            loading = state.busyAction == "cancel",
            onConfirm = { viewModel.cancel() },
            onDismiss = { if (state.busyAction == null) showCancelConfirm = false },
        )
    }
    if (showShipSheet) {
        ShipBackSheet(
            loading = state.busyAction == "ship",
            onDismiss = { if (state.busyAction == null) showShipSheet = false },
            onSubmit = { company, tracking -> viewModel.shipBack(company, tracking) },
        )
    }
    if (showAppealSheet) {
        AppealSheet(
            loading = state.busyAction == "appeal",
            onDismiss = { if (state.busyAction == null) showAppealSheet = false },
            onSubmit = { reason -> viewModel.appeal(reason) },
        )
    }
    previewImage?.let { url ->
        ImagePreviewDialog(url = url, onDismiss = { previewImage = null })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AfterSaleStatusCard(
    detail: AfterSaleDetailDto,
    busy: Boolean,
    onCancel: () -> Unit,
    onShipBack: () -> Unit,
    onAppeal: () -> Unit,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    OrderLabels.afterSaleStatus(detail.status),
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = SylvieColors.text,
                    modifier = Modifier.weight(1f),
                )
                AfterSaleStatusTag(detail.status)
            }
            if (detail.status == AfterSaleStatus.PENDING_AUDIT) {
                Spacer(Modifier.height(6.dp))
                Text(
                    if (detail.overdue) "商家审核已超时，系统将继续跟进处理" else "商家预计在 ${ceil(detail.remainingHours).toInt().coerceAtLeast(1)} 小时内完成审核",
                    fontSize = 12.sp,
                    color = if (detail.overdue) SylvieColors.danger600 else SylvieColors.textSecondary,
                )
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                CopyableText(text = detail.afterSaleNo, label = "售后单号")
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.Bottom) {
                Text("申请金额", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp))
                Spacer(Modifier.width(6.dp))
                PriceText(detail.applyAmount, size = PriceSize.Medium)
                if (Money.parseCents(detail.refundAmount) > 0L) {
                    Spacer(Modifier.width(12.dp))
                    Text("实际退款 ${Money.format(detail.refundAmount, symbol = true)}", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp))
                }
            }
            val actions = buildList {
                if (detail.status == AfterSaleStatus.PENDING_AUDIT || detail.status == AfterSaleStatus.PENDING_RETURN) {
                    add(Triple("取消申请", false, onCancel))
                }
                if (detail.type in setOf(AfterSaleType.RETURN_REFUND, AfterSaleType.EXCHANGE) &&
                    detail.status == AfterSaleStatus.PENDING_RETURN &&
                    detail.returnTrackingNo.isBlank()
                ) {
                    add(Triple("填写退货物流", true, onShipBack))
                }
                if (detail.status == AfterSaleStatus.REJECTED && detail.appealStatus == 0) {
                    add(Triple("发起申诉", true, onAppeal))
                }
            }
            if (actions.isNotEmpty()) {
                Spacer(Modifier.height(12.dp))
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    actions.forEach { (label, primary, action) ->
                        SylvieButton(
                            text = label,
                            onClick = action,
                            enabled = !busy,
                            variant = if (primary) SylvieButtonVariant.Primary else SylvieButtonVariant.Outline,
                            size = SylvieButtonSize.Small,
                        )
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Row {
                Text("关联订单：${detail.order.orderNo}", fontSize = 12.sp, color = SylvieColors.textMuted)
                Spacer(Modifier.width(10.dp))
                Text("订单金额 ${Money.format(detail.order.payAmount, symbol = true)}", fontSize = 12.sp, color = SylvieColors.textMuted)
            }
            Text("申请时间：${TimeUtils.formatDateTime(detail.createdAt)}", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 3.dp))
        }
    }
}

@Composable
private fun AfterSaleItemCard(detail: AfterSaleDetailDto, onOpenProduct: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("售后商品", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onOpenProduct)
                    .pointerHoverIcon(PointerIcon.Hand),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SylvieImage(
                    url = detail.item.imageUrl,
                    contentDescription = detail.item.productName,
                    modifier = Modifier.size(72.dp).clip(RoundedCornerShape(8.dp)),
                    cornerRadius = 8.dp,
                )
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(detail.item.productName, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (detail.item.skuName.isNotBlank()) {
                        Text(detail.item.skuName, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                    }
                    Text(
                        "购买 ${detail.item.quantity} 件 · 实付 ${Money.format(detail.item.payAmount, symbol = true)}",
                        fontSize = 12.sp,
                        color = SylvieColors.textMuted,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                    Text("本次申请数量：${detail.quantity} 件", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(top = 2.dp))
                }
            }
        }
    }
}

@Composable
private fun AfterSaleIssueCard(detail: AfterSaleDetailDto, onPreview: (String) -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("申请信息", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(8.dp))
            InfoRow("售后类型", OrderLabels.afterSaleType(detail.type))
            InfoRow("售后原因", detail.reasonText.ifBlank { detail.reasonCode })
            InfoParagraph("问题描述", detail.description.ifBlank { "未填写" })
            if (detail.images.isNotEmpty()) {
                Spacer(Modifier.height(6.dp))
                Text("凭证图片", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(bottom = 6.dp))
                ImageThumbGrid(images = detail.images, onPreview = onPreview)
            }
            if (detail.rejectReason.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                ReasonBox(title = "拒绝原因", text = detail.rejectReason)
            }
            if (detail.closeReason.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                ReasonBox(title = "关闭原因", text = detail.closeReason)
            }
            if (detail.appealText.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                ReasonBox(title = "申诉内容", text = detail.appealText)
            }
        }
    }
}

@Composable
private fun ReasonBox(title: String, text: String) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(SylvieColors.danger50)
            .padding(10.dp),
    ) {
        Text(title, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.danger600)
        Text(text, fontSize = 12.sp, color = SylvieColors.danger600, lineHeight = 18.sp, modifier = Modifier.padding(top = 3.dp))
    }
}

@Composable
private fun AfterSaleLogisticsCard(detail: AfterSaleDetailDto) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("退款与物流", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(8.dp))
            if (detail.approvedAmount.isNotBlank() && Money.parseCents(detail.approvedAmount) > 0L) {
                InfoRow("审核金额", "${Money.format(detail.approvedAmount, symbol = true)}")
            }
            if (detail.refundNo.isNotBlank()) InfoRow("退款单号", detail.refundNo)
            if (detail.refundAmount.isNotBlank() && Money.parseCents(detail.refundAmount) > 0L) {
                InfoRow("退款金额", "${Money.format(detail.refundAmount, symbol = true)}", valueColor = SylvieColors.brand600)
            }
            if (detail.returnTrackingNo.isNotBlank()) {
                InfoRow("退回快递", detail.returnCompanyName.ifBlank { "--" })
                InfoRow("退回单号", detail.returnTrackingNo)
                if (detail.returnShippedAt != null) InfoRow("寄回时间", TimeUtils.formatDateTime(detail.returnShippedAt))
            }
            if (detail.exchangeTrackingNo.isNotBlank()) {
                InfoRow("换货快递", detail.exchangeCompanyName.ifBlank { "--" })
                InfoRow("换货单号", detail.exchangeTrackingNo)
                if (detail.exchangeDeliveredAt != null) InfoRow("换货发货时间", TimeUtils.formatDateTime(detail.exchangeDeliveredAt))
            }
            if (detail.auditedAt != null) InfoRow("审核时间", TimeUtils.formatDateTime(detail.auditedAt))
            if (detail.finishedAt != null) InfoRow("完成时间", TimeUtils.formatDateTime(detail.finishedAt))
        }
    }
}

@Composable
private fun AfterSaleTimelineCard(detail: AfterSaleDetailDto) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("处理进度", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(12.dp))
            detail.logs.forEachIndexed { index, log ->
                Row(modifier = Modifier.fillMaxWidth().padding(bottom = if (index == detail.logs.lastIndex) 0.dp else 14.dp)) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(18.dp)) {
                        Box(
                            modifier = Modifier
                                .size(if (index == detail.logs.lastIndex) 10.dp else 8.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(if (index == detail.logs.lastIndex) SylvieColors.brand500 else SylvieColors.ink300),
                        )
                        if (index != detail.logs.lastIndex) {
                            Box(modifier = Modifier.width(1.5.dp).height(38.dp).background(SylvieColors.border))
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            OrderLabels.aftersaleActionText(log.action),
                            fontSize = 13.sp,
                            fontWeight = if (index == detail.logs.lastIndex) FontWeight.Medium else FontWeight.Normal,
                            color = if (index == detail.logs.lastIndex) SylvieColors.text else SylvieColors.textSecondary,
                        )
                        if (log.remark.isNotBlank()) {
                            Text(log.remark, fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                        }
                        val operator = when (log.operatorType) {
                            0 -> "会员"
                            1 -> "客服"
                            2 -> "系统"
                            else -> ""
                        }
                        Text(
                            listOfNotNull(operator.takeIf { it.isNotBlank() }, TimeUtils.formatDateTime(log.createdAt)).joinToString(" · "),
                            fontSize = 11.sp,
                            color = SylvieColors.textMuted,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ShipBackSheet(
    loading: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (company: String, trackingNo: String) -> Unit,
) {
    var company by remember { mutableStateOf("") }
    var trackingNo by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    SylvieModalSheet(title = "填写退货物流", onDismiss = onDismiss) {
        Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SylvieTextField(
                value = company,
                onValueChange = { company = it.take(32) },
                label = "快递公司 *",
                placeholder = "如：顺丰速运",
                enabled = !loading,
            )
            SylvieTextField(
                value = trackingNo,
                onValueChange = { trackingNo = it.take(40) },
                label = "快递单号 *",
                placeholder = "请输入退货快递单号",
                error = error,
                enabled = !loading,
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(text = "取消", onClick = onDismiss, enabled = !loading, variant = SylvieButtonVariant.Outline, modifier = Modifier.weight(1f))
                SylvieButton(
                    text = "提交",
                    onClick = {
                        val companyTrimmed = company.trim()
                        val trackingTrimmed = trackingNo.trim()
                        when {
                            companyTrimmed.isEmpty() -> error = "请输入快递公司"
                            trackingTrimmed.isEmpty() -> error = "请输入快递单号"
                            else -> {
                                error = null
                                onSubmit(companyTrimmed, trackingTrimmed)
                            }
                        }
                    },
                    loading = loading,
                    enabled = !loading,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
private fun AppealSheet(
    loading: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (reason: String) -> Unit,
) {
    var reason by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    SylvieModalSheet(title = "售后申诉", onDismiss = onDismiss) {
        Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("如对审核结果有异议，可填写申诉理由，客服将重新审核。", fontSize = 12.sp, color = SylvieColors.textMuted)
            SylvieTextField(
                value = reason,
                onValueChange = { reason = it.take(500); error = null },
                label = "申诉理由 *",
                placeholder = "请说明申诉原因（最多 500 字）",
                error = error,
                enabled = !loading,
                singleLine = false,
                minLines = 4,
                maxLines = 6,
                supportingText = "${reason.length}/500",
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(text = "取消", onClick = onDismiss, enabled = !loading, variant = SylvieButtonVariant.Outline, modifier = Modifier.weight(1f))
                SylvieButton(
                    text = "提交申诉",
                    onClick = {
                        val trimmed = reason.trim()
                        if (trimmed.isEmpty()) error = "请填写申诉理由" else {
                            error = null
                            onSubmit(trimmed)
                        }
                    },
                    loading = loading,
                    enabled = !loading,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

// ==================== 售后申请 ====================

@Composable
fun AfterSaleApplyScreen(orderNo: String, orderItemId: Long? = null) {
    val viewModel: AfterSaleApplyViewModel = koinViewModel(
        key = "after-sale-apply-$orderNo-${orderItemId ?: "any"}",
        parameters = { parametersOf(AfterSaleApplyArgs(orderNo, orderItemId)) },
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
                is AfterSaleApplyEvent.ShowMessage -> messenger.show(event.message)
                is AfterSaleApplyEvent.Submitted -> {
                    messenger.show("售后申请已提交")
                    navigator.replace(AfterSaleDetailDestination(event.afterSaleNo))
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "申请售后", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val order = state.order
            when {
                state.loading -> LoadingState()
                state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                order == null -> ErrorState("订单加载失败", onRetry = { viewModel.load() })
                state.eligibleItems.isEmpty() -> EmptyState(
                    title = "暂无可申请售后的商品",
                    description = "仅待发货、待收货或完成后 7 天内的订单可申请售后；处理中的售后需结束后再次申请",
                    actionText = "返回订单",
                    onAction = { navigator.pop() },
                )
                else -> ApplyFormContent(
                    state = state,
                    onSelectItem = viewModel::selectItem,
                    onSelectType = viewModel::selectType,
                    onSelectReason = viewModel::setReason,
                    onQuantityChange = viewModel::setQuantity,
                    onAmountChange = viewModel::setAmount,
                    onDescriptionChange = viewModel::setDescription,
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
                            Column(modifier = Modifier.weight(1f)) {
                                val typeLabel = state.selectedType?.let { OrderLabels.afterSaleType(it) } ?: "请选择售后类型"
                                Text(typeLabel, fontSize = 12.sp, color = SylvieColors.textMuted)
                                Text("数量 ${state.quantity} 件", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                            }
                            SylvieButton(
                                text = "提交申请",
                                onClick = viewModel::submit,
                                enabled = !state.uploading && !state.submitting,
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ApplyFormContent(
    state: AfterSaleApplyUiState,
    onSelectItem: (Long) -> Unit,
    onSelectType: (Int) -> Unit,
    onSelectReason: (String) -> Unit,
    onQuantityChange: (Int) -> Unit,
    onAmountChange: (String) -> Unit,
    onDescriptionChange: (String) -> Unit,
    onAddImage: () -> Unit,
    onRemoveImage: (Int) -> Unit,
    onPreviewImage: (String) -> Unit,
) {
    val order = state.order ?: return
    val selectedItem = state.eligibleItems.firstOrNull { it.id == state.selectedItemId }
    val maxQty = selectedItem?.let { (it.quantity - it.refundedQty).coerceAtLeast(1) } ?: 1
    val maxRefundCents = selectedItem?.let { (Money.parseCents(it.payAmount) - Money.parseCents(it.refundedAmount)).coerceAtLeast(0L) } ?: 0L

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
                Text("订单信息", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                Spacer(Modifier.height(8.dp))
                InfoRow("订单编号", order.orderNo)
                InfoRow("订单状态", OrderLabels.orderStatus(order.orderStatus))
                InfoRow("实付金额", "${Money.format(order.payAmount, symbol = true)}")
                if (state.eligibleItems.size > 1) {
                    Spacer(Modifier.height(6.dp))
                    Text("选择售后商品", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    Spacer(Modifier.height(8.dp))
                    state.eligibleItems.forEach { item ->
                        ApplyItemOption(
                            item = item,
                            selected = item.id == state.selectedItemId,
                            onClick = { onSelectItem(item.id) },
                        )
                        Spacer(Modifier.height(8.dp))
                    }
                } else {
                    Spacer(Modifier.height(8.dp))
                    Text("售后商品", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    Spacer(Modifier.height(8.dp))
                    selectedItem?.let { ApplyItemOption(item = it, selected = true, onClick = { }) }
                }
            }
        }

        SylvieCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Text("售后类型", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    state.typeOptions.forEach { type ->
                        SelectableChip(
                            label = OrderLabels.afterSaleType(type),
                            selected = state.selectedType == type,
                            onClick = { onSelectType(type) },
                        )
                    }
                }
                when (state.selectedType) {
                    AfterSaleType.REFUND_ONLY -> Text("无需退货，商家审核通过后退款原路退回", fontSize = 11.sp, color = SylvieColors.textMuted)
                    AfterSaleType.RETURN_REFUND -> Text("审核通过后请将商品寄回，商家签收后完成退款", fontSize = 11.sp, color = SylvieColors.textMuted)
                    AfterSaleType.EXCHANGE -> Text("审核通过后请将商品寄回，商家收到后重新发货", fontSize = 11.sp, color = SylvieColors.textMuted)
                }

                Text("售后原因", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    state.reasons.forEach { (code, label) ->
                        SelectableChip(
                            label = label,
                            selected = state.selectedReasonCode == code,
                            onClick = { onSelectReason(code) },
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("申请数量", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Text("最多可申请 $maxQty 件", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                    }
                    QuantityStepper(value = state.quantity, onValueChange = onQuantityChange, min = 1, max = maxQty)
                }

                if (state.selectedType == AfterSaleType.EXCHANGE) {
                    Column {
                        Text("退款金额", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                        Text(
                            "换货不涉及退款金额",
                            fontSize = 13.sp,
                            color = SylvieColors.textMuted,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 6.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(SylvieColors.ink50)
                                .padding(horizontal = 12.dp, vertical = 12.dp),
                        )
                    }
                } else {
                    SylvieTextField(
                        value = state.amountInput,
                        onValueChange = onAmountChange,
                        label = "退款金额",
                        placeholder = "0.00",
                        supportingText = "最多可退 ${Money.formatCents(maxRefundCents, symbol = true)}，不足 1 元按实际金额退款",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        leadingIcon = { Text("¥", fontSize = 14.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(start = 12.dp)) },
                    )
                }

                SylvieTextField(
                    value = state.description,
                    onValueChange = onDescriptionChange,
                    label = "问题描述（选填）",
                    placeholder = "请描述商品问题或售后诉求，最多 500 字",
                    singleLine = false,
                    minLines = 4,
                    maxLines = 6,
                    supportingText = "${state.description.length}/500",
                )

                Column {
                    Text("凭证图片（选填，最多 5 张）", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                    Spacer(Modifier.height(8.dp))
                    ImageUploadGrid(
                        images = state.images,
                        maxCount = AfterSaleApplyViewModel.IMAGE_MAX,
                        uploading = state.uploading,
                        onAdd = onAddImage,
                        onRemove = onRemoveImage,
                        onPreview = onPreviewImage,
                    )
                    Text("支持 JPG / PNG / WebP / GIF，单张不超过 5MB", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
                }
            }
        }
    }
}

@Composable
private fun ApplyItemOption(item: OrderItemDetailDto, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(10.dp),
        color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
        border = BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
        modifier = Modifier.fillMaxWidth().pointerHoverIcon(PointerIcon.Hand),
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
                val maxQty = (item.quantity - item.refundedQty).coerceAtLeast(0)
                val maxRefund = (Money.parseCents(item.payAmount) - Money.parseCents(item.refundedAmount)).coerceAtLeast(0L)
                Text(
                    "可申请 $maxQty 件 · 最多可退 ${Money.formatCents(maxRefund, symbol = true)}",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 3.dp),
                )
            }
            Spacer(Modifier.width(8.dp))
            SylvieCheckbox(checked = selected, onCheckedChange = { onClick() })
        }
    }
}

@Composable
private fun SelectableChip(label: String, selected: Boolean, onClick: () -> Unit) {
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
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
        )
    }
}
