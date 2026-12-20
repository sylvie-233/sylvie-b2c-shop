package com.sylvie.shop.client.checkout.ui

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocationOn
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.checkout.domain.CheckoutArgs
import com.sylvie.shop.client.checkout.domain.CheckoutLabels
import com.sylvie.shop.client.checkout.domain.CheckoutMath
import com.sylvie.shop.client.contract.model.AddressDto
import com.sylvie.shop.client.contract.model.CouponOption
import com.sylvie.shop.client.contract.model.InvoiceInput
import com.sylvie.shop.client.contract.model.PreviewItem
import com.sylvie.shop.client.contract.model.PreviewResponse
import com.sylvie.shop.client.core.model.AddressText
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.navigation.AddressEditDestination
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.PayDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieCouponCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

@Composable
fun CheckoutScreen(
    cartItemIds: List<Long> = emptyList(),
    skuId: Long? = null,
    quantity: Int = 1,
    entryId: String = "",
) {
    val viewModel: CheckoutViewModel = koinViewModel(
        key = "checkout-$entryId-${cartItemIds.joinToString("_")}-$skuId-$quantity",
        parameters = { parametersOf(CheckoutArgs(cartItemIds, skuId, quantity)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    var showAddressSheet by remember { mutableStateOf(false) }
    var showCouponSheet by remember { mutableStateOf(false) }
    var showInvoiceSheet by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { viewModel.onEnter() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is CheckoutEvent.ShowMessage -> messenger.show(event.message)
                is CheckoutEvent.OrderCreated -> navigator.replace(PayDestination(event.orderNo))
            }
        }
    }

    val preview = state.preview

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "确认订单", onBack = { navigator.pop() })
        when {
            state.loading && preview == null -> LoadingState(modifier = Modifier.weight(1f))
            state.empty -> EmptyState(
                title = "没有可结算的商品",
                description = "请先在购物车勾选要购买的商品",
                actionText = "返回购物车",
                onAction = { navigator.pop() },
                modifier = Modifier.weight(1f),
            )
            state.error != null && preview == null -> ErrorState(
                message = state.error.orEmpty(),
                onRetry = { viewModel.retry() },
                modifier = Modifier.weight(1f),
            )
            preview == null -> LoadingState(modifier = Modifier.weight(1f))
            expanded -> Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                Row(
                    modifier = Modifier
                        .widthIn(max = 1200.dp)
                        .fillMaxWidth()
                        .fillMaxSize()
                        .padding(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                            .padding(top = 10.dp, bottom = 20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        CheckoutSections(
                            state = state,
                            preview = preview,
                            onOpenAddress = { showAddressSheet = true },
                            onOpenCoupon = { showCouponSheet = true },
                            onOpenInvoice = { showInvoiceSheet = true },
                            onTogglePoints = viewModel::togglePoints,
                            onRemarkChange = viewModel::setRemark,
                        )
                    }
                    Column(modifier = Modifier.width(320.dp).padding(top = 10.dp)) {
                        CheckoutDesktopSummaryCard(
                            state = state,
                            preview = preview,
                            onSubmit = viewModel::submit,
                        )
                    }
                }
            }
            else -> {
                Box(modifier = Modifier.weight(1f)) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        CheckoutSections(
                            state = state,
                            preview = preview,
                            onOpenAddress = { showAddressSheet = true },
                            onOpenCoupon = { showCouponSheet = true },
                            onOpenInvoice = { showInvoiceSheet = true },
                            onTogglePoints = viewModel::togglePoints,
                            onRemarkChange = viewModel::setRemark,
                        )
                        Spacer(Modifier.height(4.dp))
                    }
                }
                CheckoutBottomBar(state = state, preview = preview, onSubmit = viewModel::submit)
            }
        }
    }

    if (showAddressSheet) {
        AddressPickerSheet(
            addresses = preview?.addresses.orEmpty(),
            selectedId = state.addressId,
            busy = state.recalculating,
            onDismiss = { showAddressSheet = false },
            onSelect = { id ->
                showAddressSheet = false
                viewModel.selectAddress(id)
            },
            onAdd = {
                showAddressSheet = false
                navigator.navigate(AddressEditDestination())
            },
        )
    }
    if (showCouponSheet && preview != null) {
        CouponPickerSheet(
            coupons = preview.coupons,
            selectedRecordId = state.selectedCouponRecordId ?: 0L,
            busy = state.recalculating,
            onDismiss = { showCouponSheet = false },
            onSelect = { recordId ->
                showCouponSheet = false
                viewModel.selectCoupon(recordId)
            },
        )
    }
    if (showInvoiceSheet) {
        CheckoutInvoiceSheet(
            current = state.invoice,
            onDismiss = { showInvoiceSheet = false },
            onConfirm = { invoice ->
                showInvoiceSheet = false
                viewModel.setInvoice(invoice)
            },
        )
    }
}

