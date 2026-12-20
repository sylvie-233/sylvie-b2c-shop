package com.sylvie.shop.client.network

import com.sylvie.shop.client.storage.AppPreferences

/**
 * API 基址与媒体地址解析：
 * - 支持在设置页覆盖后端地址（真机/局域网联调）；
 * - 契约中 `/media/...` 等相对路径按当前 API 基址补全为绝对地址，交给 Coil 加载。
 */
class ApiBaseUrlProvider(
    private val preferences: AppPreferences,
) {
    fun baseUrl(): String = preferences.resolveApiBaseUrl().trimEnd('/')

    fun mediaUrl(raw: String?): String? {
        val value = raw?.trim().orEmpty()
        if (value.isEmpty()) return null
        if (value.startsWith("http://", ignoreCase = true) ||
            value.startsWith("https://", ignoreCase = true) ||
            value.startsWith("data:", ignoreCase = true) ||
            value.startsWith("file:", ignoreCase = true)
        ) {
            return value
        }
        val base = baseUrl()
        return if (value.startsWith("/")) "$base$value" else "$base/$value"
    }

    fun wsBaseUrl(): String = baseUrl()
        .replaceFirst("https://", "wss://")
        .replaceFirst("http://", "ws://")
}
