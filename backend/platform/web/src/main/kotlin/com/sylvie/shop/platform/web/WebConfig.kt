package com.sylvie.shop.platform.web

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.fail
import com.sylvie.shop.platform.common.paramError
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.ContentTransformationException
import io.ktor.server.plugins.callid.CallId
import io.ktor.server.plugins.callid.callId
import io.ktor.server.plugins.calllogging.CallLogging
import io.ktor.server.plugins.compression.Compression
import io.ktor.server.plugins.compression.deflate
import io.ktor.server.plugins.compression.gzip
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.cors.routing.CORS
import io.ktor.server.plugins.defaultheaders.DefaultHeaders
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.util.AttributeKey
import kotlinx.serialization.SerializationException
import org.koin.core.Koin
import org.slf4j.LoggerFactory
import org.slf4j.event.Level
import java.net.URI
import java.util.UUID

/** Koin 容器与请求属性 Key。 */
val KoinKey = AttributeKey<Koin>("sylvie.koin")
val TraceIdKey = AttributeKey<String>("sylvie.traceId")
val PortalPrincipalKey = AttributeKey<com.sylvie.shop.platform.security.PortalPrincipal>("sylvie.portalPrincipal")
val AdminPrincipalKey = AttributeKey<com.sylvie.shop.platform.security.AdminPrincipal>("sylvie.adminPrincipal")

fun ApplicationCall.koin(): Koin =
    if (application.attributes.contains(KoinKey)) application.attributes[KoinKey] else error("Koin 容器未装配")

/** 默认允许的浏览器来源（本机开发端口）；可通过 APP_CORS_ALLOWED_ORIGINS 覆盖，`*` 表示放行任意来源。 */
val DEFAULT_CORS_ALLOWED_ORIGINS: List<String> = listOf(
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
)

/** 安装 Ktor 插件：序列化、CORS、压缩、TraceId、访问日志、统一错误映射。 */
fun Application.configureWeb(
    koin: Koin,
    corsAllowedOrigins: List<String> = DEFAULT_CORS_ALLOWED_ORIGINS,
) {
    attributes.put(KoinKey, koin)
    val log = LoggerFactory.getLogger("WebConfig")

    install(DefaultHeaders)
    install(Compression) {
        gzip()
        deflate()
    }
    install(CORS) {
        val origins = corsAllowedOrigins.ifEmpty { DEFAULT_CORS_ALLOWED_ORIGINS }
        origins.forEach { origin ->
            if (origin == "*") {
                anyHost()
            } else {
                val uri = runCatching { URI.create(origin) }.getOrNull()
                val host = uri?.host
                if (host != null) {
                    val hostWithPort = if (uri.port != -1) "$host:${uri.port}" else host
                    allowHost(hostWithPort, schemes = listOf(uri.scheme ?: "http"))
                }
            }
        }
        allowMethod(HttpMethod.Get)
        allowMethod(HttpMethod.Post)
        allowMethod(HttpMethod.Put)
        allowMethod(HttpMethod.Delete)
        allowMethod(HttpMethod.Patch)
        allowMethod(HttpMethod.Options)
        allowHeader(HttpHeaders.Authorization)
        allowHeader(HttpHeaders.ContentType)
        allowHeader("Idempotency-Key")
        allowHeader("X-Trace-Id")
        exposeHeader("X-Trace-Id")
        exposeHeader(HttpHeaders.ContentDisposition)
        allowNonSimpleContentTypes = true
    }
    install(CallId) {
        retrieveFromHeader("X-Trace-Id")
        generate { UUID.randomUUID().toString().replace("-", "") }
    }
    install(CallLogging) {
        level = Level.INFO
        filter { call -> !call.request.path().startsWith("/health") && !call.request.path().startsWith("/media") }
        format { call ->
            "${call.request.httpMethod.value} ${call.request.path()} -> ${call.response.status()?.value ?: "-"} trace=${call.callId}"
        }
    }
    install(ContentNegotiation) {
        json(ShopJson)
    }
    install(StatusPages) {
        exception<BizException> { call, cause ->
            // 业务异常不打印错误堆栈（除 5xxxx/10000 级外）
            if (cause.code == ErrorCodes.SYSTEM_ERROR) log.error("业务系统异常 trace=${call.callId}", cause)
            respondError(call, cause.code, cause.message, cause.details)
        }
        exception<BadRequestException> { call, cause ->
            respondError(call, ErrorCodes.PARAM_ERROR, "请求参数不正确: ${cause.message ?: ""}".take(200))
        }
        exception<ContentTransformationException> { call, cause ->
            respondError(call, ErrorCodes.PARAM_ERROR, "请求体格式不正确")
        }
        exception<SerializationException> { call, cause ->
            respondError(call, ErrorCodes.PARAM_ERROR, "请求体格式不正确")
        }
        exception<IllegalArgumentException> { call, cause ->
            respondError(call, ErrorCodes.PARAM_ERROR, cause.message ?: "请求参数不正确")
        }
        exception<Throwable> { call, cause ->
            log.error("未处理异常 trace=${call.callId} path=${call.request.path()}", cause)
            respondError(call, ErrorCodes.SYSTEM_ERROR, "系统繁忙，请稍后重试")
        }
        status(HttpStatusCode.NotFound) { call, status ->
            call.response.header("X-Trace-Id", traceIdOf(call))
            call.respond(status, fail(ErrorCodes.NOT_FOUND, "接口不存在", traceIdOf(call)))
        }
        status(HttpStatusCode.MethodNotAllowed) { call, status ->
            call.response.header("X-Trace-Id", traceIdOf(call))
            call.respond(status, fail(ErrorCodes.PARAM_ERROR, "请求方法不支持", traceIdOf(call)))
        }
    }
}

/** 健康检查：/health/live 与 /health/ready（ready 含 DB/Redis 探测）。 */
fun Route.healthRoutes(readyCheck: suspend () -> Boolean = { true }) {
    get("/health/live") {
        call.respond(mapOf("status" to "UP"))
    }
    get("/health/ready") {
        val ready = runCatching { readyCheck() }.getOrDefault(false)
        if (ready) {
            call.respond(HttpStatusCode.OK, mapOf("status" to "UP"))
        } else {
            call.respond(HttpStatusCode.ServiceUnavailable, mapOf("status" to "DOWN"))
        }
    }
}
