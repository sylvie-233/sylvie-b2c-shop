package com.sylvie.shop.client.ui

import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.sylvie.shop.client.navigation.AppNavigator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** 应用级 CompositionLocal：由 apps:shell 的 SylvieApp 在根部统一提供。 */
val LocalAppNavigator = staticCompositionLocalOf<AppNavigator> {
    error("LocalAppNavigator 未提供：请在 SylvieApp 根部注入 AppNavigator")
}

fun interface MediaUrlResolver {
    fun resolve(path: String?): String?
}

/** 把契约中的 `/media/...` 等相对地址解析为可加载的绝对 URL。 */
val LocalMediaUrlResolver = staticCompositionLocalOf { MediaUrlResolver { raw -> raw } }

class UiMessenger(
    private val scope: CoroutineScope,
    private val snackbarHostState: SnackbarHostState,
) {
    private var currentJob: Job? = null

    fun show(message: String, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
        currentJob?.cancel()
        currentJob = scope.launch {
            val result = snackbarHostState.showSnackbar(
                message = message,
                actionLabel = actionLabel,
                withDismissAction = false,
                duration = if (actionLabel != null) SnackbarDuration.Long else SnackbarDuration.Short,
            )
            if (result == SnackbarResult.ActionPerformed) onAction?.invoke()
        }
    }
}

val LocalUiMessenger = staticCompositionLocalOf<UiMessenger> {
    error("LocalUiMessenger 未提供：请在 SylvieApp 根部注入")
}

/** 便捷读取：在 Composable 中提示一条 Snackbar。 */
@Composable
fun rememberMessenger(): UiMessenger = LocalUiMessenger.current

/**
 * 页面级底部操作栏高度上报器：应用壳根据它把全局 Snackbar 抬到操作栏上方，
 * 避免提示条遮挡“提交订单 / 加入购物车 / 立即支付”等主操作按钮。
 */
class ScreenFooterReporter {
    var height by mutableStateOf(0.dp)
}

val LocalScreenFooterReporter = staticCompositionLocalOf { ScreenFooterReporter() }

/** 在页面固定底部操作栏内调用，存在期间向应用壳上报占用的高度。 */
@Composable
fun ReportScreenFooter(height: Dp = 68.dp) {
    val reporter = LocalScreenFooterReporter.current
    DisposableEffect(reporter, height) {
        reporter.height = height
        onDispose { if (reporter.height == height) reporter.height = 0.dp }
    }
}
