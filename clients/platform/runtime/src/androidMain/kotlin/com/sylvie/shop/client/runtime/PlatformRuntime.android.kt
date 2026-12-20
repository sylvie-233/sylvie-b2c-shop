package com.sylvie.shop.client.runtime

import android.app.Application
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Build
import com.sylvie.shop.client.core.model.ClientPlatform
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Android 侧平台上下文。必须在 Application.onCreate 最早期调用 [init]。
 */
object AndroidPlatform {
    lateinit var application: Application
        private set

    fun init(application: Application) {
        this.application = application
    }
}

actual fun currentPlatform(): ClientPlatform = ClientPlatform.ANDROID

actual fun appDataDir(): String = AndroidPlatform.application.filesDir.absolutePath

actual fun appCacheDir(): String = AndroidPlatform.application.cacheDir.absolutePath

actual fun appLogDir(): String = File(appDataDir(), "logs").apply { mkdirs() }.absolutePath

actual fun isDebugBuild(): Boolean =
    (AndroidPlatform.application.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

actual fun copyTextToClipboard(text: String): Boolean = runCatching {
    val manager = AndroidPlatform.application.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    manager.setPrimaryClip(ClipData.newPlainText("sylvie", text))
    true
}.getOrDefault(false)

actual fun openExternalUrl(url: String): Boolean = runCatching {
    val trimmed = url.trim()
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return false
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(trimmed)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    AndroidPlatform.application.startActivity(intent)
    true
}.getOrDefault(false)

actual fun dialPhone(phone: String): Boolean = runCatching {
    val cleaned = phone.trim()
    if (cleaned.isEmpty()) return false
    val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$cleaned")).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    AndroidPlatform.application.startActivity(intent)
    true
}.getOrDefault(false)

actual fun installCrashHandler() {
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
        writeCrashLog("AndroidCrash", throwable)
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
            append("[$time] $tag (Android ${Build.VERSION.SDK_INT})\n")
            append(throwable.stackTraceToString())
            append("\n\n")
        },
    )
    file.absolutePath
}.getOrNull()
