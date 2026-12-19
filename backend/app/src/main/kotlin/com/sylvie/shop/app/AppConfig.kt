package com.sylvie.shop.app

import com.sylvie.shop.platform.cache.CacheConfig
import com.sylvie.shop.platform.persistence.DbConfig
import com.sylvie.shop.platform.security.JwtConfig
import com.sylvie.shop.platform.storage.StorageConfig
import com.sylvie.shop.platform.support.SupportConfig
import com.sylvie.shop.platform.web.DEFAULT_CORS_ALLOWED_ORIGINS

data class AppConfig(
    val host: String = "0.0.0.0",
    val port: Int = 8081,
    val db: DbConfig,
    val redis: CacheConfig,
    val jwt: JwtConfig,
    val aesKey: String,
    val storage: StorageConfig,
    val support: SupportConfig,
    val jobsEnabled: Boolean = true,
    val devReturnSmsCode: Boolean = true,
    val accessTtlSeconds: Long = 30 * 60,
    val refreshTtlDays: Long = 7,
    /** 允许跨域访问 API 的浏览器来源（http://host:port 形式） */
    val corsAllowedOrigins: List<String> = DEFAULT_CORS_ALLOWED_ORIGINS,
)

private fun env(key: String, default: String = ""): String =
    System.getenv(key)?.takeIf { it.isNotBlank() } ?: System.getProperty(key)?.takeIf { it.isNotBlank() } ?: default

fun loadAppConfig(): AppConfig {
    val dbUrl = env(
        "DB_URL",
        "jdbc:mysql://127.0.0.1:3306/sylvie_shop_dev?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true&useSSL=false",
    )
    val redisPassword = env("REDIS_PASSWORD", "redis123456")
    val storageEndpoint = env("STORAGE_ENDPOINT", "http://127.0.0.1:9000")
    val storageBucket = env("STORAGE_BUCKET", "sylvie-shop-dev")
    val storagePublicEndpoint = env("STORAGE_PUBLIC_ENDPOINT", storageEndpoint).trimEnd('/')
    val storagePublicBaseUrl = env("STORAGE_PUBLIC_BASE_URL", "$storagePublicEndpoint/$storageBucket").trimEnd('/')
    val corsAllowedOrigins = env(
        "APP_CORS_ALLOWED_ORIGINS",
        DEFAULT_CORS_ALLOWED_ORIGINS.joinToString(","),
    ).split(",").map { it.trim() }.filter { it.isNotEmpty() }.ifEmpty { DEFAULT_CORS_ALLOWED_ORIGINS }
    return AppConfig(
        host = env("APP_HOST", "0.0.0.0"),
        port = env("APP_PORT", "8081").toIntOrNull() ?: 8081,
        db = DbConfig(
            url = dbUrl,
            user = env("DB_USER", "shop"),
            password = env("DB_PASSWORD", "shop123456"),
            maxPoolSize = env("DB_POOL_SIZE", "20").toIntOrNull() ?: 20,
        ),
        redis = CacheConfig(
            host = env("REDIS_HOST", "127.0.0.1"),
            port = env("REDIS_PORT", "6379").toIntOrNull() ?: 6379,
            password = redisPassword,
            database = env("REDIS_DATABASE", "0").toIntOrNull() ?: 0,
        ),
        jwt = JwtConfig(
            portalSecret = env("JWT_SECRET", "sylvie-b2c-shop-dev-jwt-secret-change-me-please-2026"),
            adminSecret = env("JWT_ADMIN_SECRET", "sylvie-b2c-shop-dev-admin-jwt-secret-change-me-2026"),
            accessTtlSeconds = 30 * 60,
            refreshTtlDays = 7,
        ),
        aesKey = env("AES_KEY", "0123456789abcdef0123456789abcdef"),
        storage = StorageConfig(
            endpoint = storageEndpoint,
            publicEndpoint = storagePublicEndpoint,
            accessKey = env("STORAGE_ACCESS_KEY", "sylvieadmin"),
            secretKey = env("STORAGE_SECRET_KEY", "sylvieadmin123"),
            bucket = storageBucket,
            publicBaseUrl = storagePublicBaseUrl,
            publicRead = env("STORAGE_PUBLIC_READ", "true").toBoolean(),
            corsAllowedOrigins = env("STORAGE_CORS_ALLOWED_ORIGINS", "*").split(",").map { it.trim() }.filter { it.isNotEmpty() },
        ),
        support = SupportConfig(
            smsProvider = env("SMS_PROVIDER", "mock"),
            logisticsProvider = env("LOGISTICS_PROVIDER", "mock"),
            payProvider = env("PAY_PROVIDER", "mock"),
        ),
        jobsEnabled = env("JOBS_ENABLED", "true").toBoolean(),
        devReturnSmsCode = env("DEV_RETURN_SMS_CODE", "true").toBoolean(),
        corsAllowedOrigins = corsAllowedOrigins,
    )
}
