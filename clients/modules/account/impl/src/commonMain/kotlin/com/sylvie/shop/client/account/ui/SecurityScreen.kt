package com.sylvie.shop.client.account.ui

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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.account.domain.maskedMobileOrRaw
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylviePasswordField
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun SecurityScreen() {
    val viewModel: SecurityViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    var showCancelConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(viewModel) {
        viewModel.onEnter()
        viewModel.events.collect { event ->
            when (event) {
                is SecurityEvent.ShowMessage -> messenger.show(event.message)
                SecurityEvent.PasswordChanged -> {
                    messenger.show("密码已修改，请重新登录")
                    navigator.resetToRoots(AppTab.MINE)
                }
                SecurityEvent.MobileChanged -> messenger.show("手机号已更换")
                SecurityEvent.AccountCancelled -> {
                    messenger.show("注销申请已提交，7 天后账号将被匿名化")
                    navigator.resetToRoots(AppTab.HOME)
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "账户安全", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                modifier = Modifier
                    .widthIn(max = 600.dp)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("当前绑定手机号", fontSize = 12.sp, color = SylvieColors.textMuted)
                            Text(
                                state.member?.maskedMobileOrRaw() ?: "--",
                                fontSize = 18.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = SylvieColors.text,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                        }
                        Text("手机号用于登录、找回密码与接收订单通知", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.widthIn(max = 180.dp))
                    }
                }

                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("修改登录密码", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Text("若当前账号未设置密码，原密码可留空；修改成功后需要重新登录。", fontSize = 11.sp, color = SylvieColors.textMuted)
                        SylviePasswordField(
                            value = state.oldPassword,
                            onValueChange = viewModel::setOldPassword,
                            label = "原密码（首次设置可留空）",
                            placeholder = "请输入原密码",
                            error = state.passwordErrors["oldPassword"],
                            imeAction = ImeAction.Next,
                        )
                        SylviePasswordField(
                            value = state.newPassword,
                            onValueChange = viewModel::setNewPassword,
                            label = "新密码",
                            placeholder = "6-32 位新密码",
                            error = state.passwordErrors["newPassword"],
                            imeAction = ImeAction.Next,
                        )
                        SylviePasswordField(
                            value = state.confirmPassword,
                            onValueChange = viewModel::setConfirmPassword,
                            label = "确认新密码",
                            placeholder = "再次输入新密码",
                            error = state.passwordErrors["confirmPassword"],
                            onImeAction = { viewModel.changePassword() },
                        )
                        SylvieButton(
                            text = "修改密码",
                            onClick = viewModel::changePassword,
                            enabled = !state.changingPassword,
                            loading = state.changingPassword,
                            size = SylvieButtonSize.Medium,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("更换绑定手机号", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Text("需同时验证原手机号与新手机号，验证码 60 秒内有效。", fontSize = 11.sp, color = SylvieColors.textMuted)
                        SylvieTextField(
                            value = state.oldCode,
                            onValueChange = viewModel::setOldCode,
                            label = "原手机号验证码",
                            placeholder = "请输入 6 位验证码",
                            error = state.mobileErrors["oldCode"],
                            enabled = !state.changingMobile,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            trailingIcon = {
                                SendCodeAction(
                                    countdown = state.oldCountdown,
                                    sending = state.sendingOld,
                                    enabled = !state.changingMobile,
                                    onClick = viewModel::sendOldCode,
                                )
                            },
                        )
                        val oldHint = state.oldDevHint
                        if (!oldHint.isNullOrBlank()) {
                            Text(oldHint, fontSize = 11.sp, color = SylvieColors.brand600)
                        }
                        SylvieTextField(
                            value = state.newMobile,
                            onValueChange = viewModel::setNewMobile,
                            label = "新手机号",
                            placeholder = "请输入 11 位新手机号",
                            error = state.mobileErrors["newMobile"],
                            enabled = !state.changingMobile,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            leadingIcon = {
                                Text("+86", fontSize = 14.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(start = 12.dp))
                            },
                        )
                        SylvieTextField(
                            value = state.newCode,
                            onValueChange = viewModel::setNewCode,
                            label = "新手机号验证码",
                            placeholder = "请输入 6 位验证码",
                            error = state.mobileErrors["newCode"],
                            enabled = !state.changingMobile,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            trailingIcon = {
                                SendCodeAction(
                                    countdown = state.newCountdown,
                                    sending = state.sendingNew,
                                    enabled = !state.changingMobile,
                                    onClick = viewModel::sendNewCode,
                                )
                            },
                        )
                        val newHint = state.newDevHint
                        if (!newHint.isNullOrBlank()) {
                            Text(newHint, fontSize = 11.sp, color = SylvieColors.brand600)
                        }
                        SylvieButton(
                            text = "更换手机号",
                            onClick = viewModel::changeMobile,
                            enabled = !state.changingMobile,
                            loading = state.changingMobile,
                            size = SylvieButtonSize.Medium,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("账号注销", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Text(
                            "注销申请提交后进入 7 天冷静期，到期后账号将被匿名化，订单与财务数据依法保留。冷静期内可重新登录撤销申请。",
                            fontSize = 12.sp,
                            lineHeight = 18.sp,
                            color = SylvieColors.textMuted,
                        )
                        SylvieButton(
                            text = "申请注销账号",
                            onClick = { showCancelConfirm = true },
                            enabled = !state.cancelling,
                            variant = SylvieButtonVariant.Outline,
                            size = SylvieButtonSize.Medium,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }

    if (showCancelConfirm) {
        ConfirmDialog(
            title = "申请注销账号",
            message = "注销申请提交后进入 7 天冷静期，到期后账号将被匿名化，订单与财务数据依法保留。确定继续吗？",
            confirmText = "确认注销",
            destructive = true,
            loading = state.cancelling,
            onConfirm = {
                showCancelConfirm = false
                viewModel.cancelAccount()
            },
            onDismiss = { if (!state.cancelling) showCancelConfirm = false },
        )
    }
}

@Composable
private fun SendCodeAction(
    countdown: Int,
    sending: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val canClick = enabled && countdown == 0 && !sending
    Text(
        text = when {
            sending -> "发送中"
            countdown > 0 -> "${countdown}s 后重发"
            else -> "获取验证码"
        },
        fontSize = 12.sp,
        color = if (canClick) SylvieColors.brand600 else SylvieColors.ink400,
        fontWeight = FontWeight.Medium,
        modifier = Modifier
            .clickable(enabled = canClick, role = Role.Button, onClick = onClick)
            .then(if (canClick) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier)
            .padding(horizontal = 8.dp, vertical = 6.dp),
    )
}
