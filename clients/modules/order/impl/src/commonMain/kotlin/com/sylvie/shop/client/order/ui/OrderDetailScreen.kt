package com.sylvie.shop.client.order.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Person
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.LogisticsResponse
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.contract.model.OrderItemDetailDto
import com.sylvie.shop.client.contract.model.RebuyResponse
import com.sylvie.shop.client.core.model.AddressText
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.core.validation.Validators
import com.sylvie.shop.client.navigation.AfterSaleApplyDestination
import com.sylvie.shop.client.navigation.AfterSaleDetailDestination
import com.sylvie.shop.client.navigation.AfterSaleListDestination
import com.sylvie.shop.client.navigation.PayDestination
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.navigation.ReviewCreateDestination
import com.sylvie.shop.client.navigation.ServiceDestination
import com.sylvie.shop.client.order.domain.AfterSaleStatus
import com.sylvie.shop.client.order.domain.OrderLabels
import com.sylvie.shop.client.order.domain.OrderRules
import com.sylvie.shop.client.order.domain.OrderStatus
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.components.CountdownText
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.InfoRow
import com.sylvie.shop.client.ui.components.InfoParagraph
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.StrikePrice
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

private sealed interface DetailConfirm {
    data object Cancel : DetailConfirm
    data object ConfirmReceipt : DetailConfirm
}

private data class DetailAction(
    val label: String,
    val primary: Boolean = false,
    val destructive: Boolean = false,
    val onClick: () -> Unit,
)

