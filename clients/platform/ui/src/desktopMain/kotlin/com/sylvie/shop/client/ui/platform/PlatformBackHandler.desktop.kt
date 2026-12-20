package com.sylvie.shop.client.ui.platform

import androidx.compose.runtime.Composable

@Composable
actual fun PlatformBackHandler(enabled: Boolean, onBack: () -> Unit) {
    // Desktop 由窗口级快捷键（Alt+←）与页面返回按钮处理
}
