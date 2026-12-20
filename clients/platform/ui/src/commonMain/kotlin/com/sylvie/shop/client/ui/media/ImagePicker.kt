package com.sylvie.shop.client.ui.media

import androidx.compose.runtime.Composable
import com.sylvie.shop.client.runtime.PickedFile

/**
 * 跨平台图片选择入口：
 * - Android：系统内容选择器（ActivityResultContracts.GetContent）；
 * - Desktop：AWT JFileChooser。
 * 返回的启动函数调用后异步回调 [onPicked]；用户取消时回调 null。
 */
@Composable
expect fun rememberImagePicker(onPicked: (PickedFile?) -> Unit): () -> Unit
