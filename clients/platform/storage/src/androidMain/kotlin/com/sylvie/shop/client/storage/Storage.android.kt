package com.sylvie.shop.client.storage

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.runtime.AndroidPlatform
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private class AndroidKeyValueStore(
    private val prefs: SharedPreferences,
) : KeyValueStore {
    override fun getString(key: String): String? = prefs.getString(key, null)

    override fun putString(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }

    override fun remove(key: String) {
        prefs.edit().remove(key).apply()
    }

    override fun clear() {
        prefs.edit().clear().apply()
    }

    override fun keys(): Set<String> = prefs.all.keys.toSet()
}

actual fun createKeyValueStore(name: String): KeyValueStore {
    val prefs = AndroidPlatform.application.getSharedPreferences("sylvie_$name", Context.MODE_PRIVATE)
    return AndroidKeyValueStore(prefs)
}

/**
 * Android 安全存储：密文写入 SharedPreferences，密钥托管在 AndroidKeyStore（AES-256-GCM）。
 * 每条记录使用独立随机 IV（12 字节）并前置存储。
 */
private class AndroidSecureStorage(
    private val prefs: SharedPreferences,
) : SecureStorage {
    override fun read(key: String): String? {
        val encoded = prefs.getString(key, null) ?: return null
        return runCatching {
            val payload = Base64.decode(encoded, Base64.NO_WRAP)
            if (payload.size <= IV_LENGTH) return null
            val iv = payload.copyOfRange(0, IV_LENGTH)
            val ciphertext = payload.copyOfRange(IV_LENGTH, payload.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(TAG_BITS, iv))
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        }.onFailure {
            AppLog.w(TAG, "读取安全存储失败（可能密钥已失效），将忽略该记录", it)
        }.getOrNull()
    }

    override fun write(key: String, value: String) {
        runCatching {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
            val iv = cipher.iv
            val ciphertext = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
            val payload = iv + ciphertext
            prefs.edit().putString(key, Base64.encodeToString(payload, Base64.NO_WRAP)).apply()
        }.onFailure {
            AppLog.w(TAG, "写入安全存储失败", it)
        }
    }

    override fun remove(key: String) {
        prefs.edit().remove(key).apply()
    }

    override fun clear() {
        prefs.edit().clear().apply()
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.secretKey?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    private companion object {
        const val TAG = "SecureStorage"
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS = "sylvie_client_session_key_v1"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val IV_LENGTH = 12
        const val TAG_BITS = 128
    }
}

actual fun createSecureStorage(name: String): SecureStorage {
    val prefs = AndroidPlatform.application.getSharedPreferences("sylvie_secure_$name", Context.MODE_PRIVATE)
    return AndroidSecureStorage(prefs)
}
