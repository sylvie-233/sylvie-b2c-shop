package com.sylvie.shop.client.order.ui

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ShoppingCart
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.contract.model.OrderListItemDto
import com.sylvie.shop.client.contract.model.RebuyResponse
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AfterSaleApplyDestination
import com.sylvie.shop.client.navigation.AfterSaleListDestination
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.OrderDetailDestination
import com.sylvie.shop.client.navigation.PayDestination
import com.sylvie.shop.client.navigation.ReviewCreateDestination
import com.sylvie.shop.client.order.domain.OrderLabels
import com.sylvie.shop.client.order.domain.OrderStatus
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadMoreEffect
import com.sylvie.shop.client.ui.components.LoadMoreFooter
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieIconButton
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTabItem
import com.sylvie.shop.client.ui.components.SylvieTabs
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import org.koin.compose.koinInject
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

private val ORDER_TABS: List<Pair<String, Int?>> = listOf(
    "全部" to null,
    "待付款" to 0,
    "待发货" to 1,
    "待收货" to 2,
    "已完成" to 3,
    "售后中" to 5,
)

private sealed interface OrderConfirmAction {
    data class Cancel(val orderNo: String) : OrderConfirmAction
    data class ConfirmReceipt(val orderNo: String) : OrderConfirmAction
}

private data class OrderListButton(
    val label: String,
    val primary: Boolean = false,
    val onClick: () -> Unit,
)

