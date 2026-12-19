package com.sylvie.shop.platform.web

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.pageQueryOf
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.security.AdminPrincipal
import com.sylvie.shop.platform.security.PortalPrincipal
import io.ktor.http.HttpHeaders
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.request.receiveNullable
import org.koin.core.Koin

/** 文件下载响应（CSV 导出、导入模板等），由路由层原样输出，不做统一包装。 */
class FileResult(
    val fileName: String,
    val contentType: String = "application/octet-stream",
    val bytes: ByteArray,
)

/**
 * 路由处理上下文：封装统一取参、鉴权主体、当前 traceId、操作日志摘要。
 * 处理函数返回任意可序列化对象将自动包装为 ApiResponse.ok(data)；
 * 返回 null/Unit 时输出 okEmpty；返回 FileResult 时输出文件流。
 */
class ApiCall(
    val call: ApplicationCall,
    val traceId: String,
    val principal: PortalPrincipal? = null,
    val admin: AdminPrincipal? = null,
) {
    /** 可选：后台操作日志摘要（如"修改商品价格 199 -> 189"）。 */
    var opSummary: String = ""

    /** 可选：后台操作对象编号（订单号、商品 ID 等）。 */
    var opObjectId: String = ""

    val koin: Koin get() = call.koin()

    fun query(name: String): String? =
        call.request.queryParameters[name]?.trim()?.takeIf { it.isNotEmpty() }

    fun queryInt(name: String, default: Int? = null): Int? =
        query(name)?.toIntOrNull() ?: default

    fun queryLong(name: String, default: Long? = null): Long? =
        query(name)?.toLongOrNull() ?: default

    fun queryPage(): PageQuery = pageQueryOf(query("page"), query("size"))

    fun param(name: String): String = call.parameters[name] ?: paramError("缺少路径参数 $name")

    fun longParam(name: String): Long =
        param(name).toLongOrNull() ?: paramError("路径参数 $name 不合法")

    fun intParam(name: String): Int =
        param(name).toIntOrNull() ?: paramError("路径参数 $name 不合法")

    fun header(name: String): String? = call.request.headers[name]?.trim()?.takeIf { it.isNotEmpty() }

    fun clientIp(): String {
        val forwarded = call.request.headers["X-Forwarded-For"]
        if (!forwarded.isNullOrBlank()) return forwarded.split(",").first().trim()
        return call.request.headers["X-Real-IP"]
            ?: call.request.local.remoteAddress
    }

    fun userAgent(): String = call.request.headers[HttpHeaders.UserAgent] ?: ""

    fun portalPrincipal(): PortalPrincipal =
        principal ?: bizError(ErrorCodes.UNAUTHORIZED, "请先登录")

    fun adminPrincipal(): AdminPrincipal =
        admin ?: bizError(ErrorCodes.UNAUTHORIZED, "请先登录")

    fun requireAdminPermission(permission: String) {
        val p = adminPrincipal()
        if (!p.has(permission)) {
            throw BizException(ErrorCodes.FORBIDDEN, "无权限执行该操作")
        }
    }
}

/** 反序列化请求体（JSON）。 */
suspend inline fun <reified T : Any> ApiCall.body(): T = call.receive<T>()

suspend inline fun <reified T : Any> ApiCall.bodyOrNull(): T? = call.receiveNullable<T>()
