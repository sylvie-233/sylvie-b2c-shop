package com.sylvie.shop.client.account.ui

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import com.sylvie.shop.client.account.domain.AccountLabels
import com.sylvie.shop.client.account.domain.maskedMobileOrRaw
import com.sylvie.shop.client.contract.model.AddressDto
import com.sylvie.shop.client.navigation.AddressEditDestination
import com.sylvie.shop.client.navigation.AddressListDestination
import com.sylvie.shop.client.navigation.SecurityDestination
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SylvieAvatar
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.media.rememberImagePicker
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.koinInject
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

// ==================== 个人资料 ====================

@Composable
fun ProfileScreen() {
    val viewModel: ProfileViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val sessionManager = koinInject<SessionManager>()
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val pickAvatar = rememberImagePicker { picked -> viewModel.pickAvatar(picked) }
    val member = sessionManager.currentMember()

    LaunchedEffect(viewModel) {
        viewModel.onEnter()
        viewModel.events.collect { event ->
            when (event) {
                is ProfileEvent.ShowMessage -> messenger.show(event.message)
                ProfileEvent.Saved -> {
                    messenger.show("资料已保存")
                    navigator.pop()
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "个人资料", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                modifier = Modifier
                    .widthIn(max = 560.dp)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 20.dp, horizontal = 16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        SylvieAvatar(url = state.avatarUrl, name = state.nickname, size = 88.dp)
                        Spacer(Modifier.height(10.dp))
                        SylvieButton(
                            text = if (state.uploading) "上传中..." else "更换头像",
                            onClick = pickAvatar,
                            enabled = !state.uploading && !state.saving,
                            loading = state.uploading,
                            variant = SylvieButtonVariant.Outline,
                            size = SylvieButtonSize.Small,
                        )
                        Text(
                            "支持 JPG / PNG / WebP / GIF，单张不超过 5MB",
                            fontSize = 11.sp,
                            color = SylvieColors.textMuted,
                            modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                }

                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        SylvieTextField(
                            value = state.nickname,
                            onValueChange = viewModel::setNickname,
                            label = "昵称",
                            placeholder = "2-20 个字符",
                            error = state.fieldErrors["nickname"],
                            enabled = !state.saving,
                        )
                        Column {
                            Text("性别", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                            Spacer(Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf(0 to "保密", 1 to "男", 2 to "女").forEach { (value, label) ->
                                    SelectablePill(label = label, selected = state.gender == value) { viewModel.setGender(value) }
                                }
                            }
                        }
                        SylvieDivider()
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("绑定手机号", fontSize = 12.sp, color = SylvieColors.textSecondary)
                                Text(
                                    member?.maskedMobileOrRaw() ?: "--",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = SylvieColors.text,
                                    modifier = Modifier.padding(top = 2.dp),
                                )
                            }
                            SylvieTextLink("更换手机号", onClick = { navigator.navigate(SecurityDestination) })
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    SylvieButton(
                        text = "重置",
                        onClick = viewModel::reset,
                        enabled = state.dirty && !state.saving && !state.uploading,
                        variant = SylvieButtonVariant.Outline,
                        size = SylvieButtonSize.Large,
                        modifier = Modifier.weight(1f),
                    )
                    SylvieButton(
                        text = "保存资料",
                        onClick = viewModel::save,
                        enabled = state.dirty && !state.saving && !state.uploading,
                        loading = state.saving,
                        size = SylvieButtonSize.Large,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}

// ==================== 地址列表 ====================

@Composable
fun AddressListScreen() {
    val viewModel: AddressListViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    var pendingDelete by remember { mutableStateOf<AddressDto?>(null) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is AddressListEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = "收货地址",
            onBack = { navigator.pop() },
            actions = {
                SylvieTextLink("新增地址", onClick = { navigator.navigate(AddressEditDestination()) }, modifier = Modifier.padding(end = 8.dp))
            },
        )
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading && state.addresses.isEmpty() -> LoadingState()
                state.error != null && state.addresses.isEmpty() -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.load() })
                state.addresses.isEmpty() -> EmptyState(
                    title = "暂无收货地址",
                    description = "添加常用收货地址，下单时自动带入，省时省心",
                    actionText = "新增地址",
                    onAction = { navigator.navigate(AddressEditDestination()) },
                    icon = com.sylvie.shop.client.ui.icons.SylvieIcons.Truck,
                )
                else -> LazyColumn(
                    modifier = Modifier.widthIn(max = 800.dp).fillMaxWidth().fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.addresses, key = { it.id }) { address ->
                        AddressCard(
                            address = address,
                            busy = state.busyId == address.id,
                            anyBusy = state.busyId != null,
                            onEdit = { navigator.navigate(AddressEditDestination(address.id)) },
                            onSetDefault = { viewModel.setDefault(address.id) },
                            onDelete = { pendingDelete = address },
                        )
                    }
                    item(key = "add") {
                        SylvieButton(
                            text = "新增收货地址",
                            onClick = { navigator.navigate(AddressEditDestination()) },
                            variant = SylvieButtonVariant.Outline,
                            size = SylvieButtonSize.Medium,
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        )
                    }
                }
            }
        }
    }

    pendingDelete?.let { address ->
        ConfirmDialog(
            title = "删除收货地址",
            message = "确定删除「${address.receiverName} ${address.receiverPhone}」这个地址吗？",
            confirmText = "删除",
            destructive = true,
            loading = state.busyId == address.id,
            onConfirm = {
                pendingDelete = null
                viewModel.delete(address.id)
            },
            onDismiss = { if (state.busyId == null) pendingDelete = null },
        )
    }
}

