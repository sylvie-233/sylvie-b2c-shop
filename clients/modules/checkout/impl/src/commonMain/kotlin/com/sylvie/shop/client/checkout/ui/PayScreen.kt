package com.sylvie.shop.client.checkout.ui

import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.checkout.domain.CheckoutLabels
import com.sylvie.shop.client.checkout.domain.CheckoutMath
import com.sylvie.shop.client.contract.model.OrderDetailDto
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.OrderDetailDestination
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
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

@Composable
fun PayScreen(orderNo: String) {
    val viewModel: PayViewModel = koinViewModel(
        key = "pay-$orderNo",
        parameters = { parametersOf(orderNo) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    var showCancelConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is PayEvent.Paid -> {
                    messenger.show("支付成功")
                    navigator.replace(OrderDetailDestination(event.orderNo))
                }
                is PayEvent.OpenOrder -> {
                    if (event.paid) messenger.show("支付成功")
                    navigator.replace(OrderDetailDestination(event.orderNo))
                }
                is PayEvent.OrderCancelled -> {
                    messenger.show("订单已取消")
                    navigator.replace(OrderDetailDestination(event.orderNo))
                }
                is PayEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "收银台", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val order = state.order
            when {
                state.loading && order == null -> LoadingState()
                state.notFound -> EmptyState(
                    title = "订单不存在或无权查看",
                    description = "请返回订单列表查看",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                )
                order == null -> ErrorState(
                    message = state.error ?: "订单加载失败",
                    onRetry = { viewModel.load() },
                )
                order.orderStatus == 4 -> Column(
                    modifier = Modifier.fillMaxWidth().padding(top = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    EmptyState(
                        title = "订单已取消",
                        description = "库存与优惠已退回，可到订单列表查看详情",
                        actionText = "查看订单",
                        onAction = { navigator.replace(OrderDetailDestination(orderNo)) },
                        icon = Icons.Default.ShoppingCart,
                    )
                    SylvieTextLink("返回首页", onClick = { navigator.resetToTab(AppTab.HOME) })
                }
                expanded -> Box(
                    modifier = Modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 12.dp),
                    contentAlignment = Alignment.TopCenter,
                ) {
                    Row(
                        modifier = Modifier.widthIn(max = 1200.dp).fillMaxWidth().fillMaxSize(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            PayHeaderCard(order = order, state = state, onExpired = viewModel::onDeadlineExpired)
                            PayMethodCard(state = state, onRefresh = viewModel::refreshStatus)
                            PayOrderItemsCard(order = order)
                            PayOrderInfoCard(order = order, state = state, onCancel = { showCancelConfirm = true })
                            Spacer(Modifier.height(6.dp))
                        }
                        // 桌面端右侧固定汇总与支付按钮，避免主操作被长商品清单挤到首屏之外
                        Column(modifier = Modifier.width(320.dp)) {
                            if (order.orderStatus == 0) {
                                PayDesktopSubmitCard(state = state, onPay = viewModel::pay)
                            } else {
                                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                                        Text("订单状态", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                                        Spacer(Modifier.height(6.dp))
                                        Text(
                                            if (state.redirecting) "支付已确认，正在跳转..." else "当前订单无需支付",
                                            fontSize = 13.sp,
                                            color = SylvieColors.textSecondary,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                else -> Column(
                    modifier = Modifier
                        .widthIn(max = 860.dp)
                        .fillMaxWidth()
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    PayHeaderCard(
                        order = order,
                        state = state,
                        onExpired = viewModel::onDeadlineExpired,
                    )
                    PayMethodCard(
                        state = state,
                        onRefresh = viewModel::refreshStatus,
                    )
                    PayOrderItemsCard(order = order)
                    PayOrderInfoCard(
                        order = order,
                        state = state,
                        onCancel = { showCancelConfirm = true },
                    )
                    Spacer(Modifier.height(6.dp))
                }
            }
        }
        if (!expanded && state.order?.orderStatus == 0) {
            PayBottomBar(state = state, onPay = viewModel::pay)
        }
    }

    if (showCancelConfirm) {
        ConfirmDialog(
            title = "取消订单",
            message = "确定取消该订单吗？取消后库存与优惠将退回。",
            confirmText = "确认取消",
            destructive = true,
            loading = state.cancelling,
            onConfirm = {
                showCancelConfirm = false
                viewModel.cancelOrder()
            },
            onDismiss = { if (!state.cancelling) showCancelConfirm = false },
        )
    }
}

@Composable
private fun PayHeaderCard(order: OrderDetailDto, state: PayUiState, onExpired: () -> Unit) {
    Surface(color = SylvieColors.surface, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text("应付金额", fontSize = 12.sp, color = SylvieColors.textMuted)
            Spacer(Modifier.height(4.dp))
            PriceText(order.payAmount, size = PriceSize.Large)
            Spacer(Modifier.height(8.dp))
            if (order.orderStatus == 0) {
                if (state.expired) {
                    Text("支付已超时，订单超时后将自动关闭", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.danger600)
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("支付剩余时间  ", fontSize = 12.sp, color = SylvieColors.textSecondary)
                        CountdownText(
                            deadlineIso = order.payDeadline,
                            expiredText = "支付已超时",
                            color = SylvieColors.danger600,
                            fontSize = 14,
                            onExpired = onExpired,
                        )
                    }
                }
            }
            if (state.paying || state.creatingPayment) {
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp, color = SylvieColors.brand500)
                    Spacer(Modifier.width(6.dp))
                    Text("正在确认支付结果，请稍候...", fontSize = 12.sp, color = SylvieColors.brand600)
                }
            }
            Spacer(Modifier.height(8.dp))
            Text("订单号 ${order.orderNo}", fontSize = 11.sp, color = SylvieColors.textMuted)
        }
    }
}

@Composable
private fun PayMethodCard(state: PayUiState, onRefresh: () -> Unit) {
    val payment = state.payment
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("支付方式", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFFE8F8EF)),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("微", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Color(0xFF07C160))
                }
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(CheckoutLabels.paymentChannel(state.channel), fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                    Text(
                        if (payment == null || payment.mock) "模拟支付渠道（本地演示环境）" else "在线支付渠道",
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                SylvieTag(
                    text = payment?.statusText?.ifBlank { CheckoutLabels.paymentStatus(payment.status) }
                        ?: if (state.expired) "已超时" else "待支付",
                    tone = when (payment?.status) {
                        1 -> TagTone.Success
                        2 -> TagTone.Neutral
                        else -> if (state.expired) TagTone.Danger else TagTone.Warning
                    },
                )
            }
            if (payment != null) {
                Spacer(Modifier.height(10.dp))
                SylvieDivider()
                Spacer(Modifier.height(10.dp))
                CopyableText(text = payment.paymentNo, label = "支付单号")
                if (payment.paidAt != null) {
                    Text("支付时间：${TimeUtils.formatDateTime(payment.paidAt)}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (payment == null) "点击确认支付后将创建支付单" else "完成支付后如状态未更新，可手动刷新",
                    fontSize = 11.sp,
                    color = SylvieColors.textMuted,
                    modifier = Modifier.weight(1f),
                )
                SylvieTextLink(
                    text = if (state.confirming) "查询中..." else "刷新支付状态",
                    onClick = { if (!state.confirming) onRefresh() },
                )
            }
        }
    }
}

