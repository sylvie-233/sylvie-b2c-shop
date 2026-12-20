package com.sylvie.shop.client.ui.media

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
            val name = uri.lastPathSegment?.substringAfterLast('/')?.substringAfterLast(':')
                ?.takeIf { it.isNotBlank() } ?: "image.${extensionOf(mimeType)}"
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
