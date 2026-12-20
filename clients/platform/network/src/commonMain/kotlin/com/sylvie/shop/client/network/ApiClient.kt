package com.sylvie.shop.client.network

import com.sylvie.shop.client.contract.model.RefreshTokenRequest
import com.sylvie.shop.client.contract.model.TokenRefreshResponse
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.core.model.AppInfo
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.AppException
import com.sylvie.shop.client.runtime.currentPlatform
import com.sylvie.shop.client.runtime.isDebugBuild
import com.sylvie.shop.client.session.SessionManager
import io.ktor.client.HttpClient
import io.ktor.client.HttpClientConfig
import io.ktor.client.engine.HttpClientEngineConfig
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.logging.LogLevel
import io.ktor.client.plugins.logging.Logger as KtorLogger
import io.ktor.client.plugins.logging.Logging
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.content.ByteArrayContent
import io.ktor.http.content.TextContent
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.encodeToString

/**
 * 客户端统一 HTTP 客户端：
 * - 自动解包 `{code,message,data,traceId}` 信封并映射为 [AppError]；
 * - REQUIRED 接口自动附带 Bearer Token，401 时 single-flight 刷新 refreshToken 并重试一次；
 * - OPTIONAL 接口在 Token 失效时静默降级游客重试；
 * - 网络异常统一归一化为 [AppError.Network]。
 *
 * 业务模块只通过本类发起请求，禁止直接依赖 Ktor。
 */
