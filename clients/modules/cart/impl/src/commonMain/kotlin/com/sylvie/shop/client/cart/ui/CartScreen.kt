package com.sylvie.shop.client.cart.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.cart.domain.CartLineUi
import com.sylvie.shop.client.cart.domain.CartScreenData
import com.sylvie.shop.client.core.id.randomUuid
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.navigation.CartDestination
import com.sylvie.shop.client.navigation.CheckoutDestination
import com.sylvie.shop.client.navigation.HomeDestination
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.QuantityStepper
import com.sylvie.shop.client.ui.components.StrikePrice
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieScreenContainer
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.components.SylvieTopBar
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalSylvieDimens
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun CartScreen() {
    val viewModel: CartViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val dimens = LocalSylvieDimens.current
    var showClearConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is CartUiEvent.ShowMessage -> messenger.show(event.message)
                is CartUiEvent.Removed -> messenger.show("已删除 ${event.count} 件商品", actionLabel = "撤销") {
                    viewModel.undoRemove()
                }
            }
        }
    }

    val data = state.data

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        if (expanded) {
            CartDesktopHeader(
                data = data,
                managing = state.managing,
                onToggleManaging = viewModel::toggleManaging,
                onClearAll = { showClearConfirm = true },
            )
        } else {
            CartMobileTopBar(
                data = data,
                managing = state.managing,
                onToggleManaging = viewModel::toggleManaging,
                onClearAll = { showClearConfirm = true },
            )
        }

        when {
            state.loading && data == null -> LoadingState(modifier = Modifier.weight(1f))
            state.error != null && data == null -> ErrorState(
                message = state.error.orEmpty(),
                onRetry = { viewModel.load() },
                modifier = Modifier.weight(1f),
            )
            data == null || data.isEmpty -> CartEmptyState(
                isGuest = data?.isGuest ?: true,
                onGoHome = { navigator.switchTab(com.sylvie.shop.client.navigation.AppTab.HOME) },
                onLogin = { navigator.navigate(LoginDestination()) },
                modifier = Modifier.weight(1f),
            )
            expanded -> CartDesktopBody(
                data = data,
                state = state,
                onToggleLine = viewModel::toggleLine,
                onToggleAll = viewModel::toggleAll,
                onQuantityChange = viewModel::changeQuantity,
                onRemoveLine = viewModel::removeLine,
                onRemoveSelected = viewModel::removeSelected,
                onClearInvalid = viewModel::clearInvalid,
                onClearAll = { showClearConfirm = true },
                onCheckout = { checkout(data, navigator) },
                onOpenProduct = { navigator.navigate(ProductDestination(it)) },
                summaryWidth = dimens.desktopSummaryWidth,
            )
            else -> {
                Box(modifier = Modifier.weight(1f)) {
                    CartLineList(
                        data = data,
                        state = state,
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(12.dp),
                        onToggleLine = viewModel::toggleLine,
                        onQuantityChange = viewModel::changeQuantity,
                        onRemoveLine = viewModel::removeLine,
                        onClearInvalid = viewModel::clearInvalid,
                        onOpenProduct = { navigator.navigate(ProductDestination(it)) },
                    )
                }
                CartBottomBar(
                    data = data,
                    state = state,
                    onToggleAll = viewModel::toggleAll,
                    onCheckout = { checkout(data, navigator) },
                    onRemoveSelected = viewModel::removeSelected,
                    onClearAll = { showClearConfirm = true },
                )
            }
        }
    }

    if (showClearConfirm) {
        ConfirmDialog(
            title = "清空购物车",
            message = "确定清空购物车中的全部商品吗？清空后可在提示条中撤销。",
            confirmText = "确认清空",
            destructive = true,
            loading = state.deleting,
            onConfirm = {
                showClearConfirm = false
                viewModel.clearAll()
            },
            onDismiss = { showClearConfirm = false },
        )
    }
}

