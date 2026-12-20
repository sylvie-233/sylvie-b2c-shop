package com.sylvie.shop.client.ui.platform

import androidx.compose.runtime.Composable

/** 平台返回键处理：Android 接管系统返回手势；Desktop 无操作（改由快捷键 Alt+← / 返回按钮）。 */
@Composable
expect fun PlatformBackHandler(enabled: Boolean, onBack: () -> Unit)