@Composable
private fun CheckoutSections(
    state: CheckoutUiState,
    preview: PreviewResponse,
    onOpenAddress: () -> Unit,
    onOpenCoupon: () -> Unit,
    onOpenInvoice: () -> Unit,
    onTogglePoints: () -> Unit,
    onRemarkChange: (String) -> Unit,
) {
    val selectedAddress = preview.addresses.firstOrNull { it.id == state.addressId }
    CheckoutAddressCard(address = selectedAddress, needAddress = preview.needAddress, onClick = onOpenAddress)
    CheckoutItemsCard(items = preview.items, totalQuantity = CheckoutMath.totalQuantity(preview))
    CheckoutOptionsCard(
        state = state,
        preview = preview,
        onOpenCoupon = onOpenCoupon,
        onOpenInvoice = onOpenInvoice,
        onTogglePoints = onTogglePoints,
    )
    CheckoutRemarkCard(remark = state.remark, enabled = !state.submitting, onRemarkChange = onRemarkChange)
    if (state.priceChanged) {
        Surface(color = SylvieColors.warning50, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
            Text(
                "订单金额已更新，请确认最新金额后再提交",
                fontSize = 12.sp,
                color = SylvieColors.warning600,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
            )
        }
    }
    CheckoutAmountsCard(state = state, preview = preview)
}