class ApiClient internal constructor(
    private val sessionManager: SessionManager,
    private val baseUrlProvider: ApiBaseUrlProvider,
    private val httpClient: HttpClient,
) {
    constructor(sessionManager: SessionManager, baseUrlProvider: ApiBaseUrlProvider) : this(
        sessionManager,
        baseUrlProvider,
        createPlatformHttpClient(),
    )

    @PublishedApi
    internal val json = AppJson

    private val refreshMutex = Mutex()

    // ---------- 对外类型化 API（inline，返回反序列化后的 data） ----------

    suspend inline fun <reified T> get(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ): T = decodeEnvelope(executeGet(path, query, headers, auth))

    suspend inline fun <reified T> postAction(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ): T = decodeEnvelope(executePost(path, null, query, headers, auth))

    suspend inline fun <reified T, reified B> post(
        path: String,
        body: B,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ): T = decodeEnvelope(executePost(path, json.encodeToString(body), query, headers, auth))

    suspend inline fun <reified T, reified B> put(
        path: String,
        body: B,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ): T = decodeEnvelope(executePut(path, json.encodeToString(body), query, headers, auth))

    suspend inline fun <reified T> putAction(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ): T = decodeEnvelope(executePut(path, null, query, headers, auth))

    suspend inline fun <reified T> delete(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ): T = decodeEnvelope(executeDelete(path, query, headers, auth))

    suspend fun postActionUnit(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ) {
        execute(HttpMethod.Post, path, query, null, headers, auth)
    }

    suspend inline fun <reified B> putUnit(
        path: String,
        body: B,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ) {
        executePut(path, json.encodeToString(body), query, headers, auth)
    }

    suspend inline fun <reified B> postUnit(
        path: String,
        body: B,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ) {
        executePost(path, json.encodeToString(body), query, headers, auth)
    }

    suspend fun putActionUnit(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ) {
        executePut(path, null, query, headers, auth)
    }

    suspend fun deleteUnit(
        path: String,
        query: Map<String, Any?> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
        auth: ApiAuthMode = ApiAuthMode.REQUIRED,
    ) {
        execute(HttpMethod.Delete, path, query, null, headers, auth)
    }

    // ---------- PublishedApi 辅助（inline 函数只引用这些非 inline 入口，避免向业务模块泄漏 Ktor 类型） ----------

    @PublishedApi
    internal suspend fun executeGet(
        path: String,
        query: Map<String, Any?>,
        headers: Map<String, String>,
        auth: ApiAuthMode,
    ): String? = execute(HttpMethod.Get, path, query, null, headers, auth)

    @PublishedApi
    internal suspend fun executePost(
        path: String,
        bodyText: String?,
        query: Map<String, Any?>,
        headers: Map<String, String>,
        auth: ApiAuthMode,
    ): String? = execute(HttpMethod.Post, path, query, bodyText, headers, auth)

    @PublishedApi
    internal suspend fun executePut(
        path: String,
        bodyText: String?,
        query: Map<String, Any?>,
        headers: Map<String, String>,
        auth: ApiAuthMode,
    ): String? = execute(HttpMethod.Put, path, query, bodyText, headers, auth)

    @PublishedApi
    internal suspend fun executeDelete(
        path: String,
        query: Map<String, Any?>,
        headers: Map<String, String>,
        auth: ApiAuthMode,
    ): String? = execute(HttpMethod.Delete, path, query, null, headers, auth)

    @PublishedApi
    internal inline fun <reified T> decodeEnvelope(raw: String?): T {
        if (raw.isNullOrBlank()) throw AppException(AppError.Unknown("服务端返回了空响应"))
        val envelope = try {
            json.decodeFromString<ApiEnvelope<T>>(raw)
        } catch (e: Throwable) {
            throw AppException(AppError.Unknown("响应数据解析失败", cause = e))
        }
        if (envelope.code != 0) {
            throw AppException(mapApiError(envelope.code, envelope.message, envelope.traceId, envelope.details, 200))
        }
        return envelope.data ?: throw AppException(AppError.Unknown("服务端未返回数据"))
    }

    // ---------- 核心执行 ----------

    private suspend fun execute(
        method: HttpMethod,
        path: String,
        query: Map<String, Any?>,
        bodyText: String?,
        headers: Map<String, String>,
        auth: ApiAuthMode,
    ): String? {
        var attachToken = auth != ApiAuthMode.NONE
        var refreshedOnce = false
        var optionalFallbackTried = false
        val initialGeneration = sessionManager.currentGeneration()

        while (true) {
            val token = if (attachToken) sessionManager.currentAccessToken() else null
            val response = try {
                httpClient.request(buildUrl(path)) {
                    this.method = method
                    query.forEach { (key, value) -> appendQuery(key, value) }
                    header(HttpHeaders.Accept, ContentType.Application.Json)
                    header(HttpHeaders.UserAgent, "SylvieClient/${AppInfo.APP_VERSION} (${currentPlatform().displayName})")
                    headers.forEach { (key, value) -> header(key, value) }
                    if (token != null && headers.keys.none { it.equals(HttpHeaders.Authorization, ignoreCase = true) }) {
                        header(HttpHeaders.Authorization, "Bearer $token")
                    }
                    if (bodyText != null) {
                        setBody(TextContent(bodyText, ContentType.Application.Json))
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                AppLog.w(TAG, "网络请求失败: $method $path", e)
                throw AppException(AppError.Network(cause = e))
            }

            val status = response.status.value
            val raw = try {
                response.bodyAsText()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                throw AppException(AppError.Network(cause = e))
            }

            if (status in 200..299) {
                val meta = try {
                    json.decodeFromString<EnvelopeMeta>(raw)
                } catch (e: Throwable) {
                    throw AppException(AppError.Unknown("响应格式异常", cause = e))
                }
                if (meta.code != 0) {
                    throw AppException(mapApiError(meta.code, meta.message, meta.traceId, meta.details, status))
                }
                return raw
            }

            if (status == 401) {
                when (auth) {
                    ApiAuthMode.NONE -> throw AppException(parseHttpError(raw, status))
                    ApiAuthMode.OPTIONAL -> {
                        if (token != null && !optionalFallbackTried) {
                            optionalFallbackTried = true
                            attachToken = false
                            continue
                        }
                        throw AppException(parseHttpError(raw, status))
                    }
                    ApiAuthMode.REQUIRED -> {
                        if (!refreshedOnce && token != null && sessionManager.currentRefreshToken() != null) {
                            refreshedOnce = true
                            when (val outcome = tryRefresh(failedAccessToken = token)) {
                                is RefreshOutcome.Success -> {
                                    attachToken = true
                                    continue
                                }
                                is RefreshOutcome.Invalid -> {
                                    sessionManager.expireSession(expectedGeneration = outcome.generation)
                                    throw AppException(AppError.Unauthorized())
                                }
                                is RefreshOutcome.NetworkFailure -> {
                                    // 刷新时网络不可用不等于登录失效：保留会话，提示重试
                                    throw AppException(AppError.Network(message = "网络异常，请检查网络后重试"))
                                }
                                is RefreshOutcome.SessionChanged -> {
                                    if (sessionManager.currentAccessToken() == null) {
                                        throw AppException(AppError.Unauthorized("请先登录"))
                                    }
                                    attachToken = true
                                    continue
                                }
                            }
                        }
                        if (token == null) {
                            throw AppException(AppError.Unauthorized("请先登录"))
                        }
                        val currentToken = sessionManager.currentAccessToken()
                        if (currentToken != null && currentToken != token) {
                            // 会话已被新的登录替换，用新 Token 重试一次
                            attachToken = true
                            continue
                        }
                        sessionManager.expireSession(expectedGeneration = initialGeneration)
                        throw AppException(parseHttpError(raw, status))
                    }
                }
            }

            throw AppException(parseHttpError(raw, status))
        }
    }

    private suspend fun tryRefresh(failedAccessToken: String): RefreshOutcome = refreshMutex.withLock {
        // 单飞：若其它协程已完成刷新，直接复用新 Token
        val latestToken = sessionManager.currentAccessToken()
        if (latestToken != null && latestToken != failedAccessToken) return@withLock RefreshOutcome.Success
        val refreshToken = sessionManager.currentRefreshToken()
            ?: return@withLock RefreshOutcome.Invalid(sessionManager.currentGeneration())
        val generation = sessionManager.currentGeneration()

        return@withLock try {
            val body = AppJson.encodeToString(RefreshTokenRequest(refreshToken = refreshToken))
            val response = httpClient.request(buildUrl(REFRESH_PATH)) {
                method = HttpMethod.Post
                header(HttpHeaders.Accept, ContentType.Application.Json)
                header(HttpHeaders.UserAgent, "SylvieClient/${AppInfo.APP_VERSION} (${currentPlatform().displayName})")
                setBody(TextContent(body, ContentType.Application.Json))
            }
            val status = response.status.value
            val raw = response.bodyAsText()
            if (status !in 200..299) {
                AppLog.w(TAG, "刷新令牌失败：HTTP $status")
                // 4xx 视为登录态失效；5xx / 其他属于服务端临时异常，不应强制退出登录
                if (status in 400..499) RefreshOutcome.Invalid(generation) else RefreshOutcome.NetworkFailure
            } else {
                val envelope = runCatching {
                    AppJson.decodeFromString<ApiEnvelope<TokenRefreshResponse>>(raw)
                }.getOrNull()
                val data = envelope?.data
                if (envelope?.code == 0 && data != null) {
                    if (sessionManager.updateTokens(data, expectedGeneration = generation, expectedRefreshToken = refreshToken)) {
                        RefreshOutcome.Success
                    } else {
                        // 刷新期间会话已退出或切换账号，丢弃本次结果
                        AppLog.i(TAG, "刷新期间会话已变化，丢弃令牌结果")
                        RefreshOutcome.SessionChanged
                    }
                } else {
                    AppLog.w(TAG, "刷新令牌业务失败：code=${envelope?.code}")
                    val code = envelope?.code ?: -1
                    if (code in AUTH_INVALID_CODES) RefreshOutcome.Invalid(generation) else RefreshOutcome.NetworkFailure
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            AppLog.w(TAG, "刷新令牌网络异常", e)
            RefreshOutcome.NetworkFailure
        }
    }

    private sealed interface RefreshOutcome {
        data object Success : RefreshOutcome
        data class Invalid(val generation: Long) : RefreshOutcome
        data object NetworkFailure : RefreshOutcome
        data object SessionChanged : RefreshOutcome
    }

    private fun parseHttpError(raw: String, status: Int): AppError {
        val body = runCatching { json.decodeFromString<ApiErrorBody>(raw) }.getOrNull()
        return if (body != null) {
            val code = if (body.code != 0) body.code else status
            mapApiError(code, body.message, body.traceId, body.details, status)
        } else {
            mapApiError(status, "", null, null, status)
        }
    }

    private fun buildUrl(path: String): String {
        if (path.startsWith("http://", ignoreCase = true) || path.startsWith("https://", ignoreCase = true)) return path
        val base = baseUrlProvider.baseUrl()
        return if (path.startsWith("/")) "$base$path" else "$base/$path"
    }

    private fun io.ktor.client.request.HttpRequestBuilder.appendQuery(key: String, value: Any?) {
        val text = when (value) {
            null -> return
            is Iterable<*> -> value.filterNotNull().joinToString(",")
            is Array<*> -> value.filterNotNull().joinToString(",")
            else -> value.toString()
        }
        if (text.isBlank()) return
        parameter(key, text)
    }

    /** 预签名直传：PUT 二进制到对象存储，不带门户 Authorization，Content-Type 与预签名一致。 */
    suspend fun putBinary(uploadUrl: String, bytes: ByteArray, contentType: String) {
        val target = buildUrl(uploadUrl)
        try {
            val response = httpClient.request(target) {
                method = HttpMethod.Put
                header(HttpHeaders.ContentType, contentType)
                setBody(ByteArrayContent(bytes, ContentType.parse(contentType)))
            }
            val status = response.status.value
            response.bodyAsText()
            if (status !in 200..299) {
                AppLog.w(TAG, "文件直传失败：HTTP $status")
                throw AppException(AppError.Api(code = status, message = "图片上传失败，请稍后重试", httpStatus = status))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: AppException) {
            throw e
        } catch (e: Throwable) {
            AppLog.w(TAG, "文件直传网络异常", e)
            throw AppException(AppError.Network(message = "图片上传失败，请检查网络后重试", cause = e))
        }
    }

    companion object {
        private const val TAG = "ApiClient"
        private const val REFRESH_PATH = "/api/portal/auth/refresh"
        private val AUTH_INVALID_CODES = setOf(20001, 20002)
    }
}

/** 平台 actual 提供引擎（Android: OkHttp；Desktop: CIO），公共插件在 [installSylviePlugins] 中统一安装。 */
internal expect fun createPlatformHttpClient(): HttpClient

internal fun <T : HttpClientEngineConfig> HttpClientConfig<T>.installSylviePlugins() {
    install(ContentNegotiation) { json(AppJson) }
    install(HttpTimeout) {
        requestTimeoutMillis = 15_000
        connectTimeoutMillis = 10_000
        socketTimeoutMillis = 15_000
    }
    install(Logging) {
        logger = object : KtorLogger {
            override fun log(message: String) {
                AppLog.d("Ktor", message)
            }
        }
        level = if (isDebugBuild()) LogLevel.INFO else LogLevel.NONE
    }
}
