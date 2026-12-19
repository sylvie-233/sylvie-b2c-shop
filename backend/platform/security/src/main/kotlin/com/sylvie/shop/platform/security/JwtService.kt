package com.sylvie.shop.platform.security

import com.auth0.jwt.JWT
import com.auth0.jwt.JWTVerifier
import com.auth0.jwt.algorithms.Algorithm
import com.auth0.jwt.exceptions.TokenExpiredException
import com.auth0.jwt.exceptions.JWTVerificationException
import com.auth0.jwt.interfaces.DecodedJWT
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

object Audience {
    const val PORTAL = "portal"
    const val ADMIN = "admin"
}

object SubjectType {
    const val MEMBER = 0
    const val ADMIN = 1
}

data class JwtConfig(
    val portalSecret: String,
    val adminSecret: String,
    val issuer: String = "sylvie-b2c-shop",
    val accessTtlSeconds: Long = 30 * 60,       // access 30 分钟
    val refreshTtlDays: Long = 7,               // refresh 7 天，轮换
)

data class TokenClaims(
    val subjectId: Long,
    val subjectType: Int,
    val audience: String,
    val type: String,
    val tokenId: String,
    val username: String?,
    val expiresAt: Instant,
)

/**
 * JWT 签发与校验：双 Token 体系中的 access token（HS256，前台/后台分 audience 与密钥）。
 * refresh token 为不透明随机串，落库哈希并由 TokenService 轮换。
 */
class JwtService(private val config: JwtConfig) {
    private val portalVerifier: JWTVerifier by lazy {
        JWT.require(Algorithm.HMAC256(config.portalSecret))
            .withIssuer(config.issuer)
            .withAudience(Audience.PORTAL)
            .build()
    }
    private val adminVerifier: JWTVerifier by lazy {
        JWT.require(Algorithm.HMAC256(config.adminSecret))
            .withIssuer(config.issuer)
            .withAudience(Audience.ADMIN)
            .build()
    }

    fun issueAccess(
        subjectType: Int,
        subjectId: Long,
        audience: String,
        extraClaims: Map<String, String> = emptyMap(),
        ttlSeconds: Long = config.accessTtlSeconds,
    ): String {
        val secret = secretOf(audience)
        val now = Instant.now()
        val exp = now.plus(ttlSeconds, ChronoUnit.SECONDS)
        val builder = JWT.create()
            .withIssuer(config.issuer)
            .withSubject(subjectId.toString())
            .withAudience(audience)
            .withJWTId(UUID.randomUUID().toString())
            .withClaim("typ", "access")
            .withClaim("st", subjectType)
            .withIssuedAt(now)
            .withExpiresAt(exp)
        extraClaims.forEach { (k, v) -> builder.withClaim(k, v) }
        return builder.sign(Algorithm.HMAC256(secret))
    }

    /** 校验 access token；失败抛出 20001/20002 业务异常。 */
    fun verifyAccess(token: String, expectedAudience: String): TokenClaims {
        val verifier = when (expectedAudience) {
            Audience.PORTAL -> portalVerifier
            Audience.ADMIN -> adminVerifier
            else -> throw BizException(ErrorCodes.UNAUTHORIZED, "不支持的 token 受众")
        }
        val decoded: DecodedJWT = try {
            verifier.verify(token)
        } catch (e: TokenExpiredException) {
            throw BizException(ErrorCodes.TOKEN_EXPIRED, "登录已过期，请重新登录")
        } catch (e: JWTVerificationException) {
            throw BizException(ErrorCodes.UNAUTHORIZED, "登录凭证无效")
        } catch (e: Exception) {
            throw BizException(ErrorCodes.UNAUTHORIZED, "登录凭证无效")
        }
        val type = decoded.getClaim("typ").asString()
        if (type != "access") throw BizException(ErrorCodes.UNAUTHORIZED, "登录凭证类型不正确")
        val subjectId = decoded.subject?.toLongOrNull()
            ?: throw BizException(ErrorCodes.UNAUTHORIZED, "登录凭证缺少用户标识")
        val subjectType = decoded.getClaim("st").asInt() ?: -1
        val expectedType = if (expectedAudience == Audience.ADMIN) SubjectType.ADMIN else SubjectType.MEMBER
        if (subjectType != expectedType) {
            throw BizException(ErrorCodes.UNAUTHORIZED, "登录凭证与访问端不匹配")
        }
        return TokenClaims(
            subjectId = subjectId,
            subjectType = subjectType,
            audience = expectedAudience,
            type = type,
            tokenId = decoded.id ?: "",
            username = decoded.getClaim("username").asString(),
            expiresAt = decoded.expiresAtAsInstant ?: Instant.now(),
        )
    }

    private fun secretOf(audience: String): String = when (audience) {
        Audience.ADMIN -> config.adminSecret
        Audience.PORTAL -> config.portalSecret
        else -> throw IllegalArgumentException("unknown audience: $audience")
    }
}