private fun checkout(data: CartScreenData, navigator: com.sylvie.shop.client.navigation.AppNavigator) {
    // 空选由按钮禁用兜底；游客结算先经登录拦截，登录后自动合并游客车并回到结算页
    val entryId = randomUuid()
    if (data.isGuest) {
        navigator.navigate(CheckoutDestination(entryId = entryId))
    } else {
        navigator.navigate(CheckoutDestination(cartItemIds = data.selectedLines.mapNotNull { it.serverId }, entryId = entryId))
    }
}

@Composable
private fun CartMobileTopBar(
    data: CartScreenData?,
    managing: Boolean,
    onToggleManaging: () -> Unit,
    onClearAll: () -> Unit,
) {
    val hasItems = data != null && !data.isEmpty
    SylvieTopBar(
        title = if (hasItems) "购物车(${data!!.totalQuantity})" else "购物车",
        actions = {
            if (hasItems) {
                if (managing) {
                    SylvieTextLink("清空", onClick = onClearAll, color = SylvieColors.danger600, modifier = Modifier.padding(horizontal = 4.dp))
                }
                SylvieTextLink(
                    text = if (managing) "完成" else "管理",
                    onClick = onToggleManaging,
                    modifier = Modifier.padding(horizontal = 8.dp),
                )
            }
        },
    )
}