@Composable
fun OrderDetailScreen(orderNo: String) {
    val viewModel: OrderDetailViewModel = koinViewModel(
        key = "order-detail-$orderNo",
        parameters = { parametersOf(orderNo) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    var confirm by remember { mutableStateOf<DetailConfirm?>(null) }
    var rebuyResult by remember { mutableStateOf<RebuyResponse?>(null) }
    var showInvoiceDialog by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is OrderDetailEvent.ShowMessage -> messenger.show(event.message)
                is OrderDetailEvent.ShowRebuy -> rebuyResult = event.result
                OrderDetailEvent.InvoiceApplied -> showInvoiceDialog = false
            }
        }
    }

    val order = state.order
    // 顶部“申请售后”入口需结合已有售后记录判断：所有商品都有进行中售后或达到次数上限时不再展示
    val canApplyAfterSale = order != null && order.items.any { item ->
        OrderRules.canApplyAfterSaleForItem(order, item, state.relatedAfterSales)
    }
    val actions = buildList {
        if (order != null) {
            when (order.orderStatus) {
                OrderStatus.PENDING_PAY -> {
                    if (OrderRules.canCancel(order)) add(DetailAction("取消订单", destructive = true) { confirm = DetailConfirm.Cancel })
                    add(DetailAction("去支付", primary = true) { navigator.navigate(PayDestination(orderNo)) })
                }
                OrderStatus.PENDING_DELIVER -> {
                    if (canApplyAfterSale) {
                        add(DetailAction("申请售后") { navigator.navigate(AfterSaleApplyDestination(orderNo)) })
                    }
                }
                OrderStatus.PENDING_RECEIVE -> {
                    if (OrderRules.canExtend(order)) add(DetailAction("延长收货") { viewModel.extendReceipt() })
                    if (canApplyAfterSale) {
                        add(DetailAction("申请售后") { navigator.navigate(AfterSaleApplyDestination(orderNo)) })
                    }
                    if (OrderRules.canConfirm(order)) add(DetailAction("确认收货", primary = true) { confirm = DetailConfirm.ConfirmReceipt })
                }
                OrderStatus.COMPLETED -> {
                    if (canApplyAfterSale) {
                        add(DetailAction("申请售后") { navigator.navigate(AfterSaleApplyDestination(orderNo)) })
                    }
                    add(DetailAction("再次购买", primary = true) { viewModel.rebuy() })
                }
                OrderStatus.CANCELLED -> add(DetailAction("再次购买", primary = true) { viewModel.rebuy() })
                OrderStatus.AFTER_SALE -> add(DetailAction("查看售后", primary = true) { navigator.navigate(AfterSaleListDestination()) })
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "订单详情",
            onBack = { navigator.pop() },
        )
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && order == null -> LoadingState()
                order == null && state.notFound -> EmptyState(
                    title = "订单不存在",
                    description = "订单可能已被删除或不属于当前账号",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                )
                order == null -> ErrorState(
                    message = state.error ?: "订单加载失败",
                    onRetry = { viewModel.load() },
                )
                expanded -> Row(
                    modifier = Modifier.widthIn(max = 1200.dp).fillMaxWidth().padding(horizontal = 20.dp).fillMaxSize(),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                            .padding(top = 8.dp, bottom = 20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        OrderDetailSections(
                            order = order,
                            state = state,
                            navigator = navigator,
                            viewModel = viewModel,
                            showServiceLink = true,
                            onApplyInvoice = { showInvoiceDialog = true },
                        )
                    }
                    Column(modifier = Modifier.width(320.dp).padding(top = 8.dp)) {
                        OrderStatusSummaryCard(
                            order = order,
                            actions = actions,
                            busy = state.busyAction != null,
                            onService = { navigator.navigate(ServiceDestination(orderNo)) },
                            onExpired = { viewModel.refresh() },
                            verticalActions = true,
                        )
                    }
                }
                else -> Column(
                    modifier = Modifier
                        .widthIn(max = 720.dp)
                        .fillMaxWidth()
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OrderStatusSummaryCard(
                        order = order,
                        actions = emptyList(),
                        busy = state.busyAction != null,
                        onService = { navigator.navigate(ServiceDestination(orderNo)) },
                        onExpired = { viewModel.refresh() },
                        verticalActions = false,
                    )
                    OrderDetailSections(
                        order = order,
                        state = state,
                        navigator = navigator,
                        viewModel = viewModel,
                        showServiceLink = false,
                        onApplyInvoice = { showInvoiceDialog = true },
                    )
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
        if (!expanded && order != null && actions.isNotEmpty()) {
            OrderDetailActionBar(actions = actions, busy = state.busyAction != null)
        }
    }

    when (confirm) {
        DetailConfirm.Cancel -> ConfirmDialog(
            title = "取消订单",
            message = "确定取消该订单吗？取消后库存与优惠将退回。",
            confirmText = "确认取消",
            destructive = true,
            loading = state.busyAction == "cancel",
            onConfirm = {
                confirm = null
                viewModel.cancelOrder()
            },
            onDismiss = { confirm = null },
        )
        DetailConfirm.ConfirmReceipt -> ConfirmDialog(
            title = "确认收货",
            message = "请确认已收到商品且无问题，确认后订单将完成。",
            confirmText = "确认收货",
            loading = state.busyAction == "confirm",
            onConfirm = {
                confirm = null
                viewModel.confirmReceipt()
            },
            onDismiss = { confirm = null },
        )
        null -> Unit
    }

    rebuyResult?.let { result ->
        RebuyResultDialog(
            result = result,
            onDismiss = { rebuyResult = null },
            onGoCart = {
                rebuyResult = null
                navigator.switchTab(com.sylvie.shop.client.navigation.AppTab.CART)
            },
        )
    }

    if (showInvoiceDialog && order != null) {
        InvoiceApplyDialog(
            loading = state.busyAction == "invoice",
            onDismiss = { showInvoiceDialog = false },
            onSubmit = { type, title, taxNo, email ->
                viewModel.applyInvoice(type, title, taxNo, email)
            },
        )
    }
}

@Composable
private fun OrderDetailSections(
    order: OrderDetailDto,
    state: OrderDetailUiState,
    navigator: com.sylvie.shop.client.navigation.AppNavigator,
    viewModel: OrderDetailViewModel,
    showServiceLink: Boolean,
    onApplyInvoice: () -> Unit,
) {
    if (order.deliveries.isNotEmpty() || order.orderStatus in setOf(OrderStatus.PENDING_DELIVER, OrderStatus.PENDING_RECEIVE, OrderStatus.COMPLETED, OrderStatus.AFTER_SALE)) {
        OrderLogisticsCard(
            order = order,
            logistics = state.logistics,
            expanded = state.logisticsExpanded,
            loading = state.logisticsLoading,
            error = state.logisticsError,
            onToggle = { viewModel.toggleLogistics() },
            onRetry = { viewModel.retryLogistics() },
        )
    }

    OrderSectionCard(title = "收货信息") {
        val receiver = order.receiver
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(receiver.name, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
            Spacer(Modifier.width(10.dp))
            Text(receiver.phone, fontSize = 13.sp, color = SylvieColors.textSecondary)
        }
        Text(
            "${AddressText.region(receiver.province, receiver.city, receiver.district)} ${receiver.address}",
            fontSize = 13.sp,
            lineHeight = 20.sp,
            color = SylvieColors.textSecondary,
            modifier = Modifier.padding(top = 6.dp),
        )
        if (receiver.postalCode.isNotBlank()) {
            Text("邮编：${receiver.postalCode}", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
        }
    }

    if (state.relatedAfterSales.isNotEmpty()) {
        OrderSectionCard(title = "售后记录（${state.relatedAfterSales.size}）") {
            state.relatedAfterSales.forEachIndexed { index, record ->
                AfterSaleRecordRow(
                    record = record,
                    onClick = { navigator.navigate(AfterSaleDetailDestination(record.afterSaleNo)) },
                )
                if (index != state.relatedAfterSales.lastIndex) SylvieDivider()
            }
        }
    }

    OrderItemsCard(order = order, state = state, navigator = navigator)

    OrderAmountsCard(order = order)
    OrderInfoCard(order = order)

    if (order.invoice != null || OrderRules.canApplyInvoice(order)) {
        OrderInvoiceCard(order = order, onApplyInvoice = onApplyInvoice)
    }

    if (order.statusLogs.isNotEmpty()) {
        OrderSectionCard(title = "订单进度") {
            order.statusLogs.forEachIndexed { index, log ->
                Row(modifier = Modifier.fillMaxWidth().padding(bottom = if (index == order.statusLogs.lastIndex) 0.dp else 14.dp)) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(18.dp)) {
                        Box(
                            modifier = Modifier
                                .size(if (index == order.statusLogs.lastIndex) 10.dp else 8.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(if (index == order.statusLogs.lastIndex) SylvieColors.brand500 else SylvieColors.ink300),
                        )
                        if (index != order.statusLogs.lastIndex) {
                            Box(modifier = Modifier.width(1.5.dp).height(38.dp).background(SylvieColors.border))
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            OrderLabels.orderActionText(log.action),
                            fontSize = 13.sp,
                            fontWeight = if (index == order.statusLogs.lastIndex) FontWeight.Medium else FontWeight.Normal,
                            color = if (index == order.statusLogs.lastIndex) SylvieColors.text else SylvieColors.textSecondary,
                        )
                        if (log.reason.isNotBlank()) {
                            Text(log.reason, fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                        }
                        Text(
                            TimeUtils.formatDateTime(log.createdAt),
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
private fun OrderStatusSummaryCard(
    order: OrderDetailDto,
    actions: List<DetailAction>,
    busy: Boolean,
    onService: () -> Unit,
    onExpired: () -> Unit,
    verticalActions: Boolean,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    OrderLabels.orderStatus(order.orderStatus),
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = SylvieColors.text,
                    modifier = Modifier.weight(1f),
                )
                OrderStatusTag(order.orderStatus)
            }
            when (order.orderStatus) {
                OrderStatus.PENDING_PAY -> {
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("剩余支付时间 ", fontSize = 12.sp, color = SylvieColors.textSecondary)
                        CountdownText(
                            deadlineIso = order.payDeadline,
                            expiredText = "支付已超时",
                            onExpired = onExpired,
                        )
                    }
                    Text("超时未支付订单将自动关闭", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                }
                OrderStatus.CANCELLED -> {
                    if (order.cancelReason.isNotBlank()) {
                        Text("取消原因：${order.cancelReason}", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
                    }
                }
                OrderStatus.COMPLETED -> {
                    if (order.finishedAt != null) {
                        Text("完成时间：${TimeUtils.formatDateTime(order.finishedAt)}", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
                    }
                }
                OrderStatus.AFTER_SALE -> {
                    Text("订单正在售后处理中，可在下方查看售后记录", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
                }
                else -> Unit
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.Bottom) {
                Text("应付金额", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp))
                Spacer(Modifier.width(6.dp))
                PriceText(order.payAmount, size = PriceSize.Medium)
            }
            Spacer(Modifier.height(10.dp))
            CopyableText(text = order.orderNo, label = "订单号")
            Spacer(Modifier.height(4.dp))
            Text("下单时间：${TimeUtils.formatDateTime(order.createdAt)}", fontSize = 12.sp, color = SylvieColors.textMuted)
            if (order.paidAt != null) {
                Text("支付时间：${TimeUtils.formatDateTime(order.paidAt)}", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
            }
            Spacer(Modifier.height(10.dp))
            SylvieTextLink("联系客服", onClick = onService)
            if (actions.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                if (verticalActions) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        actions.forEach { action ->
                            SylvieButton(
                                text = action.label,
                                onClick = action.onClick,
                                enabled = !busy,
                                variant = when {
                                    action.primary -> SylvieButtonVariant.Primary
                                    action.destructive -> SylvieButtonVariant.Outline
                                    else -> SylvieButtonVariant.Outline
                                },
                                size = SylvieButtonSize.Medium,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                } else {
                    OrderActionButtons(actions = actions, busy = busy)
                }
            }
        }
    }
}

@Composable
private fun OrderActionButtons(actions: List<DetailAction>, busy: Boolean, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        actions.forEach { action ->
            SylvieButton(
                text = action.label,
                onClick = action.onClick,
                enabled = !busy,
                variant = if (action.primary) SylvieButtonVariant.Primary else SylvieButtonVariant.Outline,
                size = SylvieButtonSize.Small,
            )
        }
    }
}

@Composable
private fun OrderDetailActionBar(actions: List<DetailAction>, busy: Boolean) {
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val rowWidth = if (expanded) 1200.dp else Dp.Unspecified
    ReportScreenFooter(66.dp)
    Surface(color = SylvieColors.surface, shadowElevation = 8.dp, modifier = Modifier.fillMaxWidth()) {
        Column {
            SylvieDivider()
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                Row(
                    modifier = (if (expanded) Modifier.widthIn(max = rowWidth) else Modifier)
                        .fillMaxWidth()
                        .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    actions.forEach { action ->
                        SylvieButton(
                            text = action.label,
                            onClick = action.onClick,
                            enabled = !busy,
                            variant = if (action.primary) SylvieButtonVariant.Primary else SylvieButtonVariant.Outline,
                            size = SylvieButtonSize.Medium,
                            modifier = if (action.primary) Modifier.weight(1f) else Modifier,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun OrderSectionCard(
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    SylvieCard(modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text(title, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(10.dp))
            content()
        }
    }
}

@Composable
private fun OrderLogisticsCard(
    order: OrderDetailDto,
    logistics: LogisticsResponse?,
    expanded: Boolean,
    loading: Boolean,
    error: String?,
    onToggle: () -> Unit,
    onRetry: () -> Unit,
) {
    OrderSectionCard(title = "物流信息") {
        val latest = order.deliveries.lastOrNull()
        if (latest == null) {
            Text("商家正在备货，暂未发货，请耐心等待", fontSize = 13.sp, color = SylvieColors.textMuted)
            if (order.autoConfirmAt != null) {
                Text("预计自动确认收货时间：${TimeUtils.formatDateTime(order.autoConfirmAt)}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
            }
        } else {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(latest.companyName.ifBlank { "快递公司" }, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    CopyableText(text = latest.trackingNo, label = "运单号", modifier = Modifier.padding(top = 4.dp))
                }
                SylvieTag(
                    text = when (order.deliveryStatus) {
                        2 -> "已签收"
                        1 -> "已发货"
                        else -> "待发货"
                    },
                    tone = if (order.deliveryStatus == 2) TagTone.Success else TagTone.Info,
                )
            }
            Spacer(Modifier.height(6.dp))
            SylvieTextLink(if (expanded) "收起物流轨迹" else "查看物流轨迹", onClick = onToggle)
            if (expanded) {
                Spacer(Modifier.height(10.dp))
                SylvieDivider()
                Spacer(Modifier.height(12.dp))
                when {
                    loading -> LoadingState(text = "正在获取物流轨迹...")
                    error != null -> ErrorState(message = error, onRetry = onRetry)
                    logistics != null -> LogisticsContent(logistics)
                    else -> Text("暂无物流信息", fontSize = 13.sp, color = SylvieColors.textMuted)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OrderItemsCard(
    order: OrderDetailDto,
    state: OrderDetailUiState,
    navigator: com.sylvie.shop.client.navigation.AppNavigator,
) {
    OrderSectionCard(title = "商品信息（${order.items.sumOf { it.quantity }} 件）") {
        order.items.forEachIndexed { index, item ->
            OrderItemRow(order = order, item = item, related = state.relatedAfterSales, navigator = navigator)
            if (index != order.items.lastIndex) {
                Spacer(Modifier.height(12.dp))
                SylvieDivider()
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OrderItemRow(
    order: OrderDetailDto,
    item: OrderItemDetailDto,
    related: List<AfterSaleListItemDto>,
    navigator: com.sylvie.shop.client.navigation.AppNavigator,
) {
    val activeAfterSale = OrderRules.activeAfterSaleForItem(order.orderNo, item.id, related)
    val canApplyAfterSale = OrderRules.canApplyAfterSaleForItem(order, item, related)
    val canReview = OrderRules.canReviewItem(order, item)
    val specText = item.specValues.values.filter { it.isNotBlank() }.joinToString(" / ").ifBlank { item.skuName }

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { navigator.navigate(ProductDestination(item.productId)) }
                .pointerHoverIcon(PointerIcon.Hand),
            verticalAlignment = Alignment.Top,
        ) {
            SylvieImage(
                url = item.imageUrl,
                contentDescription = item.productName,
                modifier = Modifier.size(76.dp).clip(RoundedCornerShape(8.dp)),
                cornerRadius = 8.dp,
            )
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    item.productName,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.text,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (specText.isNotBlank()) {
                    Text(specText, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 3.dp))
                }
                Row(modifier = Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("${Money.format(item.price, symbol = true)}", fontSize = 12.sp, color = SylvieColors.textSecondary)
                    if (Money.parseCents(item.originalPrice) > Money.parseCents(item.price)) {
                        Spacer(Modifier.width(6.dp))
                        StrikePrice(item.originalPrice)
                    }
                    Spacer(Modifier.width(8.dp))
                    Text("×${item.quantity}", fontSize = 12.sp, color = SylvieColors.textMuted)
                    Spacer(Modifier.weight(1f))
                    Text("小计 ${Money.format(item.payAmount, symbol = true)}", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                }
            }
        }
        val tags = buildList {
            if (activeAfterSale != null) add("售后中" to TagTone.Brand)
            if (item.refundedQty > 0) add("已退 ${item.refundedQty} 件" to TagTone.Neutral)
            if (item.reviewed) add("已评价" to TagTone.Success)
        }
        if (tags.isNotEmpty() || activeAfterSale != null || canApplyAfterSale || canReview) {
            Spacer(Modifier.height(8.dp))
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                tags.forEach { (label, tone) -> SylvieTag(label, tone, small = true) }
                if (activeAfterSale != null) {
                    ActionLinkButton("查看售后") {
                        navigator.navigate(AfterSaleDetailDestination(activeAfterSale.afterSaleNo))
                    }
                }
                if (canReview) {
                    ActionLinkButton("评价商品", primary = true) {
                        navigator.navigate(ReviewCreateDestination(order.orderNo, item.id))
                    }
                }
                if (canApplyAfterSale && activeAfterSale == null) {
                    ActionLinkButton("申请售后") {
                        navigator.navigate(AfterSaleApplyDestination(order.orderNo, item.id))
                    }
                }
            }
        }
    }
}

@Composable
private fun ActionLinkButton(label: String, primary: Boolean = false, onClick: () -> Unit) {
    SylvieButton(
        text = label,
        onClick = onClick,
        variant = if (primary) SylvieButtonVariant.Soft else SylvieButtonVariant.Outline,
        size = SylvieButtonSize.Small,
    )
}

@Composable
private fun OrderAmountsCard(order: OrderDetailDto) {
    OrderSectionCard(title = "金额明细") {
        AmountRow("商品总额", Money.format(order.goodsAmount, symbol = true))
        AmountRow("运费", if (Money.parseCents(order.freightAmount) <= 0L) "免运费" else Money.format(order.freightAmount, symbol = true))
        if (Money.parseCents(order.couponAmount) > 0L) {
            AmountRow("优惠券", "-${Money.format(order.couponAmount, symbol = true)}", color = SylvieColors.brand600)
        }
        if (Money.parseCents(order.pointAmount) > 0L) {
            AmountRow("积分抵扣（${order.pointsUsed} 积分）", "-${Money.format(order.pointAmount, symbol = true)}", color = SylvieColors.brand600)
        }
        val extraDiscount = (Money.parseCents(order.discountAmount) - Money.parseCents(order.couponAmount) - Money.parseCents(order.pointAmount)).coerceAtLeast(0L)
        if (extraDiscount > 0L) {
            AmountRow("活动/会员优惠", "-${Money.formatCents(extraDiscount, symbol = true)}", color = SylvieColors.brand600)
        }
        if (Money.parseCents(order.refundedAmount) > 0L) {
            AmountRow("已退款", "-${Money.format(order.refundedAmount, symbol = true)}", color = SylvieColors.danger600)
        }
        Spacer(Modifier.height(6.dp))
        SylvieDivider()
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.Bottom) {
            Text("实付金额", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
            Spacer(Modifier.weight(1f))
            PriceText(order.payAmount, size = PriceSize.Medium)
        }
    }
}

@Composable
private fun AmountRow(label: String, value: String, color: androidx.compose.ui.graphics.Color = SylvieColors.text) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, fontSize = 13.sp, color = SylvieColors.textSecondary, modifier = Modifier.weight(1f))
        Text(value, fontSize = 13.sp, color = color)
    }
}

@Composable
private fun OrderInfoCard(order: OrderDetailDto) {
    OrderSectionCard(title = "订单信息") {
        CopyableText(text = order.orderNo, label = "订单编号", modifier = Modifier.padding(bottom = 6.dp))
        InfoRow("下单时间", TimeUtils.formatDateTime(order.createdAt))
        if (order.paidAt != null) InfoRow("支付时间", TimeUtils.formatDateTime(order.paidAt))
        if (order.deliveredAt != null) InfoRow("发货时间", TimeUtils.formatDateTime(order.deliveredAt))
        if (order.receivedAt != null) InfoRow("收货时间", TimeUtils.formatDateTime(order.receivedAt))
        if (order.finishedAt != null) InfoRow("完成时间", TimeUtils.formatDateTime(order.finishedAt))
        if (order.cancelledAt != null) InfoRow("取消时间", TimeUtils.formatDateTime(order.cancelledAt))
        InfoRow("支付方式", OrderLabels.payMethodText(order.payMethod))
        InfoRow("配送状态", OrderLabels.deliveryStatusText(order.deliveryStatus))
        InfoRow("订单来源", OrderLabels.orderSourceText(order.source))
        if (order.buyerRemark.isNotBlank()) InfoParagraph("买家备注", order.buyerRemark)
        if (order.extendCount > 0) InfoRow("延长收货", "已延长 ${order.extendCount} 次")
    }
}

@Composable
private fun OrderInvoiceCard(order: OrderDetailDto, onApplyInvoice: () -> Unit) {
    OrderSectionCard(title = "发票信息") {
        val invoice = order.invoice
        if (invoice != null) {
            InfoRow("发票类型", OrderLabels.invoiceTypeText(invoice.type))
            InfoRow("发票抬头", invoice.title)
            if (invoice.taxNo.isNotBlank()) InfoRow("税号", invoice.taxNo)
            InfoRow("接收邮箱", invoice.email)
            InfoRow("开票金额", Money.format(invoice.amount, symbol = true))
            InfoRow("开票状态", OrderLabels.invoiceStatusText(invoice.status))
            if (invoice.invoicedAt != null) InfoRow("开票时间", TimeUtils.formatDateTime(invoice.invoicedAt))
            if (invoice.remark.isNotBlank()) InfoParagraph("备注", invoice.remark)
        } else {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("本订单尚未申请发票", fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.weight(1f))
                SylvieButton(
                    text = "申请发票",
                    onClick = onApplyInvoice,
                    variant = SylvieButtonVariant.Soft,
                    size = SylvieButtonSize.Small,
                )
            }
        }
    }
}

@Composable
private fun InvoiceApplyDialog(
    loading: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (type: Int, title: String, taxNo: String?, email: String) -> Unit,
) {
    var type by remember { mutableStateOf(1) }
    var title by remember { mutableStateOf("") }
    var taxNo by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var errors by remember { mutableStateOf(mapOf<String, String>()) }

    fun validate(): Boolean {
        val map = mutableMapOf<String, String>()
        if (title.trim().isEmpty()) map["title"] = "请输入发票抬头"
        else if (title.trim().length > 128) map["title"] = "发票抬头不能超过 128 个字符"
        if (type == 2) {
            if (taxNo.trim().isEmpty()) map["taxNo"] = "请输入企业税号"
            else if (taxNo.trim().length > 32) map["taxNo"] = "税号不能超过 32 个字符"
        }
        val trimmedEmail = email.trim()
        if (trimmedEmail.isEmpty()) map["email"] = "请输入接收邮箱"
        else if (!Regex("""^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$""").matches(trimmedEmail)) map["email"] = "请输入正确的邮箱地址"
        errors = map
        return map.isEmpty()
    }

    SylvieModalSheet(title = "申请发票", onDismiss = { if (!loading) onDismiss() }) {
        Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                InvoiceTypeChip("个人", selected = type == 1) { type = 1 }
                InvoiceTypeChip("企业", selected = type == 2) { type = 2 }
            }
            SylvieTextField(
                value = title,
                onValueChange = { title = it.take(128) },
                label = "发票抬头 *",
                placeholder = if (type == 1) "个人姓名" else "公司名称",
                error = errors["title"],
                enabled = !loading,
            )
            if (type == 2) {
                SylvieTextField(
                    value = taxNo,
                    onValueChange = { taxNo = it.take(32) },
                    label = "企业税号 *",
                    placeholder = "请输入纳税人识别号",
                    error = errors["taxNo"],
                    enabled = !loading,
                )
            }
            SylvieTextField(
                value = email,
                onValueChange = { email = it.take(128) },
                label = "接收邮箱 *",
                placeholder = "用于接收电子发票",
                error = errors["email"],
                enabled = !loading,
                keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Email),
            )
            Spacer(Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(
                    text = "取消",
                    onClick = onDismiss,
                    enabled = !loading,
                    variant = SylvieButtonVariant.Outline,
                    modifier = Modifier.weight(1f),
                )
                SylvieButton(
                    text = "提交申请",
                    onClick = {
                        if (validate()) {
                            onSubmit(type, title.trim(), taxNo.trim().ifBlank { null }, email.trim())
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
private fun InvoiceTypeChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(10.dp),
        color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
        contentColor = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
        modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
    ) {
        Text(label, fontSize = 13.sp, fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal, modifier = Modifier.padding(horizontal = 18.dp, vertical = 8.dp))
    }
}
