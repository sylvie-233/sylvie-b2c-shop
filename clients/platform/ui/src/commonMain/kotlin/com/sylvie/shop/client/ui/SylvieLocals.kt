package com.sylvie.shop.client.ui

import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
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