@Composable
fun OrderListScreen(initialStatus: Int? = null) {
    val viewModel: OrderListViewModel = koinViewModel(
        key = "order-list-${initialStatus ?: "all"}",
        parameters = { parametersOf(OrderListArgs(initialStatus)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val listState = rememberLazyListState()

    var confirmAction by remember { mutableStateOf<OrderConfirmAction?>(null) }
    var rebuyResult by remember { mutableStateOf<RebuyResponse?>(null) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is OrderListEvent.ShowMessage -> messenger.show(event.message)
                is OrderListEvent.ShowRebuy -> rebuyResult = event.result
            }
        }
    }

    val selectedTabIndex = ORDER_TABS.indexOfFirst { it.second == state.status }.coerceAtLeast(0)
    val tabItems = ORDER_TABS.map { (label, status) ->
        SylvieTabItem(label = label, badge = state.counts?.countFor(status)?.takeIf { it > 0 })
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "我的订单",
            onBack = { navigator.pop() },
            actions = {
                SylvieIconButton(
                    icon = Icons.Default.Refresh,
                    contentDescription = "刷新订单",
                    onClick = { viewModel.refresh() },
                    tint = SylvieColors.textSecondary,
                )
            },
        )
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Box(
                modifier = Modifier
                    .widthIn(max = 1000.dp)
                    .fillMaxWidth()
                    .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 10.dp),
            ) {
                SylvieTabs(
                    items = tabItems,
                    selectedIndex = selectedTabIndex,
                    onSelect = { index -> viewModel.selectStatus(ORDER_TABS[index].second) },
                )
            }
        }

        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.items.isEmpty() -> LoadingState()
                state.error != null && state.items.isEmpty() -> ErrorState(
                    message = state.error.orEmpty(),
                    onRetry = { viewModel.load() },
                )
                state.items.isEmpty() -> EmptyState(
                    title = "暂无订单",
                    description = if (state.status != null) "当前状态下没有订单，看看其他订单吧" else "还没有下单记录，去挑选喜欢的商品吧",
                    actionText = if (state.status != null) "查看全部订单" else "去逛逛",
                    onAction = {
                        if (state.status != null) viewModel.selectStatus(null) else navigator.switchTab(AppTab.HOME)
                    },
                    icon = Icons.Default.ShoppingCart,
                )
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.widthIn(max = 1000.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(
                        start = if (expanded) 20.dp else 12.dp,
                        end = if (expanded) 20.dp else 12.dp,
                        top = 4.dp,
                        bottom = 20.dp,
                    ),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.items, key = { it.orderNo }) { order ->
                        OrderListCard(
                            order = order,
                            busy = state.busyOrderNo == order.orderNo,
                            anyBusy = state.busyOrderNo != null,
                            onOpen = { navigator.navigate(OrderDetailDestination(order.orderNo)) },
                            onPay = { navigator.navigate(PayDestination(order.orderNo)) },
                            onCancel = { confirmAction = OrderConfirmAction.Cancel(order.orderNo) },
                            onConfirmReceipt = { confirmAction = OrderConfirmAction.ConfirmReceipt(order.orderNo) },
                            onExtend = { viewModel.extendReceipt(order.orderNo) },
                            onAfterSale = { navigator.navigate(AfterSaleApplyDestination(order.orderNo)) },
                            onLogistics = { viewModel.openLogistics(order.orderNo) },
                            onRebuy = { viewModel.rebuy(order.orderNo) },
                            onReview = { navigator.navigate(ReviewCreateDestination(order.orderNo)) },
                            onViewAfterSales = { navigator.navigate(AfterSaleListDestination()) },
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

    when (val action = confirmAction) {
        is OrderConfirmAction.Cancel -> ConfirmDialog(
            title = "取消订单",
            message = "确定取消该订单吗？取消后库存与优惠将退回。",
            confirmText = "确认取消",
            destructive = true,
            loading = state.busyOrderNo == action.orderNo,
            onConfirm = {
                confirmAction = null
                viewModel.cancelOrder(action.orderNo)
            },
            onDismiss = { confirmAction = null },
        )
        is OrderConfirmAction.ConfirmReceipt -> ConfirmDialog(
            title = "确认收货",
            message = "请确认已收到商品且无问题，确认后订单将完成。",
            confirmText = "确认收货",
            loading = state.busyOrderNo == action.orderNo,
            onConfirm = {
                confirmAction = null
                viewModel.confirmReceipt(action.orderNo)
            },
            onDismiss = { confirmAction = null },
        )
        null -> Unit
    }

    rebuyResult?.let { result ->
        RebuyResultDialog(
            result = result,
            onDismiss = { rebuyResult = null },
            onGoCart = {
                rebuyResult = null
                navigator.switchTab(AppTab.CART)
            },
        )
    }

    state.logisticsOrderNo?.let { orderNo ->
        LogisticsSheet(
            orderNo = orderNo,
            loading = state.logisticsLoading,
            data = state.logistics,
            onRetry = { viewModel.openLogistics(orderNo) },
            onDismiss = { viewModel.closeLogistics() },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OrderListCard(
    order: OrderListItemDto,
    busy: Boolean,
    anyBusy: Boolean,
    onOpen: () -> Unit,
    onPay: () -> Unit,
    onCancel: () -> Unit,
    onConfirmReceipt: () -> Unit,
    onExtend: () -> Unit,
    onAfterSale: () -> Unit,
    onLogistics: () -> Unit,
    onRebuy: () -> Unit,
    onReview: () -> Unit,
    onViewAfterSales: () -> Unit,
) {
    val buttons = buildList {
        when (order.orderStatus) {
            OrderStatus.PENDING_PAY -> {
                if (order.actions.canCancel) add(OrderListButton("取消订单", onClick = onCancel))
                add(OrderListButton("去支付", primary = true, onClick = onPay))
            }
            OrderStatus.PENDING_DELIVER -> {
                if (order.actions.canAfterSale) add(OrderListButton("申请售后", onClick = onAfterSale))
                add(OrderListButton("查看详情", primary = true, onClick = onOpen))
            }
            OrderStatus.PENDING_RECEIVE -> {
                add(OrderListButton("查看物流", onClick = onLogistics))
                if (order.actions.canExtend) add(OrderListButton("延长收货", onClick = onExtend))
                if (order.actions.canAfterSale) add(OrderListButton("申请售后", onClick = onAfterSale))
                add(OrderListButton("确认收货", primary = true, onClick = onConfirmReceipt))
            }
            OrderStatus.COMPLETED -> {
                add(OrderListButton("查看物流", onClick = onLogistics))
                if (order.actions.canAfterSale) add(OrderListButton("申请售后", onClick = onAfterSale))
                add(OrderListButton("评价晒单", onClick = onReview))
                add(OrderListButton("再次购买", primary = true, onClick = onRebuy))
            }
            OrderStatus.CANCELLED -> add(OrderListButton("再次购买", primary = true, onClick = onRebuy))
            OrderStatus.AFTER_SALE -> {
                add(OrderListButton("查看物流", onClick = onLogistics))
                add(OrderListButton("查看售后", onClick = onViewAfterSales))
                add(OrderListButton("查看详情", primary = true, onClick = onOpen))
            }
            else -> add(OrderListButton("查看详情", primary = true, onClick = onOpen))
        }
    }

    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onOpen) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "订单号 ${order.orderNo}",
                    fontSize = 12.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                OrderStatusTag(order.orderStatus)
            }
            Text(
                TimeUtils.formatDateTime(order.createdAt),
                fontSize = 11.sp,
                color = SylvieColors.textMuted,
                modifier = Modifier.padding(top = 4.dp),
            )
            Spacer(Modifier.height(10.dp))
            SylvieDivider()
            Spacer(Modifier.height(10.dp))
            order.items.take(2).forEachIndexed { index, goods ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = if (index == order.items.take(2).lastIndex) 0.dp else 8.dp)
                        .clickable(onClick = onOpen)
                        .pointerHoverIcon(PointerIcon.Hand),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SylvieImage(
                        url = goods.imageUrl,
                        contentDescription = goods.productName,
                        modifier = Modifier.size(56.dp).clip(RoundedCornerShape(8.dp)),
                        cornerRadius = 8.dp,
                    )
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            goods.productName,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = SylvieColors.text,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (goods.skuName.isNotBlank()) {
                            Text(
                                goods.skuName,
                                fontSize = 11.sp,
                                color = SylvieColors.textMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                        }
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("${Money.format(goods.price, symbol = true)}", fontSize = 12.sp, color = SylvieColors.text)
                        Text("×${goods.quantity}", fontSize = 11.sp, color = SylvieColors.textMuted)
                    }
                }
            }
            if (order.items.size > 2) {
                Text(
                    "另有 ${order.items.size - 2} 种商品",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            if (order.cancelReason.isNotBlank() && order.orderStatus == OrderStatus.CANCELLED) {
                Text(
                    "取消原因：${order.cancelReason}",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("共 ${order.totalQuantity} 件商品", fontSize = 12.sp, color = SylvieColors.textMuted)
                Spacer(Modifier.weight(1f))
                Text("实付 ", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 1.dp))
                PriceText(order.payAmount, size = PriceSize.Small)
            }
            if (buttons.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    buttons.forEach { button ->
                        SylvieButton(
                            text = button.label,
                            onClick = button.onClick,
                            enabled = !anyBusy,
                            loading = busy && button.primary && anyBusy,
                            variant = if (button.primary) SylvieButtonVariant.Primary else SylvieButtonVariant.Outline,
                            size = SylvieButtonSize.Small,
                        )
                    }
                }
            }
        }
    }
}