@Composable
private fun PayOrderItemsCard(order: OrderDetailDto) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("订单商品", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(8.dp))
            order.items.take(3).forEachIndexed { index, item ->
                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SylvieImage(
                        url = item.imageUrl,
                        contentDescription = item.productName,
                        modifier = Modifier.size(52.dp).clip(RoundedCornerShape(8.dp)),
                        cornerRadius = 8.dp,
                    )
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(item.productName, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        val spec = item.specValues.values.filter { it.isNotBlank() }.joinToString(" / ").ifBlank { item.skuName }
                        if (spec.isNotBlank()) {
                            Text(spec, fontSize = 11.sp, color = SylvieColors.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
                        }
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("${Money.format(item.price, symbol = true)}", fontSize = 12.sp, color = SylvieColors.text)
                        Text("×${item.quantity}", fontSize = 11.sp, color = SylvieColors.textMuted)
                    }
                }
                if (index != order.items.take(3).lastIndex) SylvieDivider()
            }
            if (order.items.size > 3) {
                Text("另有 ${order.items.size - 3} 种商品，共 ${order.items.sumOf { it.quantity }} 件", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
            }
        }
    }
}

@Composable
private fun PayOrderInfoCard(order: OrderDetailDto, state: PayUiState, onCancel: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("订单信息", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(8.dp))
            CopyableText(text = order.orderNo, label = "订单编号")
            InfoRow("下单时间", TimeUtils.formatDateTime(order.createdAt))
            InfoRow("商品件数", "${order.items.sumOf { it.quantity }} 件")
            InfoRow("商品金额", Money.format(order.goodsAmount, symbol = true))
            InfoRow("运费", if (Money.parseCents(order.freightAmount) <= 0L) "免运费" else Money.format(order.freightAmount, symbol = true))
            val extra = CheckoutMath.extraDiscountCents(order)
            if (extra > 0L) InfoRow("活动优惠", "-${Money.formatCents(extra, symbol = true)}", valueColor = SylvieColors.brand600)
            if (Money.parseCents(order.pointAmount) > 0L) InfoRow("积分抵扣", "-${Money.format(order.pointAmount, symbol = true)}", valueColor = SylvieColors.brand600)
            if (order.buyerRemark.isNotBlank()) InfoParagraph("买家备注", order.buyerRemark)
            if (order.orderStatus == 0 && order.payStatus == 0) {
                Spacer(Modifier.height(6.dp))
                SylvieDivider()
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("不想要了？取消后库存与优惠将退回", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.weight(1f))
                    SylvieTextLink(
                        text = if (state.cancelling) "取消中..." else "取消订单",
                        onClick = { if (!state.cancelling) onCancel() },
                        color = SylvieColors.danger600,
                    )
                }
            }
        }
    }
}

