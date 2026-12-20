package com.sylvie.shop.client.account.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieIconButton
import com.sylvie.shop.client.ui.components.SylviePasswordField
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.components.SylvieTextLink
import com.sylvie.shop.client.ui.theme.SylvieColors
import org.koin.compose.koinInject
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun LoginScreen() {
    val viewModel: AuthViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val sessionManager = koinInject<SessionManager>()

    LaunchedEffect(Unit) {
        viewModel.onEnter()
        if (sessionManager.isAuthenticated()) navigator.completeLogin()
    }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is AuthEvent.LoginSuccess -> {
                    val message = when {
                        event.mergedCartCount > 0 && event.skippedCartCount > 0 ->
                            "已合并 ${event.mergedCartCount} 件购物车商品，${event.skippedCartCount} 件因下架/售罄/限购未合并"
                        event.mergedCartCount > 0 -> "已合并 ${event.mergedCartCount} 件购物车商品"
                        event.skippedCartCount > 0 -> "登录成功，${event.skippedCartCount} 件游客购物车商品因下架/售罄/限购未合并"
                        else -> "登录成功"
                    }
                    messenger.show(message)
                    navigator.completeLogin()
                }
                is AuthEvent.ShowMessage -> messenger.show(event.message)
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    0f to SylvieColors.brand50,
                    0.38f to SylvieColors.surfaceSubtle,
                    1f to SylvieColors.surfaceSubtle,
                ),
            ),
    ) {
        Column(modifier = Modifier.fillMaxSize().statusBarsPadding()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SylvieIconButton(
                    icon = Icons.Default.ArrowBack,
                    contentDescription = "返回",
                    onClick = { navigator.pop() },
                    tint = SylvieColors.ink700,
                )
            }
            Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                Column(
                    modifier = Modifier
                        .widthIn(max = 460.dp)
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 18.dp)
                        .padding(top = 6.dp, bottom = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .shadow(
                                elevation = 16.dp,
                                shape = RoundedCornerShape(20.dp),
                                ambientColor = SylvieColors.brand300,
                                spotColor = SylvieColors.brand300,
                            )
                            .clip(RoundedCornerShape(20.dp))
                            .background(Brush.linearGradient(listOf(SylvieColors.brand500, SylvieColors.brand400))),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text("S", color = Color.White, fontSize = 34.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(12.dp))
                    Text("Sylvie 商城", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                    Text("好物精选 · 品质生活", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                    Spacer(Modifier.height(20.dp))

                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = SylvieColors.surface,
                        shadowElevation = 6.dp,
                        border = BorderStroke(1.dp, SylvieColors.border.copy(alpha = 0.55f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 18.dp)) {
                            // 登录 / 注册分段切换
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(SylvieColors.surfaceMuted)
                                    .padding(4.dp),
                            ) {
                                AuthModeSegment(
                                    label = "登录",
                                    selected = state.mode == AuthMode.LOGIN,
                                    modifier = Modifier.weight(1f),
                                ) { viewModel.setMode(AuthMode.LOGIN) }
                                AuthModeSegment(
                                    label = "注册",
                                    selected = state.mode == AuthMode.REGISTER,
                                    modifier = Modifier.weight(1f),
                                ) { viewModel.setMode(AuthMode.REGISTER) }
                            }

                            if (state.mode == AuthMode.LOGIN) {
                                Spacer(Modifier.height(14.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    MethodTab(
                                        label = "验证码登录",
                                        selected = state.method == LoginMethod.SMS,
                                        onClick = { viewModel.setMethod(LoginMethod.SMS) },
                                    )
                                    Box(
                                        modifier = Modifier
                                            .padding(horizontal = 12.dp)
                                            .width(1.dp)
                                            .height(12.dp)
                                            .background(SylvieColors.borderStrong),
                                    )
                                    MethodTab(
                                        label = "密码登录",
                                        selected = state.method == LoginMethod.PASSWORD,
                                        onClick = { viewModel.setMethod(LoginMethod.PASSWORD) },
                                    )
                                }
                            }
                            Spacer(Modifier.height(16.dp))

                            SylvieTextField(
                                value = state.mobile,
                                onValueChange = viewModel::setMobile,
                                label = "手机号",
                                placeholder = "请输入 11 位手机号",
                                error = state.fieldErrors["mobile"],
                                enabled = !state.submitting,
                                leadingIcon = {
                                    Text("+86", fontSize = 14.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(start = 12.dp))
                                },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Next),
                            )
                            Spacer(Modifier.height(12.dp))

                            if (state.mode == AuthMode.REGISTER || state.method == LoginMethod.SMS) {
                                SylvieTextField(
                                    value = state.code,
                                    onValueChange = viewModel::setCode,
                                    label = "短信验证码",
                                    placeholder = "请输入 6 位验证码",
                                    error = state.fieldErrors["code"],
                                    enabled = !state.submitting,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next),
                                    trailingIcon = {
                                        val canSend = state.smsCountdown == 0 && !state.sendingCode && !state.submitting
                                        Text(
                                            text = when {
                                                state.sendingCode -> "发送中"
                                                state.smsCountdown > 0 -> "${state.smsCountdown}s 后重发"
                                                else -> "获取验证码"
                                            },
                                            fontSize = 12.sp,
                                            color = if (canSend) SylvieColors.brand600 else SylvieColors.ink400,
                                            fontWeight = FontWeight.Medium,
                                            modifier = Modifier
                                                .clickable(enabled = canSend, role = Role.Button) { viewModel.sendCode() }
                                                .then(if (canSend) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier)
                                                .padding(horizontal = 8.dp, vertical = 6.dp),
                                        )
                                    },
                                )
                                val devHint = state.devCodeHint
                                if (!devHint.isNullOrBlank()) {
                                    Text(
                                        devHint,
                                        fontSize = 11.sp,
                                        color = SylvieColors.brand600,
                                        modifier = Modifier.padding(top = 5.dp, start = 2.dp),
                                    )
                                }
                                Spacer(Modifier.height(12.dp))
                            }

                            if (state.mode == AuthMode.LOGIN && state.method == LoginMethod.PASSWORD) {
                                SylviePasswordField(
                                    value = state.password,
                                    onValueChange = viewModel::setPassword,
                                    label = "登录密码",
                                    placeholder = "请输入登录密码",
                                    error = state.fieldErrors["password"],
                                    onImeAction = { viewModel.submit() },
                                )
                            } else if (state.mode == AuthMode.REGISTER) {
                                SylviePasswordField(
                                    value = state.password,
                                    onValueChange = viewModel::setPassword,
                                    label = "设置密码（选填）",
                                    placeholder = "6-32 位，设置后可用密码登录",
                                    error = state.fieldErrors["password"],
                                    imeAction = ImeAction.Next,
                                )
                                Spacer(Modifier.height(12.dp))
                                SylvieTextField(
                                    value = state.nickname,
                                    onValueChange = viewModel::setNickname,
                                    label = "昵称（选填）",
                                    placeholder = "2-20 个字符，默认使用手机尾号",
                                    error = state.fieldErrors["nickname"],
                                    enabled = !state.submitting,
                                    keyboardActions = KeyboardActions(onDone = { viewModel.submit() }),
                                )
                            }

                            if (!state.error.isNullOrBlank() && state.fieldErrors.isEmpty()) {
                                Spacer(Modifier.height(12.dp))
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(SylvieColors.danger50)
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                ) {
                                    Text(state.error.orEmpty(), fontSize = 12.sp, color = SylvieColors.danger600)
                                }
                            }

                            Spacer(Modifier.height(18.dp))
                            SylvieButton(
                                text = when (state.mode) {
                                    AuthMode.LOGIN -> "登录"
                                    AuthMode.REGISTER -> "注册并登录"
                                },
                                onClick = viewModel::submit,
                                enabled = !state.submitting,
                                loading = state.submitting,
                                size = SylvieButtonSize.Large,
                                modifier = Modifier.fillMaxWidth().height(50.dp),
                            )
                            Spacer(Modifier.height(12.dp))
                            Text(
                                text = when (state.mode) {
                                    AuthMode.LOGIN -> "验证码登录未注册的手机号会自动注册"
                                    AuthMode.REGISTER -> "注册即表示同意《用户协议》与《隐私政策》"
                                },
                                fontSize = 11.sp,
                                color = SylvieColors.textMuted,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    Spacer(Modifier.height(16.dp))
                    Surface(
                        onClick = { viewModel.fillDemoAccount() },
                        shape = RoundedCornerShape(12.dp),
                        color = SylvieColors.surface,
                        border = BorderStroke(1.dp, SylvieColors.brand100),
                        modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("演示账号", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.brand700)
                            Spacer(Modifier.width(8.dp))
                            Text("13800138000 / 123456", fontSize = 12.sp, color = SylvieColors.textSecondary)
                            Spacer(Modifier.width(8.dp))
                            Text("一键填入", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = SylvieColors.brand600)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    SylvieTextLink(
                        text = "先逛逛，随便看看",
                        onClick = { navigator.resetToTab(AppTab.HOME) },
                        color = SylvieColors.textSecondary,
                    )
                }
            }
        }
    }
}

@Composable
private fun AuthModeSegment(
    label: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(9.dp))
            .background(if (selected) SylvieColors.surface else Color.Transparent)
            .border(
                width = 1.dp,
                color = if (selected) SylvieColors.border else Color.Transparent,
                shape = RoundedCornerShape(9.dp),
            )
            .clickable(role = Role.Tab, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            fontSize = 14.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            color = if (selected) SylvieColors.brand600 else SylvieColors.textSecondary,
        )
    }
}

@Composable
private fun MethodTab(label: String, selected: Boolean, onClick: () -> Unit) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = label,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            color = if (selected) SylvieColors.brand600 else SylvieColors.textSecondary,
            modifier = Modifier
                .clip(RoundedCornerShape(6.dp))
                .clickable(role = Role.Tab, onClick = onClick)
                .pointerHoverIcon(PointerIcon.Hand)
                .padding(horizontal = 6.dp, vertical = 4.dp),
        )
        Box(
            modifier = Modifier
                .width(if (selected) 18.dp else 0.dp)
                .height(2.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(if (selected) SylvieColors.brand500 else Color.Transparent),
        )
    }
}
