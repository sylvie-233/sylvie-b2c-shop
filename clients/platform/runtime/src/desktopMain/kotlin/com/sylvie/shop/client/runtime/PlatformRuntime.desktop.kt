package com.sylvie.shop.client.runtime

import com.sylvie.shop.client.core.model.ClientPlatform
import java.awt.Desktop
import java.awt.Toolkit
import java.awt.datatransfer.StringSelection
import java.io.File
import java.net.URI
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun resolveDataDir(): File {
    val systemOverride = System.getProperty("sylvie.home")?.trim().orEmpty()
    if (systemOverride.isNotEmpty()) return File(systemOverride)
    val override = System.getenv("SYLVIE_CLIENT_HOME")?.trim().orEmpty()
    if (override.isNotEmpty()) return File(override)
    val localAppData = System.getenv("LOCALAPPDATA")?.trim().orEmpty()
    return if (localAppData.isNotEmpty()) {
        File(localAppData, "SylvieShop")
    } else {
        File(System.getProperty("user.home"), ".sylvie-shop")
    }
}

actual fun currentPlatform(): ClientPlatform = ClientPlatform.DESKTOP

actual fun appDataDir(): String = resolveDataDir().absolutePath

actual fun appCacheDir(): String = File(resolveDataDir(), "cache").absolutePath

actual fun appLogDir(): String = File(resolveDataDir(), "logs").let { dir ->
    dir.mkdirs()
    dir.absolutePath
}

actual fun isDebugBuild(): Boolean =
    System.getProperty("sylvie.debug", "false").equals("true", ignoreCase = true)

actual fun copyTextToClipboard(text: String): Boolean = runCatching {
    Toolkit.getDefaultToolkit().systemClipboard.setContents(StringSelection(text), null)
    true
}.getOrDefault(false)

actual fun openExternalUrl(url: String): Boolean = runCatching {
    val trimmed = url.trim()
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return false
    if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
        Desktop.getDesktop().browse(URI(trimmed))
    } else {
        ProcessBuilder("rundll32", "url.dll,FileProtocolHandler", trimmed).start()
    }
    true
}.getOrDefault(false)

actual fun dialPhone(phone: String): Boolean = false

actual fun installCrashHandler() {
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
        writeCrashLog("UncaughtException-${thread.name}", throwable)
        previous?.uncaughtException(thread, throwable)
    }
}

actual fun writeCrashLog(tag: String, throwable: Throwable): String? = runCatching {
    val dir = File(appLogDir()).apply { mkdirs() }
    val stamp = SimpleDateFormat("yyyyMMdd", Locale.US).format(Date())
    val file = File(dir, "crash-$stamp.log")
    val time = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
    file.appendText(
        buildString {
            append("[$time] $tag (Windows ${System.getProperty("os.version")})\n")
            append(throwable.stackTraceToString())
            append("\n\n")
        },
    )
    file.absolutePath
}.getOrNull()
