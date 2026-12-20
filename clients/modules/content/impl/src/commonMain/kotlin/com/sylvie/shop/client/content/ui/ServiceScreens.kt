package com.sylvie.shop.client.content.ui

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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Phone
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.content.domain.ContentLabels
import com.sylvie.shop.client.contract.model.CscConfigDto
import com.sylvie.shop.client.contract.model.PortalTicketDetailDto
import com.sylvie.shop.client.contract.model.PortalTicketDto
import com.sylvie.shop.client.contract.model.TicketLogDto
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.navigation.HelpDestination
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.navigation.TicketDetailDestination
import com.sylvie.shop.client.runtime.copyTextToClipboard
import com.sylvie.shop.client.runtime.dialPhone
import com.sylvie.shop.client.runtime.openExternalUrl
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.ImagePreviewDialog
import com.sylvie.shop.client.ui.components.ImageThumbGrid
import com.sylvie.shop.client.ui.components.ImageUploadGrid
import com.sylvie.shop.client.ui.components.InfoRow
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.media.rememberImagePicker
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

private fun ticketStatusTone(status: Int): TagTone = when (status) {
    0 -> TagTone.Warning
    1 -> TagTone.Info
    2 -> TagTone.Success
    else -> TagTone.Neutral
}

// ==================== 客服中心 ====================

