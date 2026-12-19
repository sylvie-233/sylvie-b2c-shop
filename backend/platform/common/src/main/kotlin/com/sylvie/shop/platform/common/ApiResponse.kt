package com.sylvie.shop.platform.common

import kotlinx.serialization.Serializable

/**
 * 统一响应结构：{ code, message, data, traceId }。
 * 错误时 data 缺省，details 承载字段级错误。
 * 业务成功码固定为 0，HTTP 状态码仅表达协议层（见 ErrorCodes.httpStatusOf）。
 */
@Serializable
data class ApiResponse<T>(
    val code: Int = 0,
    val message: String = "ok",
    val data: T? = null,
    val traceId: String = "",
    val details: List<FieldError>? = null,
)

@Serializable
data class FieldError(
    val field: String = "",
    val message: String = "",
)

fun <T> ok(data: T, traceId: String = ""): ApiResponse<T> = ApiResponse(
    code = ErrorCodes.SUCCESS,
    message = "ok",
    data = data,
    traceId = traceId,
)

fun <T> okEmpty(traceId: String = ""): ApiResponse<T?> = ApiResponse(
    code = ErrorCodes.SUCCESS,
    message = "ok",
    data = null,
    traceId = traceId,
)

fun fail(
    code: Int,
    message: String,
    traceId: String = "",
    details: List<FieldError>? = null,
): ApiResponse<Nothing> = ApiResponse(
    code = code,
    message = message,
    data = null,
    traceId = traceId,
    details = details?.takeIf { it.isNotEmpty() },
)

/** 跨模块传递的业务异常；由 platform/web 的 StatusPages 统一映射为响应。 */
open class BizException(
    val code: Int,
    override val message: String,
    val details: List<FieldError> = emptyList(),
    val httpStatus: Int = ErrorCodes.httpStatusOf(code),
) : RuntimeException(message)

fun bizError(code: Int, message: String, details: List<FieldError> = emptyList()): Nothing =
    throw BizException(code, message, details)

fun paramError(message: String, field: String = ""): Nothing =
    throw BizException(ErrorCodes.PARAM_ERROR, message, if (field.isEmpty()) emptyList() else listOf(FieldError(field, message)))

fun notFound(code: Int = ErrorCodes.NOT_FOUND, message: String = "资源不存在"): Nothing =
    throw BizException(code, message)
