package com.sylvie.shop.platform.web

import com.sylvie.shop.platform.common.ApiResponse
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.fail
import com.sylvie.shop.platform.common.ok
import com.sylvie.shop.platform.common.okEmpty
import com.sylvie.shop.platform.logger.LogContext
import com.sylvie.shop.platform.logger.LogContextElement
import com.sylvie.shop.platform.common.operatorContext
import com.sylvie.shop.platform.security.AdminAuthorizer
import com.sylvie.shop.platform.security.AdminPrincipal
import com.sylvie.shop.platform.security.Audience
import com.sylvie.shop.platform.security.DenyAllAdminAuthorizer
import com.sylvie.shop.platform.security.JwtService
import com.sylvie.shop.platform.security.PortalPrincipal
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.plugins.callid.callId
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.serializerOrNull
import java.math.BigDecimal
import org.koin.core.Koin
import org.slf4j.LoggerFactory
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.UUID

internal enum class AuthKind { PUBLIC, OPTIONAL_PORTAL, PORTAL, ADMIN }

private val log = LoggerFactory.getLogger("Routing")

// ===== 公共入口 =====

fun Route.publicGet(path: String, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Get, path, AuthKind.PUBLIC, null, "", "", false, handler)

fun Route.publicPost(path: String, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Post, path, AuthKind.PUBLIC, null, "", "", false, handler)

fun Route.publicPut(path: String, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Put, path, AuthKind.PUBLIC, null, "", "", false, handler)

fun Route.publicDelete(path: String, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Delete, path, AuthKind.PUBLIC, null, "", "", false, handler)

// ===== 前台 Portal 入口 =====

fun Route.portalGet(path: String, auth: Boolean = false, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Get, path, if (auth) AuthKind.PORTAL else AuthKind.OPTIONAL_PORTAL, null, "portal", path, false, handler)

fun Route.portalPost(path: String, auth: Boolean = true, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Post, path, if (auth) AuthKind.PORTAL else AuthKind.PUBLIC, null, "portal", path, false, handler)

fun Route.portalPut(path: String, auth: Boolean = true, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Put, path, if (auth) AuthKind.PORTAL else AuthKind.PUBLIC, null, "portal", path, false, handler)

fun Route.portalDelete(path: String, auth: Boolean = true, handler: suspend ApiCall.() -> Any?) =
    registerRoute(HttpMethod.Delete, path, if (auth) AuthKind.PORTAL else AuthKind.PUBLIC, null, "portal", path, false, handler)

// ===== 后台 Admin 入口（自动鉴权 + 权限 + 写操作日志） =====

fun Route.adminGet(
    path: String,
    permission: String,
    module: String = "",
    handler: suspend ApiCall.() -> Any?,
) = registerRoute(HttpMethod.Get, path, AuthKind.ADMIN, permission, module.ifBlank { "admin" }, "查询", false, handler)

fun Route.adminPost(
    path: String,
    permission: String,
    module: String = "",
    action: String = "新增",
    handler: suspend ApiCall.() -> Any?,
) = registerRoute(HttpMethod.Post, path, AuthKind.ADMIN, permission, module.ifBlank { "admin" }, action, true, handler)

fun Route.adminPut(
    path: String,
    permission: String,
    module: String = "",
    action: String = "修改",
    handler: suspend ApiCall.() -> Any?,
) = registerRoute(HttpMethod.Put, path, AuthKind.ADMIN, permission, module.ifBlank { "admin" }, action, true, handler)

fun Route.adminDelete(
    path: String,
    permission: String,
    module: String = "",
    action: String = "删除",
    handler: suspend ApiCall.() -> Any?,
) = registerRoute(HttpMethod.Delete, path, AuthKind.ADMIN, permission, module.ifBlank { "admin" }, action, true, handler)

// ===== 核心注册逻辑 =====

private fun Route.registerRoute(
    method: HttpMethod,
    path: String,
    authKind: AuthKind,
    permission: String?,
    module: String,
    action: String,
    logOperation: Boolean,
    handler: suspend ApiCall.() -> Any?,
) {
    val block: suspend io.ktor.server.routing.RoutingContext.() -> Unit = {
        val call: ApplicationCall = call
        val traceId = call.callId?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString().replace("-", "")
        val startedAt = System.currentTimeMillis()
        call.response.header("X-Trace-Id", traceId)
        LogContext.setTraceId(traceId)

        var apiCall: ApiCall? = null
        try {
            val (portal, admin) = resolvePrincipals(call, authKind, permission, module, action, traceId)
            val operatorId = admin?.adminId ?: portal?.userId ?: 0L
            val ctx = ApiCall(call, traceId, portal, admin)
            apiCall = ctx
            // 协程上下文传播 traceId 与操作人，供日志 MDC 与审计字段自动填充使用
            val result = withContext(
                LogContextElement(traceId = traceId, userId = portal?.userId, adminId = admin?.adminId) +
                    operatorContext(operatorId)
            ) {
                ctx.handler()
            }
            respondResult(call, result, traceId)
            if (logOperation && admin != null) {
                recordOperation(ctx, admin, module, action, 0, "", startedAt)
            }
        } catch (e: BizException) {
            if (logOperation && apiCall?.admin != null) {
                recordOperation(apiCall!!, apiCall.admin!!, module, action, 1, e.message, startedAt)
            }
            throw e
        } catch (e: Throwable) {
            if (logOperation && apiCall?.admin != null) {
                recordOperation(apiCall!!, apiCall.admin!!, module, action, 1, e.message ?: "系统异常", startedAt)
            }
            throw e
        } finally {
            LogContext.clear()
        }
    }
    when (method) {
        HttpMethod.Get -> get(path) { block() }
        HttpMethod.Post -> post(path) { block() }
        HttpMethod.Put -> put(path) { block() }
        HttpMethod.Delete -> delete(path) { block() }
        else -> error("unsupported method $method")
    }
}