@Composable
private fun CheckoutAddressCard(address: AddressDto?, needAddress: Boolean, onClick: () -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Row(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                imageVector = if (address == null) SylvieIcons.Package else Icons.Default.LocationOn,
                contentDescription = null,
                tint = if (address == null) SylvieColors.brand500 else SylvieColors.brand600,
                modifier = Modifier.size(22.dp),
            )
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                if (address == null) {
                    Text(
                        if (needAddress) "请添加收货地址" else "请选择收货地址",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = SylvieColors.text,
                    )
                    Text("下单后商品将配送至该地址", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(address.receiverName, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Spacer(Modifier.width(8.dp))
                        Text(address.receiverPhone, fontSize = 13.sp, color = SylvieColors.textSecondary)
                        Spacer(Modifier.width(8.dp))
                        if (address.isDefault) SylvieTag("默认", TagTone.Brand, small = true)
                        if (address.tag.isNotBlank()) {
                            Spacer(Modifier.width(4.dp))
                            SylvieTag(address.tag, TagTone.Neutral, small = true)
                        }
                    }
                    Text(
                        "${AddressText.region(address.province, address.city, address.district)} ${address.detailAddress}",
                        fontSize = 13.sp,
                        lineHeight = 19.sp,
                        color = SylvieColors.textSecondary,
                        modifier = Modifier.padding(top = 5.dp),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Spacer(Modifier.width(6.dp))
            Icon(SylvieIcons.ChevronRight, contentDescription = "选择地址", tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun CheckoutItemsCard(items: List<PreviewItem>, totalQuantity: Int) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("商品清单（${totalQuantity} 件）", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(10.dp))
            items.forEachIndexed { index, item ->
                Row(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.Top) {
                    SylvieImage(
                        url = item.imageUrl,
                        contentDescription = item.productName,
                        modifier = Modifier.size(64.dp).clip(RoundedCornerShape(8.dp)),
                        cornerRadius = 8.dp,
                    )
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                item.productName,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (item.valid) SylvieColors.text else SylvieColors.textMuted,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                            if (!item.valid) {
                                Spacer(Modifier.width(6.dp))
                                SylvieTag("失效", TagTone.Danger, small = true)
                            }
                        }
                        val specText = item.specValues.values.filter { it.isNotBlank() }.joinToString(" / ").ifBlank { item.skuName }
                        if (specText.isNotBlank()) {
                            Text(specText, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                        }
                        if (item.activityName.isNotBlank()) {
                            SylvieTag(item.activityName, TagTone.Danger, small = true, modifier = Modifier.padding(top = 4.dp))
                        }
                        if (!item.valid && item.invalidReason.isNotBlank()) {
                            Text(item.invalidReason, fontSize = 11.sp, color = SylvieColors.danger600, modifier = Modifier.padding(top = 3.dp))
                        }
                        Row(modifier = Modifier.padding(top = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("${Money.format(item.unitPrice, symbol = true)} × ${item.quantity}", fontSize = 12.sp, color = SylvieColors.textMuted)
                            Spacer(Modifier.weight(1f))
                            Text(Money.format(item.lineAmount, symbol = true), fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                        }
                    }
                }
                if (index != items.lastIndex) {
                    Spacer(Modifier.height(6.dp))
                    SylvieDivider()
                    Spacer(Modifier.height(6.dp))
                }
            }
        }
    }
}

@Composable
private fun CheckoutOptionsCard(
    state: CheckoutUiState,
    preview: PreviewResponse,
    onOpenCoupon: () -> Unit,
    onOpenInvoice: () -> Unit,
    onTogglePoints: () -> Unit,
) {
    val selectedCoupon = preview.coupons.firstOrNull { it.recordId == state.selectedCouponRecordId }
    val pointsEnabled = preview.points.maxDeductPoints > 0 && preview.points.balance > 0
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(enabled = preview.coupons.isNotEmpty() && !state.recalculating, role = Role.Button, onClick = onOpenCoupon)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(horizontal = 14.dp, vertical = 13.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("优惠券", fontSize = 14.sp, color = SylvieColors.text)
                Spacer(Modifier.width(12.dp))
                Text(
                    text = when {
                        preview.coupons.isEmpty() -> "暂无可用优惠券"
                        Money.parseCents(preview.couponAmount) > 0L -> "已抵扣 ${Money.format(preview.couponAmount, symbol = true)}"
                        selectedCoupon != null -> selectedCoupon.couponName
                        else -> "不使用优惠券"
                    },
                    fontSize = 13.sp,
                    color = if (Money.parseCents(preview.couponAmount) > 0L) SylvieColors.brand600 else SylvieColors.textMuted,
                    fontWeight = if (Money.parseCents(preview.couponAmount) > 0L) FontWeight.Medium else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                if (preview.coupons.isNotEmpty()) {
                    Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
                }
            }
            SylvieDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(enabled = pointsEnabled && !state.recalculating, role = Role.Button, onClick = onTogglePoints)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("积分抵扣", fontSize = 14.sp, color = SylvieColors.text)
                    Text(
                        if (pointsEnabled) {
                            "可用 ${preview.points.balance} 积分，本单最多抵扣 ${Money.format(preview.points.maxDeductAmount, symbol = true)}"
                        } else {
                            "当前订单不可使用积分"
                        },
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                    if (state.usePoints && preview.pointsUsed > 0) {
                        Text(
                            "已使用 ${preview.pointsUsed} 积分，抵扣 ${Money.format(preview.pointAmount, symbol = true)}",
                            fontSize = 11.sp,
                            color = SylvieColors.brand600,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
                SylvieCheckbox(
                    checked = state.usePoints,
                    onCheckedChange = { if (pointsEnabled && !state.recalculating) onTogglePoints() },
                    enabled = pointsEnabled && !state.recalculating,
                )
            }
            SylvieDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(role = Role.Button, onClick = onOpenInvoice)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(horizontal = 14.dp, vertical = 13.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("发票", fontSize = 14.sp, color = SylvieColors.text)
                Spacer(Modifier.width(12.dp))
                Text(
                    text = state.invoice?.let { "${if (it.type == 2) "企业" else "个人"} · ${it.title.orEmpty()}" } ?: "不开发票",
                    fontSize = 13.sp,
                    color = SylvieColors.textMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
            }
        }
    }
}

@Composable
private fun CheckoutRemarkCard(remark: String, enabled: Boolean, onRemarkChange: (String) -> Unit) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            SylvieTextField(
                value = remark,
                onValueChange = onRemarkChange,
                label = "买家备注（选填）",
                placeholder = "选填，请先与商家协商一致（最多 200 字）",
                enabled = enabled,
                singleLine = false,
                minLines = 2,
                maxLines = 3,
                supportingText = "${remark.length}/200",
            )
        }
    }
}

@Composable
private fun CheckoutAmountsCard(state: CheckoutUiState, preview: PreviewResponse) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("金额明细", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                if (state.recalculating) {
                    Spacer(Modifier.width(8.dp))
                    Text("正在重新计算...", fontSize = 11.sp, color = SylvieColors.brand600)
                }
            }
            Spacer(Modifier.height(8.dp))
            CheckoutAmountRow("商品总额", Money.format(preview.goodsAmount, symbol = true))
            CheckoutAmountRow(
                "运费",
                if (Money.parseCents(preview.freightAmount) <= 0L) "免运费" else Money.format(preview.freightAmount, symbol = true),
                hint = if (Money.parseCents(preview.gapToFreeShipping) > 0L) "再买 ${Money.format(preview.gapToFreeShipping, symbol = true)} 包邮" else "已包邮",
            )
            if (Money.parseCents(preview.couponAmount) > 0L) {
                CheckoutAmountRow("优惠券", "-${Money.format(preview.couponAmount, symbol = true)}", color = SylvieColors.brand600)
            }
            if (Money.parseCents(preview.pointAmount) > 0L) {
                CheckoutAmountRow("积分抵扣（${preview.pointsUsed} 积分）", "-${Money.format(preview.pointAmount, symbol = true)}", color = SylvieColors.brand600)
            }
            val extra = CheckoutMath.extraDiscountCents(preview)
            if (extra > 0L) {
                CheckoutAmountRow("活动/会员优惠", "-${Money.formatCents(extra, symbol = true)}", color = SylvieColors.brand600)
            }
            Spacer(Modifier.height(6.dp))
            SylvieDivider()
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.Bottom) {
                Text("应付总额", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                Spacer(Modifier.weight(1f))
                PriceText(preview.payAmount, size = PriceSize.Medium)
            }
            val totalDiscount = Money.parseCents(preview.discountAmount)
            if (totalDiscount > 0L) {
                Text(
                    "已为你优惠 ${Money.formatCents(totalDiscount, symbol = true)}",
                    fontSize = 11.sp,
                    color = SylvieColors.brand600,
                    modifier = Modifier.padding(top = 3.dp),
                )
            }
        }
    }
}

