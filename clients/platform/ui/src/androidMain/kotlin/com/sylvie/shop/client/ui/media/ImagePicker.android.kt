package com.sylvie.shop.client.ui.media

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalContext
import com.sylvie.shop.client.runtime.PickedFile

@Composable
actual fun rememberImagePicker(onPicked: (PickedFile?) -> Unit): () -> Unit {
    val context = LocalContext.current
    val currentOnPicked by rememberUpdatedState(onPicked)
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) {
            currentOnPicked(null)
            return@rememberLauncherForActivityResult
        }
        val picked = runCatching {
            val mimeType = context.contentResolver.getType(uri) ?: guessMimeType(uri.toString())
            val bytes = context.contentResolver.openInputStream(uri)?.use { input ->
                input.readBytes()
            } ?: ByteArray(0)
            val extension = extensionOf(mimeType)
            // 优先读取系统显示名；内容 URI 的 lastPathSegment 往往没有扩展名，
            // 会导致后端对象存储按扩展名校验/生成公网地址失败，因此无扩展名时补全。
            val displayName = runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) cursor.getString(0) else null
                }
            }.getOrNull()?.trim().orEmpty()
            val rawName = displayName.ifBlank {
                uri.lastPathSegment?.substringAfterLast('/')?.substringAfterLast(':').orEmpty()
            }.ifBlank { "image_$extension" }
            val name = if (rawName.substringAfterLast('.', "").isBlank()) "$rawName.$extension" else rawName
            PickedFile(name, mimeType, bytes)
        }.getOrNull()
        currentOnPicked(picked)
    }
    return { launcher.launch("image/*") }
}

private fun guessMimeType(uri: String): String = when {
    uri.endsWith(".png", ignoreCase = true) -> "image/png"
    uri.endsWith(".webp", ignoreCase = true) -> "image/webp"
    uri.endsWith(".gif", ignoreCase = true) -> "image/gif"
    else -> "image/jpeg"
}

private fun extensionOf(mime: String): String = when (mime) {
    "image/png" -> "png"
    "image/webp" -> "webp"
    "image/gif" -> "gif"
    else -> "jpg"
}