private suspend fun resolvePrincipals(
    call: ApplicationCall,
    authKind: AuthKind,
    permission: String?,
    module: String,
    action: String,
    traceId: String,
): Pair<PortalPrincipal?, AdminPrincipal?> {
    if (authKind == AuthKind.PUBLIC) return null to null
    val header = call.request.headers[HttpHeaders.Authorization]
    val token = header?.takeIf { it.startsWith("Bearer ", ignoreCase = true) }
        ?.substring(7)?.trim()?.takeIf { it.isNotEmpty() }

    if (authKind == AuthKind.ADMIN) {
        if (token == null) throw BizException(ErrorCodes.UNAUTHORIZED, "请先登录管理后台")
        val jwt = call.koin().get<JwtService>()
        val claims = jwt.verifyAccess(token, Audience.ADMIN)
        val authorizer: AdminAuthorizer = call.koin().let { k ->
            runCatching { k.get<AdminAuthorizer>() }.getOrElse { DenyAllAdminAuthorizer }
        }
        val authority = authorizer.authorityOf(claims.subjectId)
            ?: throw BizException(ErrorCodes.UNAUTHORIZED, "管理员不存在或登录已失效")
        if (!authority.enabled) {
            throw BizException(ErrorCodes.ADMIN_DISABLED, "账号已被禁用")
        }
        val principal = AdminPrincipal(
            adminId = authority.adminId,
            username = authority.username,
            nickname = authority.nickname,
            isSuper = authority.isSuper,
            permissions = authority.permissions,
            tokenId = claims.tokenId,
        )
        if (!permission.isNullOrBlank() && !principal.has(permission)) {
            // 越权访问必须留痕（验收用例 5）
            recordDenied(call, principal, module, action, permission, traceId)
            throw BizException(ErrorCodes.FORBIDDEN, "无权限执行该操作")
        }
        return null to principal
    }

    // Portal: OPTIONAL 模式解析失败时视为游客
    if (token == null) {
        if (authKind == AuthKind.PORTAL) throw BizException(ErrorCodes.UNAUTHORIZED, "请先登录")
        return null to null
    }
    val jwt = call.koin().get<JwtService>()
    return try {
        val claims = jwt.verifyAccess(token, Audience.PORTAL)
        PortalPrincipal(claims.subjectId, claims.tokenId) to null
    } catch (e: BizException) {
        if (authKind == AuthKind.PORTAL) throw e
        null to null
    }
}

private suspend fun respondResult(call: ApplicationCall, result: Any?, traceId: String) {
    when (result) {
        is FileResult -> {
            val encoded = URLEncoder.encode(result.fileName, StandardCharsets.UTF_8).replace("+", "%20")
            call.response.header(HttpHeaders.ContentDisposition, "attachment; filename*=UTF-8''$encoded")
            call.respondBytes(result.bytes, ContentType.parse(result.contentType), HttpStatusCode.OK)
        }
        is ApiResponse<*> -> {
            val envelope = buildJsonObject {
                put("code", result.code)
                put("message", result.message)
                result.data?.let { put("data", encodeJsonElement(it)) }
                put("traceId", result.traceId.ifBlank { traceId })
                result.details?.let { put("details", encodeJsonElement(it)) }
            }
            respondJson(call, HttpStatusCode.OK, envelope)
        }
        null, Unit -> {
            val envelope = buildJsonObject {
                put("code", ErrorCodes.SUCCESS)
                put("message", "ok")
                put("traceId", traceId)
            }
            respondJson(call, HttpStatusCode.OK, envelope)
        }
        else -> {
            val envelope = buildJsonObject {
                put("code", ErrorCodes.SUCCESS)
                put("message", "ok")
                put("data", encodeJsonElement(result))
                put("traceId", traceId)
            }
            respondJson(call, HttpStatusCode.OK, envelope)
        }
    }
}