@Composable
private fun CheckoutAmountRow(
    label: String,
    value: String,
    hint: String? = null,
    color: androidx.compose.ui.graphics.Color = SylvieColors.text,
) {
    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(modifier = Modifier.weight(1f)) {
            Text(label, fontSize = 13.sp, color = SylvieColors.textSecondary)
            if (hint != null) {
                Text(hint, fontSize = 10.sp, color = SylvieColors.brand600, modifier = Modifier.padding(top = 1.dp))
            }
        }
        Text(value, fontSize = 13.sp, color = color)
    }
}

@Composable
private fun CheckoutBottomBar(state: CheckoutUiState, preview: PreviewResponse, onSubmit: () -> Unit) {
    val totalQuantity = CheckoutMath.totalQuantity(preview)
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
                        Text("应付", fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 2.dp, end = 4.dp))
                        PriceText(preview.payAmount, size = PriceSize.Medium)
                    }
                    val discount = Money.parseCents(preview.discountAmount)
                    Text(
                        "共 $totalQuantity 件" + if (discount > 0L) " · 已优惠 ${Money.formatCents(discount, symbol = true)}" else "",
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                    )
                }
                SylvieButton(
                    text = "提交订单",
                    onClick = onSubmit,
                    enabled = !state.recalculating && !state.submitting,
                    loading = state.submitting,
                    size = SylvieButtonSize.Large,
                    modifier = Modifier.widthIn(min = 116.dp),
                )
            }
        }
    }
}

