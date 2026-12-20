package com.sylvie.shop.client.shell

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.core.model.AppInfo
import com.sylvie.shop.client.core.model.ClientPlatform
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.HelpDestination
import com.sylvie.shop.client.navigation.ServiceDestination
import com.sylvie.shop.client.runtime.appDataDir
import com.sylvie.shop.client.runtime.appLogDir
import com.sylvie.shop.client.runtime.currentPlatform
import com.sylvie.shop.client.runtime.defaultApiBaseUrl
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.storage.AppPreferences
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.components.InfoRow
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieCheckbox
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTextField
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import kotlinx.coroutines.launch
import org.koin.compose.koinInject

@Composable
fun SettingsScreen() {
    val preferences = koinInject<AppPreferences>()
    val sessionManager = koinInject<SessionManager>()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val scope = rememberCoroutineScope()
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    val platform = currentPlatform()

    var draft by remember { mutableStateOf(preferences.apiBaseUrlOverride.orEmpty()) }
    var minimizeToTray by remember { mutableStateOf(preferences.minimizeToTray) }
    val effectiveUrl = preferences.resolveApiBaseUrl()

    fun applyBaseUrl(newOverride: String?) {
        val previous = preferences.resolveApiBaseUrl()
        preferences.apiBaseUrlOverride = newOverride
        val current = preferences.resolveApiBaseUrl()
        draft = newOverride.orEmpty()
        if (current != previous) {
            scope.launch {
                sessionManager.clear()
                messenger.show("服务器地址已更新为 $current，请重新登录")
                navigator.resetToTab(AppTab.MINE)
            }
        } else {
            messenger.show("服务器地址未变化")
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        SylviePageTopBar(title = "设置", onBack = { navigator.pop() })
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                modifier = Modifier
                    .widthIn(max = 640.dp)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = if (expanded) 20.dp else 14.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("服务器地址", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Text(
                            "留空使用默认地址，或输入局域网/测试环境地址（如 http://192.168.1.10:8081）。修改后需要重新登录。",
                            fontSize = 12.sp,
                            lineHeight = 18.sp,
                            color = SylvieColors.textMuted,
                        )
                        InfoRow("当前生效", effectiveUrl, valueColor = SylvieColors.brand600)
                        InfoRow("平台默认", defaultApiBaseUrl())
                        if (platform == ClientPlatform.ANDROID) {
                            Text(
                                "提示：Android 端默认通过 adb reverse（adb reverse tcp:8081 tcp:8081 与 adb reverse tcp:9000 tcp:9000）访问本机后端；连接局域网后端时请在此填写电脑局域网 IP。",
                                fontSize = 11.sp,
                                lineHeight = 17.sp,
                                color = SylvieColors.textMuted,
                            )
                        }
                        SylvieTextField(
                            value = draft,
                            onValueChange = { draft = it.take(200) },
                            label = "自定义服务器地址",
                            placeholder = defaultApiBaseUrl(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            SylvieButton(
                                text = "恢复默认",
                                onClick = { applyBaseUrl(null) },
                                enabled = preferences.apiBaseUrlOverride != null,
                                variant = SylvieButtonVariant.Outline,
                                size = SylvieButtonSize.Medium,
                                modifier = Modifier.weight(1f),
                            )
                            SylvieButton(
                                text = "保存地址",
                                onClick = {
                                    val trimmed = draft.trim().trimEnd('/')
                                    if (trimmed.isEmpty()) {
                                        applyBaseUrl(null)
                                    } else if (!Regex("""^https?://[A-Za-z0-9.\-]+(:\d+)?(/.*)?$""").matches(trimmed)) {
                                        messenger.show("请输入以 http:// 或 https:// 开头的有效地址")
                                    } else {
                                        applyBaseUrl(trimmed)
                                    }
                                },
                                size = SylvieButtonSize.Medium,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }

                if (platform == ClientPlatform.DESKTOP) {
                    SylvieCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                            Text("桌面端偏好", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                            Spacer(Modifier.height(10.dp))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        minimizeToTray = !minimizeToTray
                                        preferences.minimizeToTray = minimizeToTray
                                    }
                                    .pointerHoverIcon(PointerIcon.Hand)
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                SylvieCheckbox(checked = minimizeToTray, onCheckedChange = {
                                    minimizeToTray = it
                                    preferences.minimizeToTray = it
                                })
                                Spacer(Modifier.width(10.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("关闭窗口时最小化到系统托盘", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
                                    Text("开启后可右键托盘图标显示主窗口或退出程序；关闭此项时点击关闭按钮直接退出", fontSize = 11.sp, lineHeight = 17.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                                }
                            }
                            SylvieDivider(modifier = Modifier.padding(vertical = 8.dp))
                            Text("窗口快捷键：Ctrl+1/2/3/4 切换首页/分类/购物车/我的，Ctrl+K 打开搜索，Alt+← 返回上一页。", fontSize = 11.sp, lineHeight = 17.sp, color = SylvieColors.textMuted)
                        }
                    }
                }

                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                        Text("关于", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                        Spacer(Modifier.height(8.dp))
                        InfoRow("应用名称", AppInfo.APP_NAME)
                        InfoRow("版本", "v${AppInfo.APP_VERSION}")
                        InfoRow("运行平台", platform.displayName)
                        InfoRow("数据目录", appDataDir())
                        InfoRow("日志目录", appLogDir())
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            SylvieButton(
                                text = "帮助中心",
                                onClick = { navigator.navigate(HelpDestination) },
                                variant = SylvieButtonVariant.Outline,
                                size = SylvieButtonSize.Small,
                                modifier = Modifier.weight(1f),
                            )
                            SylvieButton(
                                text = "客服中心",
                                onClick = { navigator.navigate(ServiceDestination()) },
                                variant = SylvieButtonVariant.Outline,
                                size = SylvieButtonSize.Small,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Spacer(Modifier.height(10.dp))
                        Text(
                            "© 2026 Sylvie · 单商户自营 B2C 商城客户端（Kotlin Multiplatform）",
                            fontSize = 11.sp,
                            color = SylvieColors.textMuted,
                        )
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }
}