/**
 * 响应体动态序列化：路由处理函数的静态返回类型是 Any，若直接交给 ContentNegotiation 会按
 * ApiResponse<Any> 查找序列化器而失败。这里对 @Serializable 运行时对象逐个解析生成序列化器，
 * 对 List/Map/基本类型递归编码为 JsonElement，再输出统一信封。
 */
@OptIn(kotlinx.serialization.ExperimentalSerializationApi::class, kotlinx.serialization.InternalSerializationApi::class)
fun encodeJsonElement(value: Any?): JsonElement = when (value) {
    null -> JsonNull
    is JsonElement -> value
    is String -> JsonPrimitive(value)
    is Boolean -> JsonPrimitive(value)
    is BigDecimal -> JsonPrimitive(com.sylvie.shop.platform.common.Money.format(value))
    is Number -> JsonPrimitive(value)
    is Enum<*> -> JsonPrimitive(value.name)
    is Collection<*> -> JsonArray(value.map { encodeJsonElement(it) })
    is Array<*> -> JsonArray(value.map { encodeJsonElement(it) })
    is Map<*, *> -> JsonObject(value.entries.associate { (k, v) -> k.toString() to encodeJsonElement(v) })
    is com.sylvie.shop.platform.common.PageResult<*> -> buildJsonObject {
        put("list", encodeJsonElement(value.list))
        put("total", JsonPrimitive(value.total))
        put("page", JsonPrimitive(value.page))
        put("size", JsonPrimitive(value.size))
    }
    else -> {
        @Suppress("UNCHECKED_CAST")
        val runtimeClass = value::class as kotlin.reflect.KClass<Any>
        val serializer = runtimeClass.serializerOrNull()
        if (serializer != null) {
            ShopJson.encodeToJsonElement(serializer as KSerializer<Any>, value)
        } else {
            log.warn("响应对象缺少 @Serializable 序列化器，降级为字符串输出: {}", value::class.qualifiedName)
            JsonPrimitive(value.toString())
        }
    }
}

private suspend fun respondJson(call: ApplicationCall, status: HttpStatusCode, body: JsonElement) {
    call.respondText(ShopJson.encodeToString(JsonElement.serializer(), body), ContentType.Application.Json, status)
}

private suspend fun recordOperation(
    ctx: ApiCall,
    admin: AdminPrincipal,
    module: String,
    action: String,
    result: Int,
    errorMsg: String,
    startedAt: Long,
) {
    val recorder = runCatching { ctx.koin.get<OperationLogRecorder>() }.getOrNull() ?: return
    val call = ctx.call
    runCatching {
        recorder.record(
            OperationLogEntry(
                adminId = admin.adminId,
                adminName = admin.username,
                module = module,
                action = action,
                method = call.request.httpMethod.value,
                path = call.request.path(),
                objectId = ctx.opObjectId,
                summary = ctx.opSummary,
                requestJson = "",
                ip = ctx.clientIp(),
                userAgent = ctx.userAgent(),
                result = result,
                errorMsg = errorMsg.take(255),
                traceId = ctx.traceId,
                durationMs = System.currentTimeMillis() - startedAt,
            )
        )
    }.onFailure { log.warn("写操作日志失败: ${it.message}") }
}

private suspend fun recordDenied(
    call: ApplicationCall,
    admin: AdminPrincipal,
    module: String,
    action: String,
    permission: String,
    traceId: String,
) {
    val recorder = runCatching { call.koin().get<OperationLogRecorder>() }.getOrNull() ?: return
    runCatching {
        recorder.record(
            OperationLogEntry(
                adminId = admin.adminId,
                adminName = admin.username,
                module = module,
                action = action,
                method = call.request.httpMethod.value,
                path = call.request.path(),
                result = 1,
                errorMsg = "无权限：缺少 $permission",
                ip = call.request.headers["X-Forwarded-For"]?.split(",")?.firstOrNull()?.trim() ?: call.request.local.remoteAddress,
                userAgent = call.request.headers[HttpHeaders.UserAgent] ?: "",
                traceId = traceId,
            )
        )
    }
}

/** 统一错误响应（StatusPages 与路由共用）。 */
suspend fun respondError(
    call: ApplicationCall,
    code: Int,
    message: String,
    details: List<com.sylvie.shop.platform.common.FieldError> = emptyList(),
) {
    val traceId = traceIdOf(call)
    call.response.header("X-Trace-Id", traceId)
    val status = runCatching { HttpStatusCode.fromValue(ErrorCodes.httpStatusOf(code)) }
        .getOrDefault(HttpStatusCode.BadRequest)
    val envelope = buildJsonObject {
        put("code", code)
        put("message", message)
        put("traceId", traceId)
        if (details.isNotEmpty()) put("details", encodeJsonElement(details))
    }
    respondJson(call, status, envelope)
}

fun traceIdOf(call: ApplicationCall): String =
    call.attributes.getOrNull(TraceIdKey) ?: runCatching { call.callId }.getOrNull()?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString().replace("-", "")