@Composable
fun ServiceScreen(orderNo: String? = null) {
    val viewModel: ServiceViewModel = koinViewModel(
        key = "service-${orderNo.orEmpty()}",
        parameters = { parametersOf(orderNo.orEmpty()) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val pickImage = rememberImagePicker { picked -> viewModel.addImage(picked) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is ServiceEvent.ShowMessage -> messenger.show(event.message)
                ServiceEvent.RequireLogin -> navigator.navigate(LoginDestination())
                is ServiceEvent.TicketCreated -> {
                    messenger.show("工单已提交")
                    navigator.navigate(TicketDetailDestination(event.ticketNo))
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "客服中心", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                modifier = Modifier
                    .widthIn(max = 820.dp)
                    .fillMaxWidth()
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Brush.linearGradient(listOf(SylvieColors.brand600, SylvieColors.brand400)))
                        .padding(horizontal = 18.dp, vertical = 18.dp),
                ) {
                    Column {
                        Text("Sylvie 客服中心", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        Text(
                            "服务时间：${state.config?.serviceHours?.ifBlank { "每日 9:00-22:00" } ?: "每日 9:00-22:00"}",
                            color = Color.White.copy(alpha = 0.86f),
                            fontSize = 12.sp,
                            modifier = Modifier.padding(top = 5.dp),
                        )
                        if (!orderNo.isNullOrBlank()) {
                            Row(
                                modifier = Modifier.padding(top = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("关联订单：$orderNo", color = Color.White, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    "复制",
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(Color.White.copy(alpha = 0.22f))
                                        .clickable(role = Role.Button) {
                                            if (copyTextToClipboard(orderNo)) messenger.show("订单号已复制")
                                        }
                                        .pointerHoverIcon(PointerIcon.Hand)
                                        .padding(horizontal = 7.dp, vertical = 2.dp),
                                )
                            }
                        }
                    }
                }

                ServiceContactCard(
                    config = state.config,
                    loading = state.configLoading,
                    error = state.configError,
                    onOnlineService = {
                        val url = state.config?.onlineServiceUrl.orEmpty()
                        if (url.startsWith("http://") || url.startsWith("https://")) {
                            if (!openExternalUrl(url)) {
                                copyTextToClipboard(url)
                                messenger.show("在线客服链接已复制，请在浏览器打开")
                            }
                        } else if (url.isNotBlank() && copyTextToClipboard(url)) {
                            messenger.show("在线客服链接已复制，请在浏览器打开")
                        } else {
                            messenger.show("在线客服暂未配置，请使用电话或工单联系我们")
                        }
                    },
                    onPhone = {
                        val phone = state.config?.servicePhone.orEmpty()
                        if (phone.isBlank()) {
                            messenger.show("客服电话暂未配置")
                        } else if (!dialPhone(phone)) {
                            copyTextToClipboard(phone)
                            messenger.show("客服电话已复制：$phone")
                        }
                    },
                    onHelp = { navigator.navigate(HelpDestination) },
                    onRetry = { viewModel.load() },
                )

                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                        SectionHeader(
                            title = "我的工单",
                            subtitle = if (state.authenticated) "提交投诉、咨询或建议，客服会尽快回复" else null,
                            actionText = if (state.authenticated) "新建工单" else null,
                            onAction = if (state.authenticated) ({ viewModel.openNewTicket() }) else null,
                        )
                        Spacer(Modifier.height(4.dp))
                        if (!state.authenticated) {
                            Column(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 18.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text("登录后查看历史工单并提交新工单", fontSize = 13.sp, color = SylvieColors.textMuted)
                                Spacer(Modifier.height(10.dp))
                                SylvieButton(
                                    text = "去登录",
                                    onClick = { navigator.navigate(LoginDestination()) },
                                    variant = SylvieButtonVariant.Soft,
                                    size = SylvieButtonSize.Small,
                                )
                            }
                        } else {
                            when {
                                state.ticketsLoading && state.tickets.isEmpty() -> LoadingState(text = "正在加载工单...")
                                state.ticketsError != null && state.tickets.isEmpty() -> ErrorState(
                                    message = state.ticketsError ?: "工单加载失败",
                                    onRetry = { viewModel.load() },
                                )
                                state.tickets.isEmpty() -> EmptyState(
                                    title = "暂无工单",
                                    description = "遇到问题？提交工单让客服为你处理",
                                    actionText = "新建工单",
                                    onAction = viewModel::openNewTicket,
                                    icon = SylvieIcons.Service,
                                )
                                else -> {
                                    state.tickets.forEachIndexed { index, ticket ->
                                        TicketListRow(ticket = ticket, onClick = {
                                            navigator.navigate(TicketDetailDestination(ticket.ticketNo))
                                        })
                                        if (index != state.tickets.lastIndex) SylvieDivider()
                                    }
                                    if (state.tickets.size.toLong() < state.ticketsTotal) {
                                        Spacer(Modifier.height(10.dp))
                                        SylvieButton(
                                            text = "加载更多工单",
                                            onClick = viewModel::loadMoreTickets,
                                            enabled = !state.ticketsLoadingMore,
                                            loading = state.ticketsLoadingMore,
                                            variant = SylvieButtonVariant.Outline,
                                            size = SylvieButtonSize.Small,
                                            modifier = Modifier.fillMaxWidth(),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }

    if (state.showTicketSheet) {
        NewTicketSheet(
            state = state,
            onDismiss = viewModel::closeNewTicket,
            onTypeChange = viewModel::setType,
            onOrderNoChange = viewModel::setOrderNo,
            onDescriptionChange = viewModel::setDescription,
            onContactChange = viewModel::setContact,
            onAddImage = pickImage,
            onRemoveImage = viewModel::removeImage,
            onSubmit = viewModel::submitTicket,
        )
    }
}

@Composable
private fun ServiceContactCard(
    config: CscConfigDto?,
    loading: Boolean,
    error: String?,
    onOnlineService: () -> Unit,
    onPhone: () -> Unit,
    onHelp: () -> Unit,
    onRetry: () -> Unit,
) {
    SylvieCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth()) {
            ContactRow(
                icon = SylvieIcons.Service,
                title = "在线客服",
                value = when {
                    loading -> "加载中..."
                    error != null -> "配置加载失败，点击重试"
                    config?.onlineServiceUrl.isNullOrBlank() -> "暂未配置在线客服"
                    else -> "点击联系在线客服"
                },
                onClick = if (error != null) onRetry else onOnlineService,
                chevron = error == null,
            )
            SylvieDivider(modifier = Modifier.padding(start = 48.dp))
            ContactRow(
                icon = Icons.Default.Phone,
                title = "电话客服",
                value = config?.servicePhone?.takeIf { it.isNotBlank() } ?: "暂未配置客服电话",
                onClick = onPhone,
                chevron = true,
            )
            SylvieDivider(modifier = Modifier.padding(start = 48.dp))
            ContactRow(
                icon = SylvieIcons.Help,
                title = "帮助中心",
                value = "常见问题与使用指南",
                onClick = onHelp,
                chevron = true,
            )
        }
    }
}

@Composable
private fun ContactRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    value: String,
    onClick: () -> Unit,
    chevron: Boolean,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(horizontal = 14.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
            Text(value, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
        }
        if (chevron) {
            Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun TicketListRow(ticket: PortalTicketDto, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(vertical = 12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SylvieTag(ContentLabels.ticketType(ticket.type, ticket.typeText), TagTone.Info, small = true)
                Spacer(Modifier.width(6.dp))
                SylvieTag(ContentLabels.ticketStatus(ticket.status, ticket.statusText), ticketStatusTone(ticket.status), small = true)
                Spacer(Modifier.width(8.dp))
                Text(ticket.ticketNo, fontSize = 11.sp, color = SylvieColors.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(
                ticket.description,
                fontSize = 13.sp,
                lineHeight = 19.sp,
                color = SylvieColors.text,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 6.dp),
            )
            Text(
                "创建于 ${TimeUtils.formatDateTime(ticket.createdAt)}" + (ticket.lastReplyAt?.let { " · 最近回复 ${TimeUtils.formatDateTime(it)}" } ?: ""),
                fontSize = 11.sp,
                color = SylvieColors.textMuted,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
        Spacer(Modifier.width(8.dp))
        Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp).padding(top = 4.dp))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NewTicketSheet(
    state: ServiceUiState,
    onDismiss: () -> Unit,
    onTypeChange: (Int) -> Unit,
    onOrderNoChange: (String) -> Unit,
    onDescriptionChange: (String) -> Unit,
    onContactChange: (String) -> Unit,
    onAddImage: () -> Unit,
    onRemoveImage: (Int) -> Unit,
    onSubmit: () -> Unit,
) {
    SylvieModalSheet(title = "新建工单", onDismiss = onDismiss, maxHeight = 700.dp) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column {
                Text("问题类型", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(0 to "投诉", 1 to "咨询", 2 to "建议", 3 to "售后协助").forEach { (value, label) ->
                        SelectableChip(label = label, selected = state.ticketType == value) { onTypeChange(value) }
                    }
                }
            }
            SylvieTextField(
                value = state.orderNo,
                onValueChange = onOrderNoChange,
                label = "关联订单号（选填）",
                placeholder = "如：SO202612190001",
                error = state.fieldErrors["orderNo"],
                enabled = !state.submitting,
            )
            SylvieTextField(
                value = state.description,
                onValueChange = onDescriptionChange,
                label = "问题描述 *",
                placeholder = "请详细描述您遇到的问题或建议（5-1000 字）",
                error = state.fieldErrors["description"],
                enabled = !state.submitting,
                singleLine = false,
                minLines = 5,
                maxLines = 8,
                supportingText = "${state.description.length}/${ServiceViewModel.DESCRIPTION_MAX}",
            )
            SylvieTextField(
                value = state.contact,
                onValueChange = onContactChange,
                label = "联系方式（选填）",
                placeholder = "手机号/邮箱/微信号，默认使用会员手机号",
                error = state.fieldErrors["contact"],
                enabled = !state.submitting,
            )
            Column {
                Text("图片凭证（选填，最多 5 张）", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                Spacer(Modifier.height(8.dp))
                ImageUploadGrid(
                    images = state.images,
                    maxCount = ServiceViewModel.IMAGE_MAX,
                    uploading = state.uploading,
                    onAdd = onAddImage,
                    onRemove = onRemoveImage,
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                SylvieButton(
                    text = "取消",
                    onClick = onDismiss,
                    enabled = !state.submitting && !state.uploading,
                    variant = SylvieButtonVariant.Outline,
                    modifier = Modifier.weight(1f),
                )
                SylvieButton(
                    text = "提交工单",
                    onClick = onSubmit,
                    enabled = !state.submitting && !state.uploading,
                    loading = state.submitting,
                    modifier = Modifier.weight(1f),
                )
            }
            Spacer(Modifier.height(4.dp))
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
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )
    }
}

// ==================== 工单详情 ====================

@Composable
fun TicketDetailScreen(ticketNo: String) {
    val viewModel: TicketDetailViewModel = koinViewModel(
        key = "ticket-$ticketNo",
        parameters = { parametersOf(ticketNo) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    var showCloseConfirm by remember { mutableStateOf(false) }
    var previewImage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is TicketDetailEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "工单详情", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            val detail = state.detail
            when {
                state.loading && detail == null -> LoadingState()
                state.notFound -> EmptyState(
                    title = "工单不存在",
                    description = "工单可能不存在或无权查看",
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
                        .padding(horizontal = if (expanded) 20.dp else 12.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    val ticket = detail.ticket
                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    ContentLabels.ticketStatus(ticket.status, ticket.statusText),
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = SylvieColors.text,
                                    modifier = Modifier.weight(1f),
                                )
                                SylvieTag(ContentLabels.ticketStatus(ticket.status, ticket.statusText), ticketStatusTone(ticket.status))
                            }
                            Spacer(Modifier.height(8.dp))
                            CopyableText(text = ticket.ticketNo, label = "工单编号")
                            Spacer(Modifier.height(6.dp))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                SylvieTag(ContentLabels.ticketType(ticket.type, ticket.typeText), TagTone.Info, small = true)
                                Spacer(Modifier.width(8.dp))
                                Text("创建于 ${TimeUtils.formatDateTime(ticket.createdAt)}", fontSize = 11.sp, color = SylvieColors.textMuted)
                            }
                            if (ticket.lastReplyAt != null) {
                                Text("最近回复：${TimeUtils.formatDateTime(ticket.lastReplyAt)}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                            }
                            if (ticket.closedAt != null) {
                                Text("关闭时间：${TimeUtils.formatDateTime(ticket.closedAt)}", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                            }
                            Spacer(Modifier.height(10.dp))
                            if (ticket.status != 3) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("问题已解决？可关闭工单结束沟通", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.weight(1f))
                                    SylvieButton(
                                        text = "关闭工单",
                                        onClick = { showCloseConfirm = true },
                                        enabled = !state.closing,
                                        variant = SylvieButtonVariant.Outline,
                                        size = SylvieButtonSize.Small,
                                    )
                                }
                            } else {
                                Text("工单已关闭，如需继续帮助请新建工单", fontSize = 12.sp, color = SylvieColors.textMuted)
                            }
                        }
                    }

                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                            Text("问题描述", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                            Spacer(Modifier.height(8.dp))
                            Text(ticket.description, fontSize = 14.sp, lineHeight = 22.sp, color = SylvieColors.text)
                            if (ticket.images.isNotEmpty()) {
                                Spacer(Modifier.height(10.dp))
                                ImageThumbGrid(images = ticket.images, onPreview = { previewImage = it })
                            }
                            Spacer(Modifier.height(8.dp))
                            if (ticket.orderNo.isNotBlank()) {
                                CopyableText(text = ticket.orderNo, label = "关联订单", modifier = Modifier.padding(vertical = 3.dp))
                            }
                            if (ticket.contact.isNotBlank()) {
                                InfoRow("联系方式", ticket.contact)
                            }
                        }
                    }

                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                            Text("沟通记录（${detail.logs.count { !it.isInternal }}）", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                            Spacer(Modifier.height(10.dp))
                            val visibleLogs = detail.logs.filterNot { it.isInternal }
                            if (visibleLogs.isEmpty()) {
                                Text("暂无沟通记录", fontSize = 13.sp, color = SylvieColors.textMuted)
                            } else {
                                visibleLogs.forEachIndexed { index, log ->
                                    TicketLogBubble(log)
                                    if (index != visibleLogs.lastIndex) Spacer(Modifier.height(10.dp))
                                }
                            }
                        }
                    }

                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                            Text("回复工单", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                            Spacer(Modifier.height(8.dp))
                            if (ticket.status == 3) {
                                Text("工单已关闭，无法继续回复", fontSize = 13.sp, color = SylvieColors.textMuted)
                            } else {
                                SylvieTextField(
                                    value = state.replyContent,
                                    onValueChange = viewModel::setReplyContent,
                                    placeholder = "请输入回复内容（最多 500 字）",
                                    enabled = !state.replying,
                                    singleLine = false,
                                    minLines = 3,
                                    maxLines = 5,
                                    supportingText = "${state.replyContent.length}/500",
                                )
                                Spacer(Modifier.height(8.dp))
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                    SylvieButton(
                                        text = "发送回复",
                                        onClick = viewModel::sendReply,
                                        enabled = state.replyContent.isNotBlank() && !state.replying,
                                        loading = state.replying,
                                        size = SylvieButtonSize.Medium,
                                    )
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                }
            }
        }
    }

    if (showCloseConfirm) {
        ConfirmDialog(
            title = "关闭工单",
            message = "确定关闭该工单吗？关闭后无法继续回复。",
            confirmText = "确认关闭",
            destructive = true,
            loading = state.closing,
            onConfirm = {
                showCloseConfirm = false
                viewModel.closeTicket()
            },
            onDismiss = { if (!state.closing) showCloseConfirm = false },
        )
    }
    previewImage?.let { ImagePreviewDialog(url = it, onDismiss = { previewImage = null }) }
}

@Composable
private fun TicketLogBubble(log: TicketLogDto) {
    val isMember = log.operatorType == 0
    Box(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .align(if (isMember) Alignment.CenterEnd else Alignment.CenterStart)
                .fillMaxWidth(0.86f)
                .clip(RoundedCornerShape(12.dp))
                .background(if (isMember) SylvieColors.brand50 else SylvieColors.surfaceMuted)
                .padding(horizontal = 12.dp, vertical = 10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    when {
                        isMember -> "我"
                        log.operatorType == 1 -> log.operatorName.ifBlank { "客服" }
                        log.operatorType == 2 -> "系统"
                        else -> log.operatorName.ifBlank { "系统" }
                    },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = if (isMember) SylvieColors.brand700 else SylvieColors.textSecondary,
                )
                if (log.actionText.isNotBlank()) {
                    Spacer(Modifier.width(6.dp))
                    SylvieTag(log.actionText, TagTone.Neutral, small = true)
                }
                Spacer(Modifier.weight(1f))
                Text(TimeUtils.formatDateTime(log.createdAt), fontSize = 10.sp, color = SylvieColors.textMuted)
            }
            Text(
                log.content.ifBlank { log.actionText.ifBlank { "—" } },
                fontSize = 13.sp,
                lineHeight = 20.sp,
                color = SylvieColors.text,
                modifier = Modifier.padding(top = 5.dp),
            )
        }
    }
}
