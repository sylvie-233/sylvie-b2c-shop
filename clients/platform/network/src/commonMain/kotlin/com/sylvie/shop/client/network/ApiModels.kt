package com.sylvie.shop.client.network

import com.sylvie.shop.client.core.result.ApiFieldError
import com.sylvie.shop.client.core.result.AppError
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@OptIn(ExperimentalSerializationApi::class)
val AppJson: Json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    encodeDefaults = false
    isLenient = true
    coerceInputValues = true
}

/** 统一响应信封 `{ code, message, data, traceId }`；错误响应可能额外携带 `details`。 */
@Serializable
data class ApiEnvelope<T>(
    val code: Int = 0,
    val message: String = "",
    val data: T? = null,
    val traceId: String? = null,
    val details: List<ApiErrorDetail>? = null,
)

@Serializable
data class ApiErrorBody(
    val code: Int = 0,
    val message: String = "",
    val traceId: String? = null,
    val details: List<ApiErrorDetail>? = null,
)

@Serializable
data class ApiErrorDetail(
    val field: String = "",
    val message: String = "",
)

/** 仅用于检查信封头部的轻量模型（忽略 data，避免重复反序列化大对象）。 */
@Serializable
data class EnvelopeMeta(
    val code: Int = 0,
    val message: String = "",
    val traceId: String? = null,
    val details: List<ApiErrorDetail>? = null,
)

/**
 * 鉴权模式：
 * - [NONE]：公开接口，不带 Token；
 * - [OPTIONAL]：公开但支持个性化的接口（领券中心、评价列表、埋点等），有 Token 则带，401 时降级为游客重试一次；
 * - [REQUIRED]：必须登录，401 时单飞刷新 Token 并重试一次，刷新失败清理会话。
 */
enum class ApiAuthMode { NONE, OPTIONAL, REQUIRED }

@PublishedApi
internal fun mapApiError(
    code: Int,
    message: String,
    traceId: String?,
    details: List<ApiErrorDetail>?,
    httpStatus: Int?,
): AppError {
    val fieldErrors = details.orEmpty().map { ApiFieldError(it.field, it.message) }
    val normalized = message.trim()
    if (httpStatus == 401 || code == 20001 || code == 20002) {
        return AppError.Unauthorized(
            message = normalized.ifBlank { "登录已失效，请重新登录" },
        )
    }
    val fallback = when (httpStatus) {
        400 -> "请求参数有误"
        403 -> "没有权限执行该操作"
        404 -> "请求的内容不存在"
        409 -> "操作冲突，请刷新后重试"
        429 -> "操作过于频繁，请稍后再试"
        in 500..599 -> "服务器开小差了，请稍后重试"
        else -> "操作失败，请稍后重试"
    }
    return AppError.Api(
        code = code,
        message = normalized.ifBlank { fieldErrors.firstOrNull()?.message ?: fallback },
        httpStatus = httpStatus,
        traceId = traceId,
        details = fieldErrors,
    )
}

internal val AppError.dropEmptyDetails: AppError
    get() = this
