package com.sylvie.shop.client.runtime

import com.sylvie.shop.client.core.model.ClientPlatform

/**
 * 平台运行时能力（expect/actual）。
 * Android 由 Application 调用 AndroidPlatform.init(context) 后可用；Desktop 无初始化前置。
 */
expect fun currentPlatform(): ClientPlatform

expect fun appDataDir(): String

expect fun appCacheDir(): String

expect fun appLogDir(): String

expect fun isDebugBuild(): Boolean

expect fun copyTextToClipboard(text: String): Boolean

expect fun openExternalUrl(url: String): Boolean

expect fun dialPhone(phone: String): Boolean

/** 安装全局未捕获异常处理器：崩溃信息落盘（脱敏），不阻断系统默认处理。 */
expect fun installCrashHandler()

/** 手动写入崩溃/诊断日志（返回落盘路径，失败返回 null）。 */
expect fun writeCrashLog(tag: String, throwable: Throwable): String?

/**
 * 开发环境默认后端地址：
 * - Android 使用 adb reverse（adb reverse tcp:8081 tcp:8081 && adb reverse tcp:9000 tcp:9000）后直连 127.0.0.1，
 *   兼容雷电/夜神等模拟器与真机 USB 调试，同时保证后端返回的预签名上传/媒体地址（127.0.0.1:9000）可达；
 * - Desktop 直连本机 127.0.0.1。
 * 可在应用「设置 → 服务器地址」中改为局域网地址。
 */
fun defaultApiBaseUrl(): String = when (currentPlatform()) {
    ClientPlatform.ANDROID -> "http://127.0.0.1:8081"
    ClientPlatform.DESKTOP -> "http://127.0.0.1:8081"
}

/** 文件选择器返回的图片字节（校验大小/类型由调用方负责）。 */
class PickedFile(
    val name: String,
    val mimeType: String,
    val bytes: ByteArray,
) {
    val sizeBytes: Long get() = bytes.size.toLong()
}

enum class CrashLogResult { WRITTEN, FAILED }