@Composable
private fun CartDesktopHeader(
    data: CartScreenData?,
    managing: Boolean,
    onToggleManaging: () -> Unit,
    onClearAll: () -> Unit,
) {
    val hasItems = data != null && !data.isEmpty
    SylvieScreenContainer(modifier = Modifier.padding(top = 14.dp, bottom = 6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("购物车", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
            if (hasItems) {
                Spacer(Modifier.width(8.dp))
                Text("共 ${data!!.totalQuantity} 件商品", fontSize = 13.sp, color = SylvieColors.textMuted)
            }
            Spacer(Modifier.weight(1f))
            if (hasItems) {
                if (managing) {
                    SylvieTextLink("清空购物车", onClick = onClearAll, color = SylvieColors.danger600, modifier = Modifier.padding(end = 12.dp))
                }
                SylvieTextLink(if (managing) "完成管理" else "管理购物车", onClick = onToggleManaging)
            }
        }
    }
}

@Composable
private fun CartEmptyState(
    isGuest: Boolean,
    onGoHome: () -> Unit,
    onLogin: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(24.dp))
        EmptyState(
            title = "购物车还是空的",
            description = if (isGuest) "游客购物车商品在登录后会自动合并到会员账号" else "去挑选一些喜欢的商品吧",
            actionText = "去逛逛",
            onAction = onGoHome,
            icon = Icons.Default.ShoppingCart,
        )
        if (isGuest) {
            SylvieTextLink("已有账号？登录查看购物车", onClick = onLogin, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
private fun CartLineList(
    data: CartScreenData,
    state: CartUiState,
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(12.dp),
    onToggleLine: (CartLineUi) -> Unit,
    onQuantityChange: (CartLineUi, Int) -> Unit,
    onRemoveLine: (CartLineUi) -> Unit,
    onClearInvalid: () -> Unit,
    onOpenProduct: (Long) -> Unit,
    trailingHeader: (@Composable () -> Unit)? = null,
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = contentPadding,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (data.isGuest) {
            item(key = "guest-banner") {
                Surface(
                    color = SylvieColors.info50,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        "当前为游客购物车，结算时会先登录并自动合并商品到会员账号",
                        fontSize = 12.sp,
                        color = SylvieColors.info600,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    )
                }
            }
        }
        item(key = "free-shipping") {
            FreeShippingBanner(data)
        }
        if (data.validLines.isNotEmpty()) {
            item(key = "valid-header") {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("商品信息（${data.validLines.size} 件有效）", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                    Spacer(Modifier.weight(1f))
                    trailingHeader?.invoke()
                }
            }
            items(data.validLines, key = { it.key }) { line ->
                CartLineItem(
                    line = line,
                    managing = state.managing,
                    pending = state.pendingKey == line.key,
                    onToggle = { onToggleLine(line) },
                    onQuantityChange = { onQuantityChange(line, it) },
                    onDelete = { onRemoveLine(line) },
                    onOpenProduct = { onOpenProduct(line.productId) },
                )
            }
        }
        if (data.invalidLines.isNotEmpty()) {
            item(key = "invalid-header") {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("失效商品（${data.invalidLines.size} 件）", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                    Spacer(Modifier.weight(1f))
                    SylvieTextLink("清空失效", onClick = onClearInvalid, color = SylvieColors.textMuted)
                }
            }
            items(data.invalidLines, key = { it.key }) { line ->
                CartLineItem(
                    line = line,
                    managing = true,
                    pending = state.pendingKey == line.key,
                    onToggle = {},
                    onQuantityChange = { },
                    onDelete = { onRemoveLine(line) },
                    onOpenProduct = { onOpenProduct(line.productId) },
                )
            }
        }
        item(key = "bottom-space") { Spacer(Modifier.height(4.dp)) }
    }
}

@Composable
private fun CartLineItem(
    line: CartLineUi,
    managing: Boolean,
    pending: Boolean,
    onToggle: () -> Unit,
    onQuantityChange: (Int) -> Unit,
    onDelete: () -> Unit,
    onOpenProduct: () -> Unit,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth().alpha(if (pending) 0.65f else 1f)) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SylvieCheckbox(
                checked = line.selected && line.valid,
                onCheckedChange = { onToggle() },
                enabled = line.valid && !pending,
            )
            Spacer(Modifier.width(10.dp))
            SylvieImage(
                url = line.imageUrl,
                contentDescription = line.productName,
                modifier = Modifier
                    .size(86.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .clickable(onClick = onOpenProduct)
                    .pointerHoverIcon(PointerIcon.Hand),
                cornerRadius = 10.dp,
            )
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.Top) {
                    Text(
                        text = line.productName,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = if (line.valid) SylvieColors.text else SylvieColors.textMuted,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .weight(1f)
                            .clickable(onClick = onOpenProduct)
                            .pointerHoverIcon(PointerIcon.Hand),
                    )
                    if (!line.valid) {
                        Spacer(Modifier.width(6.dp))
                        SylvieTag("失效", TagTone.Neutral, small = true)
                    }
                }
                if (line.specText.isNotBlank()) {
                    Text(
                        text = line.specText,
                        fontSize = 12.sp,
                        color = SylvieColors.textMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
                if (!line.valid && line.invalidReason.isNotBlank()) {
                    Text(line.invalidReason, fontSize = 11.sp, color = SylvieColors.danger600, modifier = Modifier.padding(top = 3.dp))
                }
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    PriceText(line.effectivePrice, size = PriceSize.Small, color = if (line.valid) SylvieColors.brand600 else SylvieColors.textMuted)
                    if (line.showOriginalPrice) {
                        Spacer(Modifier.width(6.dp))
                        StrikePrice(line.originalPrice)
                    }
                }
                Spacer(Modifier.height(4.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    // 库存提示与步进器单独占一行：360dp 窄屏下价格、划线价、库存提示与步进器不再互相挤压
                    if (line.valid && line.stockAvailable in 1..10) {
                        Text(
                            "仅剩 ${line.stockAvailable} 件",
                            fontSize = 11.sp,
                            color = SylvieColors.warning600,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                    } else {
                        Spacer(Modifier.weight(1f))
                    }
                    if (managing || !line.valid) {
                        SylvieTextLink("删除", onClick = onDelete, color = SylvieColors.danger600)
                    } else {
                        QuantityStepper(
                            value = line.quantity,
                            onValueChange = onQuantityChange,
                            min = 1,
                            max = line.maxQuantity,
                            enabled = !pending,
                            compact = true,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FreeShippingBanner(data: CartScreenData, modifier: Modifier = Modifier) {
    val thresholdCents = Money.parseCents(data.freeShippingThreshold)
    val gapCents = Money.parseCents(data.gapToFreeShipping)
    val reached = gapCents <= 0L
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(SylvieColors.surface)
            .border(1.dp, SylvieColors.border, RoundedCornerShape(10.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = if (reached) "已满足包邮条件" else "再买 ${Money.formatCents(gapCents, symbol = true)} 即可包邮",
                fontSize = 12.sp,
                color = if (reached) SylvieColors.success600 else SylvieColors.textSecondary,
            )
            Spacer(Modifier.weight(1f))
            Text(
                text = "满 ${Money.formatCents(thresholdCents, symbol = true)} 包邮",
                fontSize = 11.sp,
                color = SylvieColors.textMuted,
            )
        }
        Spacer(Modifier.height(7.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(SylvieColors.ink100),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(data.freeShippingProgress / 100f)
                    .height(6.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(if (reached) SylvieColors.success500 else SylvieColors.brand500),
            )
        }
    }
}

@Composable
private fun CartBottomBar(
    data: CartScreenData,
    state: CartUiState,
    onToggleAll: () -> Unit,
    onCheckout: () -> Unit,
    onRemoveSelected: () -> Unit,
    onClearAll: () -> Unit,
) {
    ReportScreenFooter(64.dp)
    Surface(color = SylvieColors.surface, shadowElevation = 8.dp, modifier = Modifier.fillMaxWidth()) {
        Column {
            SylvieDivider()
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier
                        .clickable(enabled = state.pendingKey == null && !state.deleting, onClick = onToggleAll)
                        .pointerHoverIcon(PointerIcon.Hand)
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SylvieCheckbox(checked = data.allSelected, onCheckedChange = { onToggleAll() }, enabled = state.pendingKey == null && !state.deleting)
                    Spacer(Modifier.width(6.dp))
                    Text("全选", fontSize = 13.sp, color = SylvieColors.textSecondary)
                }
                Spacer(Modifier.weight(1f))
                if (state.managing) {
                    SylvieButton(
                        text = if (data.selectedCount > 0) "删除(${data.selectedCount})" else "删除",
                        onClick = onRemoveSelected,
                        enabled = data.selectedCount > 0 && !state.deleting,
                        loading = state.deleting,
                        variant = SylvieButtonVariant.Danger,
                        size = SylvieButtonSize.Small,
                    )
                } else {
                    Column(horizontalAlignment = Alignment.End, modifier = Modifier.padding(end = 10.dp)) {
                        Row(verticalAlignment = Alignment.Bottom) {
                            Text("合计", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp, end = 4.dp))
                            PriceText(data.selectedGoodsAmount, size = PriceSize.Medium)
                        }
                        Text("不含运费", fontSize = 10.sp, color = SylvieColors.textMuted)
                    }
                    SylvieButton(
                        text = if (data.selectedQuantity > 0) "去结算(${data.selectedQuantity})" else "去结算",
                        onClick = onCheckout,
                        enabled = data.selectedQuantity > 0 && state.pendingKey == null && !state.deleting,
                        size = SylvieButtonSize.Medium,
                    )
                }
            }
        }
    }
}

@Composable
private fun CartDesktopBody(
    data: CartScreenData,
    state: CartUiState,
    onToggleLine: (CartLineUi) -> Unit,
    onToggleAll: () -> Unit,
    onQuantityChange: (CartLineUi, Int) -> Unit,
    onRemoveLine: (CartLineUi) -> Unit,
    onRemoveSelected: () -> Unit,
    onClearInvalid: () -> Unit,
    onClearAll: () -> Unit,
    onCheckout: () -> Unit,
    onOpenProduct: (Long) -> Unit,
    summaryWidth: androidx.compose.ui.unit.Dp,
) {
    SylvieScreenContainer(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().weight(1f).padding(bottom = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(modifier = Modifier.weight(1f)) {
                CartLineList(
                    data = data,
                    state = state,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(top = 8.dp, bottom = 20.dp),
                    onToggleLine = onToggleLine,
                    onQuantityChange = onQuantityChange,
                    onRemoveLine = onRemoveLine,
                    onClearInvalid = onClearInvalid,
                    onOpenProduct = onOpenProduct,
                    trailingHeader = {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable(enabled = state.pendingKey == null && !state.deleting, onClick = onToggleAll)
                                .pointerHoverIcon(PointerIcon.Hand)
                                .padding(horizontal = 6.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SylvieCheckbox(checked = data.allSelected, onCheckedChange = { onToggleAll() }, enabled = state.pendingKey == null && !state.deleting, size = 18.dp)
                            Spacer(Modifier.width(6.dp))
                            Text("全选", fontSize = 12.sp, color = SylvieColors.textSecondary)
                        }
                    },
                )
            }
            Column(modifier = Modifier.width(summaryWidth)) {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                        Text("结算明细", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Spacer(Modifier.height(12.dp))
                        FreeShippingBanner(data)
                        Spacer(Modifier.height(14.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("已选商品", fontSize = 13.sp, color = SylvieColors.textSecondary)
                            Spacer(Modifier.weight(1f))
                            Text("${data.selectedCount} 种 / ${data.selectedQuantity} 件", fontSize = 13.sp, color = SylvieColors.text)
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("商品金额", fontSize = 13.sp, color = SylvieColors.textSecondary)
                            Spacer(Modifier.weight(1f))
                            Text(Money.format(data.selectedGoodsAmount, symbol = true), fontSize = 13.sp, color = SylvieColors.text)
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("运费", fontSize = 13.sp, color = SylvieColors.textSecondary)
                            Spacer(Modifier.weight(1f))
                            Text(if (Money.parseCents(data.gapToFreeShipping) <= 0L) "包邮" else "结算时计算", fontSize = 13.sp, color = SylvieColors.text)
                        }
                        Spacer(Modifier.height(12.dp))
                        SylvieDivider()
                        Spacer(Modifier.height(12.dp))
                        Row(verticalAlignment = Alignment.Bottom) {
                            Text("合计", fontSize = 13.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 3.dp))
                            Spacer(Modifier.weight(1f))
                            PriceText(data.selectedGoodsAmount, size = PriceSize.Large)
                        }
                        Spacer(Modifier.height(16.dp))
                        if (state.managing) {
                            SylvieButton(
                                text = if (data.selectedCount > 0) "删除所选商品(${data.selectedCount})" else "删除所选商品",
                                onClick = onRemoveSelected,
                                enabled = data.selectedCount > 0 && !state.deleting,
                                loading = state.deleting,
                                variant = SylvieButtonVariant.Danger,
                                size = SylvieButtonSize.Large,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Spacer(Modifier.height(8.dp))
                            SylvieButton(
                                text = "清空购物车",
                                onClick = onClearAll,
                                enabled = !state.deleting,
                                variant = SylvieButtonVariant.Outline,
                                size = SylvieButtonSize.Medium,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        } else {
                            SylvieButton(
                                text = if (data.selectedQuantity > 0) "去结算（${data.selectedQuantity} 件）" else "去结算",
                                onClick = onCheckout,
                                enabled = data.selectedQuantity > 0 && state.pendingKey == null && !state.deleting,
                                size = SylvieButtonSize.Large,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Spacer(Modifier.height(8.dp))
                            Text(
                                "下单前可核对收货地址、优惠券、积分与发票信息；价格以结算页实时计算为准。",
                                fontSize = 11.sp,
                                color = SylvieColors.textMuted,
                                lineHeight = 17.sp,
                            )
                        }
                    }
                }
            }
        }
    }
}
