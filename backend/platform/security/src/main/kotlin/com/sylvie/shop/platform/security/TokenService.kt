package com.sylvie.shop.platform.security

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.TimeUtils
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.LocalDateTime
import java.util.Base64

data class RefreshTokenRecord(
    val id: Long,
    val subjectType: Int,
    val subjectId: Long,
    val tokenHash: String,
    val device: String,
    val ip: String,
    val userAgent: String,
    val expiresAt: LocalDateTime,
    val revokedAt: LocalDateTime?,
    val createdAt: LocalDateTime,
)

data class NewRefreshToken(
    val subjectType: Int,
    val subjectId: Long,
    val tokenHash: String,
    val device: String,
    val ip: String,
    val userAgent: String,
    val expiresAt: LocalDateTime,
)

/** refresh token 持久化端口（由 system 模块基于 sys_refresh_token 实现）。 */
interface TokenRepository {
    fun save(record: NewRefreshToken): Long
    fun findByHash(tokenHash: String): RefreshTokenRecord?
    fun revoke(id: Long, revokedAt: LocalDateTime)
    fun revokeAll(subjectType: Int, subjectId: Long, revokedAt: LocalDateTime)
}

data class TokenPair(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: LocalDateTime,
)

/**
 * 双 Token 服务：access 30 分钟（JWT），refresh 7 天且每次刷新轮换。
 * refresh token 仅存 SHA-256 哈希，泄露库表也无法直接使用。
 */
class TokenService(
    private val jwt: JwtService,
    private val repository: TokenRepository,
    private val accessTtlSeconds: Long = 30 * 60,
    private val refreshTtlDays: Long = 7,
) {
    private val random = SecureRandom()

    fun issuePair(
        subjectType: Int,
        subjectId: Long,
        audience: String,
        extraClaims: Map<String, String> = emptyMap(),
        device: String = "",
        ip: String = "",
        userAgent: String = "",
    ): TokenPair {
        val accessToken = jwt.issueAccess(subjectType, subjectId, audience, extraClaims, accessTtlSeconds)
        val rawRefresh = newRawRefreshToken()
        val expiresAt = TimeUtils.now().plusDays(refreshTtlDays)
        repository.save(
            NewRefreshToken(
                subjectType = subjectType,
                subjectId = subjectId,
                tokenHash = hashToken(rawRefresh),
                device = device.take(64),
                ip = ip.take(45),
                userAgent = userAgent.take(255),
                expiresAt = expiresAt,
            )
        )
        return TokenPair(
            accessToken = accessToken,
            refreshToken = rawRefresh,
            expiresInSeconds = accessTtlSeconds,
            refreshExpiresAt = expiresAt,
        )
    }

    /** 刷新并轮换：旧 refresh token 立即失效，返回新的 token 对。 */
    fun refresh(
        rawRefreshToken: String,
        subjectType: Int,
        audience: String,
        extraClaims: Map<String, String> = emptyMap(),
        ip: String = "",
        userAgent: String = "",
    ): TokenPair {
        val hash = hashToken(rawRefreshToken)
        val record = repository.findByHash(hash)
            ?: throw BizException(ErrorCodes.REFRESH_TOKEN_INVALID, "刷新凭证无效，请重新登录")
        val now = TimeUtils.now()
        if (record.revokedAt != null || record.expiresAt.isBefore(now) || record.subjectType != subjectType) {
            throw BizException(ErrorCodes.REFRESH_TOKEN_INVALID, "刷新凭证已失效，请重新登录")
        }
        repository.revoke(record.id, now)
        return issuePair(
            subjectType = record.subjectType,
            subjectId = record.subjectId,
            audience = audience,
            extraClaims = extraClaims,
            device = record.device,
            ip = ip.ifBlank { record.ip },
            userAgent = userAgent.ifBlank { record.userAgent },
        )
    }

    fun revoke(rawRefreshToken: String) {
        val record = repository.findByHash(hashToken(rawRefreshToken)) ?: return
        if (record.revokedAt == null) repository.revoke(record.id, TimeUtils.now())
    }

    fun revokeAll(subjectType: Int, subjectId: Long) {
        repository.revokeAll(subjectType, subjectId, TimeUtils.now())
    }

    fun hashToken(raw: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun newRawRefreshToken(): String {
        val bytes = ByteArray(48).also { random.nextBytes(it) }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }
}
