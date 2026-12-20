package com.sylvie.shop.client.storage

/** 普通键值存储：偏好设置、游客购物车、搜索历史、窗口位置等非敏感数据。 */
interface KeyValueStore {
    fun getString(key: String): String?
    fun putString(key: String, value: String)
    fun remove(key: String)
    fun clear()
    fun keys(): Set<String>
}

/**
 * 安全存储：Android 使用 AndroidKeyStore AES-GCM，Windows 桌面使用 DPAPI（当前用户绑定）。
 * 仅用于 refreshToken / 会话等敏感信息。
 */
interface SecureStorage {
    fun read(key: String): String?
    fun write(key: String, value: String)
    fun remove(key: String)
    fun clear()
}

expect fun createKeyValueStore(name: String): KeyValueStore

expect fun createSecureStorage(name: String): SecureStorage