@Composable
private fun CheckoutDesktopSummaryCard(state: CheckoutUiState, preview: PreviewResponse, onSubmit: () -> Unit) {
    val totalQuantity = CheckoutMath.totalQuantity(preview)
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Text("订单汇总", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(12.dp))
            CheckoutAmountRow("商品件数", "$totalQuantity 件")
            CheckoutAmountRow("商品总额", Money.format(preview.goodsAmount, symbol = true))
            CheckoutAmountRow(
                "运费",
                if (Money.parseCents(preview.freightAmount) <= 0L) "免运费" else Money.format(preview.freightAmount, symbol = true),
            )
            val discount = Money.parseCents(preview.discountAmount)
            if (discount > 0L) {
                CheckoutAmountRow("优惠合计", "-${Money.formatCents(discount, symbol = true)}", color = SylvieColors.brand600)
            }
            Spacer(Modifier.height(8.dp))
            SylvieDivider()
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.Bottom) {
                Text("应付总额", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                Spacer(Modifier.weight(1f))
                PriceText(preview.payAmount, size = PriceSize.Large)
            }
            Spacer(Modifier.height(14.dp))
            if (state.recalculating) {
                Text("正在重新计算金额，请稍候...", fontSize = 11.sp, color = SylvieColors.brand600, modifier = Modifier.padding(bottom = 8.dp))
            }
            SylvieButton(
                text = "提交订单",
                onClick = onSubmit,
                enabled = !state.recalculating && !state.submitting,
                loading = state.submitting,
                size = SylvieButtonSize.Large,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
            Text("提交订单即表示你已阅读并同意交易条款；价格与优惠以服务端实时计算为准。", fontSize = 11.sp, color = SylvieColors.textMuted, lineHeight = 16.sp)
        }
    }
}

// ==================== 地址选择弹层 ====================

@Composable
private fun AddressPickerSheet(
    addresses: List<AddressDto>,
    selectedId: Long?,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSelect: (Long) -> Unit,
    onAdd: () -> Unit,
) {
    SylvieModalSheet(title = "选择收货地址", onDismiss = onDismiss) {
        Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (addresses.isEmpty()) {
                Text("暂无收货地址，请先新增", fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(vertical = 8.dp))
            }
            addresses.forEach { address ->
                val selected = address.id == selectedId
                Surface(
                    onClick = { if (!busy) onSelect(address.id) },
                    shape = RoundedCornerShape(10.dp),
                    color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
                    border = BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
                    modifier = Modifier.fillMaxWidth().pointerHoverIcon(PointerIcon.Hand),
                ) {
                    Row(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(address.receiverName, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                                Spacer(Modifier.width(8.dp))
                                Text(address.receiverPhone, fontSize = 12.sp, color = SylvieColors.textSecondary)
                                Spacer(Modifier.width(6.dp))
                                if (address.isDefault) SylvieTag("默认", TagTone.Brand, small = true)
                                if (address.tag.isNotBlank()) {
                                    Spacer(Modifier.width(4.dp))
                                    SylvieTag(address.tag, TagTone.Neutral, small = true)
                                }
                            }
                            Text(
                                "${AddressText.region(address.province, address.city, address.district)} ${address.detailAddress}",
                                fontSize = 12.sp,
                                color = SylvieColors.textSecondary,
                                modifier = Modifier.padding(top = 4.dp),
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        SylvieCheckbox(checked = selected, onCheckedChange = { if (!busy) onSelect(address.id) })
                    }
                }
            }
            SylvieButton(
                text = "新增收货地址",
                onClick = onAdd,
                variant = SylvieButtonVariant.Outline,
                size = SylvieButtonSize.Medium,
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
            )
        }
    }
}

// ==================== 优惠券选择弹层 ====================