@Composable
private fun AddressCard(
    address: AddressDto,
    busy: Boolean,
    anyBusy: Boolean,
    onEdit: () -> Unit,
    onSetDefault: () -> Unit,
    onDelete: () -> Unit,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth(), onClick = onEdit) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    address.receiverName,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = SylvieColors.text,
                )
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
                "${AccountLabels.addressRegion(address)} ${address.detailAddress}",
                fontSize = 13.sp,
                lineHeight = 20.sp,
                color = SylvieColors.textSecondary,
                modifier = Modifier.padding(top = 8.dp),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (address.postalCode.isNotBlank()) {
                Text("邮编：${address.postalCode}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
            }
            Spacer(Modifier.height(10.dp))
            SylvieDivider()
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (busy) {
                    Text("处理中...", fontSize = 12.sp, color = SylvieColors.textMuted)
                } else {
                    if (!address.isDefault) {
                        SylvieTextLink("设为默认", onClick = onSetDefault, modifier = Modifier.padding(end = 14.dp))
                    }
                    SylvieTextLink("编辑", onClick = onEdit, color = SylvieColors.textSecondary, modifier = Modifier.padding(end = 14.dp))
                    SylvieTextLink("删除", onClick = onDelete, color = SylvieColors.danger600)
                }
                Spacer(Modifier.weight(1f))
                if (!anyBusy) {
                    Text("点击卡片编辑", fontSize = 11.sp, color = SylvieColors.ink400)
                }
            }
        }
    }
}

// ==================== 地址编辑 ====================