@Composable
private fun PayDesktopSubmitCard(state: PayUiState, onPay: () -> Unit) {
    val order = state.order ?: return
    val enabled = !state.paying && !state.creatingPayment && !state.expired && !state.redirecting && order.orderStatus == 0
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text("合计 ", fontSize = 13.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp))
                    PriceText(order.payAmount, size = PriceSize.Medium)
                }
                Text(
                    if (state.expired) "订单支付已超时，请取消后重新下单"
                    else "确认支付后将创建支付单；本地模拟渠道会自动完成支付",
                    fontSize = 11.sp,
                    color = if (state.expired) SylvieColors.danger600 else SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 3.dp),
                )
            }
            Spacer(Modifier.width(16.dp))
            SylvieButton(
                text = when {
                    state.expired -> "订单已超时"
                    state.paying || state.creatingPayment -> "支付确认中"
                    else -> "确认支付"
                },
                onClick = onPay,
                enabled = enabled,
                loading = state.paying || state.creatingPayment,
                size = SylvieButtonSize.Large,
                modifier = Modifier.width(220.dp),
            )
        }
    }
}

@Composable
private fun PayBottomBar(state: PayUiState, onPay: () -> Unit) {
    val order = state.order ?: return
    val enabled = !state.paying && !state.creatingPayment && !state.expired && !state.redirecting && order.orderStatus == 0
    ReportScreenFooter(70.dp)
    Surface(color = SylvieColors.surface, shadowElevation = 10.dp, modifier = Modifier.fillMaxWidth()) {
        Column {
            SylvieDivider()
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("合计 ", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp))
                        PriceText(order.payAmount, size = PriceSize.Medium)
                    }
                    Text(
                        if (state.expired) "支付已超时" else "共 ${order.items.sumOf { it.quantity }} 件商品",
                        fontSize = 11.sp,
                        color = if (state.expired) SylvieColors.danger600 else SylvieColors.textMuted,
                    )
                }
                SylvieButton(
                    text = when {
                        state.expired -> "订单已超时"
                        state.paying || state.creatingPayment -> "支付确认中"
                        else -> "确认支付"
                    },
                    onClick = onPay,
                    enabled = enabled,
                    loading = state.paying || state.creatingPayment,
                    size = SylvieButtonSize.Large,
                    modifier = Modifier.widthIn(min = 130.dp),
                )
            }
        }
    }
}