@Composable
private fun CouponPickerSheet(
    coupons: List<CouponOption>,
    selectedRecordId: Long,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSelect: (Long) -> Unit,
) {
    val applicable = coupons.filter { it.applicable }
    val unavailable = coupons.filterNot { it.applicable }
    SylvieModalSheet(title = "选择优惠券", onDismiss = onDismiss, maxHeight = 680.dp) {
        Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Surface(
                onClick = { if (!busy) onSelect(0L) },
                shape = RoundedCornerShape(10.dp),
                color = if (selectedRecordId == 0L) SylvieColors.brand50 else SylvieColors.surface,
                border = BorderStroke(1.dp, if (selectedRecordId == 0L) SylvieColors.brand300 else SylvieColors.border),
                modifier = Modifier.fillMaxWidth().pointerHoverIcon(PointerIcon.Hand),
            ) {
                Row(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("不使用优惠券", fontSize = 14.sp, color = SylvieColors.text, modifier = Modifier.weight(1f))
                    SylvieCheckbox(checked = selectedRecordId == 0L, onCheckedChange = { if (!busy) onSelect(0L) })
                }
            }
            if (applicable.isNotEmpty()) {
                Text("可用优惠券（${applicable.size}）", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                applicable.forEach { coupon ->
                    val selected = coupon.recordId == selectedRecordId
                    SylvieCouponCard(
                        name = coupon.couponName,
                        typeLabel = CheckoutLabels.couponType(coupon.couponType),
                        valueText = CheckoutLabels.couponValue(coupon),
                        thresholdText = CheckoutLabels.couponThreshold(coupon),
                        scopeText = CheckoutLabels.couponScope(coupon.scopeType ?: -1),
                        validText = CheckoutLabels.couponValid(coupon),
                        description = CheckoutLabels.couponBenefit(coupon).ifBlank { null },
                        statusLabel = if (selected) "已选" else null,
                        actionText = if (selected) "已选" else "选择",
                        actionEnabled = !busy,
                        onAction = { if (!busy) onSelect(coupon.recordId) },
                    )
                }
            }
            if (unavailable.isNotEmpty()) {
                Text("不可用优惠券（${unavailable.size}）", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
                unavailable.forEach { coupon ->
                    SylvieCouponCard(
                        name = coupon.couponName,
                        typeLabel = CheckoutLabels.couponType(coupon.couponType),
                        valueText = CheckoutLabels.couponValue(coupon),
                        thresholdText = CheckoutLabels.couponThreshold(coupon),
                        scopeText = CheckoutLabels.couponScope(coupon.scopeType ?: -1),
                        validText = CheckoutLabels.couponValid(coupon),
                        description = coupon.reason.ifBlank { "不满足使用条件" },
                        disabled = true,
                    )
                }
            }
            if (applicable.isEmpty() && unavailable.isEmpty()) {
                Text("暂无可用优惠券", fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(vertical = 12.dp))
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

// ==================== 发票填写弹层 ====================

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CheckoutInvoiceSheet(
    current: InvoiceInput?,
    onDismiss: () -> Unit,
    onConfirm: (InvoiceInput?) -> Unit,
) {
    var type by remember { mutableStateOf(current?.type ?: 0) } // 0 不开发票；1 个人；2 企业
    var title by remember { mutableStateOf(current?.title.orEmpty()) }
    var taxNo by remember { mutableStateOf(current?.taxNo.orEmpty()) }
    var email by remember { mutableStateOf(current?.email.orEmpty()) }
    var errors by remember { mutableStateOf(mapOf<String, String>()) }

    fun validate(): Boolean {
        if (type == 0) {
            errors = emptyMap()
            return true
        }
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

    SylvieModalSheet(title = "发票信息", onDismiss = onDismiss) {
        Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0 to "不开发票", 1 to "个人", 2 to "企业").forEach { (value, label) ->
                    InvoiceChoiceChip(label = label, selected = type == value) {
                        type = value
                        errors = emptyMap()
                    }
                }
            }
            if (type != 0) {
                SylvieTextField(
                    value = title,
                    onValueChange = { title = it.take(128) },
                    label = "发票抬头 *",
                    placeholder = if (type == 1) "个人姓名" else "公司名称",
                    error = errors["title"],
                )
                if (type == 2) {
                    SylvieTextField(
                        value = taxNo,
                        onValueChange = { taxNo = it.take(32) },
                        label = "企业税号 *",
                        placeholder = "请输入纳税人识别号",
                        error = errors["taxNo"],
                    )
                }
                SylvieTextField(
                    value = email,
                    onValueChange = { email = it.take(128) },
                    label = "接收邮箱 *",
                    placeholder = "用于接收电子发票",
                    error = errors["email"],
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                )
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(
                    text = "取消",
                    onClick = onDismiss,
                    variant = SylvieButtonVariant.Outline,
                    modifier = Modifier.weight(1f),
                )
                SylvieButton(
                    text = "确定",
                    onClick = {
                        if (validate()) {
                            if (type == 0) {
                                onConfirm(null)
                            } else {
                                onConfirm(
                                    InvoiceInput(
                                        type = type,
                                        title = title.trim(),
                                        taxNo = if (type == 2) taxNo.trim() else null,
                                        email = email.trim(),
                                    ),
                                )
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
private fun InvoiceChoiceChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(10.dp),
        color = if (selected) SylvieColors.brand50 else SylvieColors.surface,
        contentColor = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
        border = BorderStroke(1.dp, if (selected) SylvieColors.brand300 else SylvieColors.border),
        modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
    ) {
        Text(
            label,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )
    }
}
