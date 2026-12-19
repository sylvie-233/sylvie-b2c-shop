package com.sylvie.shop.platform.security

import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

/**
 * Argon2id 密码哈希（BouncyCastle 纯 Java 实现，跨平台无 native 依赖）。
 * 存储格式：$argon2id$v=19$m=65536,t=3,p=4$<saltB64>$<hashB64>
 */
class PasswordHasher(
    private val memoryKb: Int = 65536,
    private val iterations: Int = 3,
    private val parallelism: Int = 4,
    private val hashLength: Int = 32,
    private val saltLength: Int = 16,
) {
    private val random = SecureRandom()

    fun hash(password: String): String {
        val salt = ByteArray(saltLength).also { random.nextBytes(it) }
        val hash = argon2id(password, salt, memoryKb, iterations, parallelism, hashLength)
        val encoder = Base64.getEncoder().withoutPadding()
        return "\$argon2id\$v=19\$m=$memoryKb,t=$iterations,p=$parallelism\$${encoder.encodeToString(salt)}\$${encoder.encodeToString(hash)}"
    }

    fun verify(password: String, encoded: String): Boolean {
        if (!encoded.startsWith("\$argon2id\$")) return false
        return try {
            val parts = encoded.split('$')
            // parts: ["", "argon2id", "v=19", "m=...,t=...,p=...", salt, hash]
            if (parts.size != 6) return false
            val params = parts[3].split(',').associate { kv ->
                val (k, v) = kv.split('=', limit = 2)
                k to v.toInt()
            }
            val m = params["m"] ?: return false
            val t = params["t"] ?: return false
            val p = params["p"] ?: return false
            val decoder = Base64.getDecoder()
            val salt = decoder.decode(parts[4])
            val expected = decoder.decode(parts[5])
            val actual = argon2id(password, salt, m, t, p, expected.size)
            MessageDigest.isEqual(expected, actual)
        } catch (e: Exception) {
            false
        }
    }

    private fun argon2id(password: String, salt: ByteArray, m: Int, t: Int, p: Int, len: Int): ByteArray {
        val params = Argon2Parameters.Builder(Argon2Parameters.ARGON2_id)
            .withVersion(Argon2Parameters.ARGON2_VERSION_13)
            .withIterations(t.coerceAtLeast(1))
            .withMemoryAsKB(m.coerceAtLeast(8 * p))
            .withParallelism(p.coerceAtLeast(1))
            .withSalt(salt)
            .build()
        val generator = Argon2BytesGenerator()
        generator.init(params)
        val out = ByteArray(len)
        generator.generateBytes(password.toByteArray(Charsets.UTF_8), out)
        return out
    }
}
