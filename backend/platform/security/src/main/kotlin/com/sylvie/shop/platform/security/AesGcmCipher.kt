package com.sylvie.shop.platform.security

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * 敏感字段加密：AES-256-GCM。密钥来自配置字符串（经 SHA-256 派生 32 字节），
 * 输出 Base64(12 字节 IV + 密文 + 16 字节 tag)。
 */
class AesGcmCipher(secret: String) {
    private val key: SecretKeySpec
    private val random = SecureRandom()

    init {
        require(secret.isNotBlank()) { "AES key must not be blank" }
        val raw = secret.toByteArray(Charsets.UTF_8)
        val keyBytes = if (raw.size == 32) raw else MessageDigest.getInstance("SHA-256").digest(raw)
        key = SecretKeySpec(keyBytes, "AES")
    }

    fun encrypt(plain: String): String {
        val iv = ByteArray(12).also { random.nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        val encrypted = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(iv.size + encrypted.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(encrypted, 0, combined, iv.size, encrypted.size)
        return Base64.getEncoder().encodeToString(combined)
    }

    fun decrypt(encoded: String): String {
        val combined = Base64.getDecoder().decode(encoded)
        require(combined.size > 12 + 16) { "invalid cipher text" }
        val iv = combined.copyOfRange(0, 12)
        val cipherText = combined.copyOfRange(12, combined.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        return String(cipher.doFinal(cipherText), Charsets.UTF_8)
    }

    /** 对敏感字段做单向哈希（用于手机号等检索匹配，不用于密码）。 */
    fun blindIndex(value: String): String {
        val mac = javax.crypto.Mac.getInstance("HmacSHA256")
        mac.init(key)
        return mac.doFinal(value.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }
}
