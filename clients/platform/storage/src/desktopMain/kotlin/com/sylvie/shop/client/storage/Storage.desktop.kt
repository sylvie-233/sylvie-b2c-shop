package com.sylvie.shop.client.storage

import com.sylvie.shop.client.core.logging.AppLog
import com.sun.jna.platform.win32.Crypt32Util
import com.sylvie.shop.client.runtime.appDataDir
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.Base64
import java.util.Properties

private fun storageFile(name: String): File {
    val dir = File(appDataDir()).apply { mkdirs() }
    val safe = name.replace(Regex("""[^A-Za-z0-9_.-]"""), "_")
    return File(dir, "$safe.properties")
}

private fun loadProperties(file: File): Properties {
    val properties = Properties()
    if (file.isFile) {
        runCatching { FileInputStream(file).use { properties.load(it) } }
            .onFailure { AppLog.w("Storage", "读取 ${file.name} 失败，使用空配置", it) }
    }
    return properties
}

private fun saveProperties(file: File, properties: Properties) {
    file.parentFile?.mkdirs()
    val temp = File(file.parentFile, "${file.name}.tmp")
    FileOutputStream(temp).use { properties.store(it, "Sylvie client storage") }
    runCatching {
        Files.move(
            temp.toPath(),
            file.toPath(),
            StandardCopyOption.REPLACE_EXISTING,
            StandardCopyOption.ATOMIC_MOVE,
        )
    }.onFailure {
        Files.move(temp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING)
    }
}

private class DesktopKeyValueStore(
    private val file: File,
) : KeyValueStore {
    private val lock = Any()
    private val properties: Properties = loadProperties(file)

    override fun getString(key: String): String? = synchronized(lock) { properties.getProperty(key) }

    override fun putString(key: String, value: String) {
        synchronized(lock) {
            properties.setProperty(key, value)
            saveProperties(file, properties)
        }
    }

    override fun remove(key: String) {
        synchronized(lock) {
            properties.remove(key)
            saveProperties(file, properties)
        }
    }

    override fun clear() {
        synchronized(lock) {
            properties.clear()
            saveProperties(file, properties)
        }
    }

    override fun keys(): Set<String> = synchronized(lock) { properties.stringPropertyNames().toSet() }
}

actual fun createKeyValueStore(name: String): KeyValueStore = DesktopKeyValueStore(storageFile(name))

/**
 * Windows DPAPI 安全存储：
 * - 每条记录以当前 Windows 用户凭证加密（CryptProtectData / CryptUnprotectData），文件仅保存 Base64 密文；
 * - 非 Windows 平台或 DPAPI 不可用时退化为 Base64 并记录告警（仅用于本地开发）。
 */
private class DesktopSecureStorage(
    private val file: File,
) : SecureStorage {
    private val lock = Any()
    private val properties: Properties = loadProperties(file)
    private val dpapiAvailable: Boolean by lazy {
        runCatching {
            val probe = Crypt32Util.cryptProtectData("sylvie".toByteArray(Charsets.UTF_8))
            Crypt32Util.cryptUnprotectData(probe).contentEquals("sylvie".toByteArray(Charsets.UTF_8))
        }.onFailure {
            AppLog.w(TAG, "Windows DPAPI 不可用，安全存储降级（仅限开发环境）", it)
        }.getOrDefault(false)
    }

    override fun read(key: String): String? {
        val encoded = synchronized(lock) { properties.getProperty(key) } ?: return null
        return runCatching {
            val payload = Base64.getDecoder().decode(encoded)
            val plain = if (dpapiAvailable) {
                Crypt32Util.cryptUnprotectData(payload)
            } else {
                payload
            }
            String(plain, Charsets.UTF_8)
        }.onFailure {
            AppLog.w(TAG, "解密安全存储记录失败（可能来自其他 Windows 用户或机器）", it)
        }.getOrNull()
    }

    override fun write(key: String, value: String) {
        runCatching {
            val plain = value.toByteArray(Charsets.UTF_8)
            val encrypted = if (dpapiAvailable) {
                Crypt32Util.cryptProtectData(plain)
            } else {
                plain
            }
            val encoded = Base64.getEncoder().encodeToString(encrypted)
            synchronized(lock) {
                properties.setProperty(key, encoded)
                saveProperties(file, properties)
            }
        }.onFailure {
            AppLog.w(TAG, "写入安全存储失败", it)
        }
    }

    override fun remove(key: String) {
        synchronized(lock) {
            properties.remove(key)
            saveProperties(file, properties)
        }
    }

    override fun clear() {
        synchronized(lock) {
            properties.clear()
            saveProperties(file, properties)
        }
    }

    private companion object {
        const val TAG = "SecureStorage"
    }
}

actual fun createSecureStorage(name: String): SecureStorage {
    val dir = File(appDataDir(), "secure").apply { mkdirs() }
    val safe = name.replace(Regex("""[^A-Za-z0-9_.-]"""), "_")
    return DesktopSecureStorage(File(dir, "$safe.properties"))
}
