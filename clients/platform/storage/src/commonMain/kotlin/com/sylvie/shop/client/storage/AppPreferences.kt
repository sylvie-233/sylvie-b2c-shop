package com.sylvie.shop.client.storage

import com.sylvie.shop.client.core.id.randomUuid
import com.sylvie.shop.client.runtime.defaultApiBaseUrl
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * 应用偏好设置门面（基于 KeyValueStore）：
 * - API 基址覆盖（用于真机/局域网联调、桌面切换环境）；
 * - 搜索历史（最多 10 条，去重前置）；
 * - 匿名访客 ID（埋点用）；
 * - 桌面窗口位置/尺寸等。
 */
class AppPreferences(
    private val store: KeyValueStore,
    private val json: Json = Json { ignoreUnknownKeys = true },
) {
    var apiBaseUrlOverride: String?
        get() = store.getString(KEY_API_BASE)?.trim()?.takeIf { it.isNotEmpty() }
        set(value) {
            val normalized = value?.trim()?.trimEnd('/').orEmpty()
            if (normalized.isEmpty()) store.remove(KEY_API_BASE) else store.putString(KEY_API_BASE, normalized)
        }

    /** 实际生效的 API 基址（覆盖值优先，否则平台默认值）。 */
    fun resolveApiBaseUrl(): String = apiBaseUrlOverride ?: defaultApiBaseUrl()

    var visitorId: String
        get() {
            val existing = store.getString(KEY_VISITOR_ID)?.takeIf { it.isNotBlank() && it.length <= 48 }
            if (existing != null) return existing
            val created = "v_" + randomUuid().replace("-", "").take(24)
            store.putString(KEY_VISITOR_ID, created)
            return created
        }
        set(value) {
            val trimmed = value.trim().take(48)
            if (trimmed.isEmpty()) store.remove(KEY_VISITOR_ID) else store.putString(KEY_VISITOR_ID, trimmed)
        }

    var searchHistory: List<String>
        get() {
            val raw = store.getString(KEY_SEARCH_HISTORY) ?: return emptyList()
            return runCatching { json.decodeFromString<List<String>>(raw) }.getOrDefault(emptyList())
        }
        set(value) {
            val normalized = value.map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(MAX_SEARCH_HISTORY)
            if (normalized.isEmpty()) store.remove(KEY_SEARCH_HISTORY)
            else store.putString(KEY_SEARCH_HISTORY, json.encodeToString(normalized))
        }

    fun addSearchHistory(keyword: String) {
        val trimmed = keyword.trim().take(50)
        if (trimmed.isEmpty()) return
        searchHistory = listOf(trimmed) + searchHistory.filterNot { it == trimmed }
    }

    fun removeSearchHistory(keyword: String) {
        searchHistory = searchHistory.filterNot { it == keyword }
    }

    fun clearSearchHistory() {
        store.remove(KEY_SEARCH_HISTORY)
    }

    var desktopWindowBounds: String?
        get() = store.getString(KEY_WINDOW_BOUNDS)
        set(value) {
            if (value.isNullOrBlank()) store.remove(KEY_WINDOW_BOUNDS) else store.putString(KEY_WINDOW_BOUNDS, value)
        }

    var minimizeToTray: Boolean
        get() = store.getString(KEY_MINIMIZE_TO_TRAY)?.toBooleanStrictOrNull() ?: false
        set(value) = store.putString(KEY_MINIMIZE_TO_TRAY, value.toString())

    var trayNoticeShown: Boolean
        get() = store.getString(KEY_TRAY_NOTICE)?.toBooleanStrictOrNull() ?: false
        set(value) = store.putString(KEY_TRAY_NOTICE, value.toString())

    var lastSeenAnnouncementVersion: String?
        get() = store.getString(KEY_LAST_VERSION)
        set(value) {
            if (value.isNullOrBlank()) store.remove(KEY_LAST_VERSION) else store.putString(KEY_LAST_VERSION, value)
        }

    /** 清空偏好（退出登录/重置环境时保留 API 基址与访客 ID）。 */
    fun clearUserScopedData() {
        store.remove(KEY_SEARCH_HISTORY)
    }

    private companion object {
        const val KEY_API_BASE = "api_base_url"
        const val KEY_VISITOR_ID = "visitor_id"
        const val KEY_SEARCH_HISTORY = "search_history"
        const val KEY_WINDOW_BOUNDS = "desktop_window_bounds"
        const val KEY_MINIMIZE_TO_TRAY = "desktop_minimize_to_tray"
        const val KEY_TRAY_NOTICE = "desktop_tray_notice_shown"
        const val KEY_LAST_VERSION = "last_seen_version"
        const val MAX_SEARCH_HISTORY = 10
    }
}
