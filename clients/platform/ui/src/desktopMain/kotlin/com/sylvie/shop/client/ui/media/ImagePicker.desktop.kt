package com.sylvie.shop.client.ui.media

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import com.sylvie.shop.client.runtime.PickedFile
import java.io.File
import java.nio.file.Files
import javax.swing.JFileChooser
import javax.swing.filechooser.FileNameExtensionFilter

@Composable
actual fun rememberImagePicker(onPicked: (PickedFile?) -> Unit): () -> Unit {
    val currentOnPicked by rememberUpdatedState(onPicked)
    return remember {
        {
            val chooser = JFileChooser().apply {
                dialogTitle = "选择图片（≤5MB）"
                fileSelectionMode = JFileChooser.FILES_ONLY
                isMultiSelectionEnabled = false
                fileFilter = FileNameExtensionFilter("图片文件 (*.jpg, *.jpeg, *.png, *.webp, *.gif)", "jpg", "jpeg", "png", "webp", "gif")
            }
            if (chooser.showOpenDialog(null) == JFileChooser.APPROVE_OPTION) {
                val file: File = chooser.selectedFile
                val picked = runCatching {
                    val mime = Files.probeContentType(file.toPath()) ?: guessMimeType(file.name)
                    PickedFile(file.name, mime, file.readBytes())
                }.getOrNull()
                currentOnPicked(picked)
            }
        }
    }
}

private fun guessMimeType(name: String): String = when {
    name.endsWith(".png", ignoreCase = true) -> "image/png"
    name.endsWith(".webp", ignoreCase = true) -> "image/webp"
    name.endsWith(".gif", ignoreCase = true) -> "image/gif"
    else -> "image/jpeg"
}