@Composable
fun AddressEditScreen(addressId: Long? = null) {
    val viewModel: AddressEditViewModel = koinViewModel(
        key = "address-edit-${addressId ?: "new"}",
        parameters = { parametersOf(AddressEditArgs(addressId)) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded

    LaunchedEffect(viewModel) {
        viewModel.onEnter()
        viewModel.events.collect { event ->
            when (event) {
                is AddressEditEvent.ShowMessage -> messenger.show(event.message)
                AddressEditEvent.Saved -> {
                    messenger.show("地址已保存")
                    navigator.pop()
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(
            title = if (addressId == null) "新增地址" else "编辑地址",
            onBack = { navigator.pop() },
        )
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            when {
                state.loading -> LoadingState()
                state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { viewModel.onEnter() })
                else -> Column(
                    modifier = Modifier
                        .widthIn(max = 600.dp)
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            SylvieTextField(
                                value = state.receiverName,
                                onValueChange = viewModel::setReceiverName,
                                label = "收货人 *",
                                placeholder = "请输入收货人姓名",
                                error = state.fieldErrors["receiverName"],
                                enabled = !state.saving,
                            )
                            SylvieTextField(
                                value = state.receiverPhone,
                                onValueChange = viewModel::setReceiverPhone,
                                label = "手机号 *",
                                placeholder = "请输入 11 位手机号",
                                error = state.fieldErrors["receiverPhone"],
                                enabled = !state.saving,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            )
                            Column {
                                Text("所在地区 *", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                                Spacer(Modifier.height(6.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    SylvieTextField(
                                        value = state.province,
                                        onValueChange = viewModel::setProvince,
                                        placeholder = "省份",
                                        error = state.fieldErrors["province"],
                                        enabled = !state.saving,
                                        modifier = Modifier.weight(1f),
                                    )
                                    SylvieTextField(
                                        value = state.city,
                                        onValueChange = viewModel::setCity,
                                        placeholder = "城市",
                                        error = state.fieldErrors["city"],
                                        enabled = !state.saving,
                                        modifier = Modifier.weight(1f),
                                    )
                                    SylvieTextField(
                                        value = state.district,
                                        onValueChange = viewModel::setDistrict,
                                        placeholder = "区/县",
                                        error = state.fieldErrors["district"],
                                        enabled = !state.saving,
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                            SylvieTextField(
                                value = state.detailAddress,
                                onValueChange = viewModel::setDetailAddress,
                                label = "详细地址 *",
                                placeholder = "街道、楼栋、门牌号等（5-100 字）",
                                error = state.fieldErrors["detailAddress"],
                                enabled = !state.saving,
                                singleLine = false,
                                minLines = 2,
                                maxLines = 3,
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                SylvieTextField(
                                    value = state.postalCode,
                                    onValueChange = viewModel::setPostalCode,
                                    label = "邮政编码（选填）",
                                    placeholder = "6 位数字",
                                    error = state.fieldErrors["postalCode"],
                                    enabled = !state.saving,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("常用标签", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary, modifier = Modifier.padding(bottom = 6.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        listOf("家", "公司", "学校").forEach { tag ->
                                            SelectablePill(label = tag, selected = state.tag == tag, compact = true) {
                                                viewModel.setTag(if (state.tag == tag) "" else tag)
                                            }
                                        }
                                    }
                                }
                            }
                            SylvieTextField(
                                value = state.tag,
                                onValueChange = viewModel::setTag,
                                label = "地址标签（选填）",
                                placeholder = "如：家 / 公司 / 学校",
                                error = state.fieldErrors["tag"],
                                enabled = !state.saving,
                            )
                        }
                    }

                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = !state.saving) { viewModel.setDefault(!state.isDefault) }
                                .pointerHoverIcon(PointerIcon.Hand)
                                .padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SylvieCheckbox(checked = state.isDefault, onCheckedChange = { viewModel.setDefault(it) }, enabled = !state.saving)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("设为默认收货地址", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                                Text("下单时将优先使用该地址", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                            }
                        }
                    }

                    SylvieButton(
                        text = "保存地址",
                        onClick = viewModel::save,
                        enabled = !state.saving,
                        loading = state.saving,
                        size = SylvieButtonSize.Large,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
    }
}

@Composable
private fun SelectablePill(label: String, selected: Boolean, compact: Boolean = false, onClick: () -> Unit) {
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
            fontSize = if (compact) 12.sp else 13.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            modifier = Modifier.padding(horizontal = if (compact) 10.dp else 18.dp, vertical = if (compact) 5.dp else 8.dp),
        )
    }
}
