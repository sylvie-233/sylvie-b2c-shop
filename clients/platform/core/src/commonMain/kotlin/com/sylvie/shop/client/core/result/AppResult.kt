package com.sylvie.shop.client.core.result

import kotlinx.coroutines.CancellationException

/** 字段级校验错误（来自后端 `details` 或本地校验）。 */
data class ApiFieldError(
    val field: String,
    val message: String,
)

/**
 * 统一业务错误。网络/协议层把 HTTP、{code,message,traceId} 与本地异常归一化为该模型，
 * 上层只需要处理 AppResult.Failure 并展示 [userMessage]。
 */
sealed class AppError(
    open val message: String,
    open val cause: Throwable? = null,
) {
    data class Network(
        override val message: String = "网络连接异常，请检查网络后重试",
        override val cause: Throwable? = null,
    ) : AppError(message, cause)

    data class Unauthorized(
        override val message: String = "登录已失效，请重新登录",
        override val cause: Throwable? = null,
    ) : AppError(message, cause)

    data class Api(
        val code: Int,
        override val message: String,
        val httpStatus: Int? = null,
        val traceId: String? = null,
        val details: List<ApiFieldError> = emptyList(),
        override val cause: Throwable? = null,
    ) : AppError(message, cause)

    data class Validation(
        override val message: String,
        val field: String? = null,
    ) : AppError(message)

    data class NotFound(
        override val message: String = "内容不存在或已下架",
    ) : AppError(message)

    data class Unknown(
        override val message: String = "操作失败，请稍后重试",
        override val cause: Throwable? = null,
    ) : AppError(message, cause)

    /** 面向用户的统一文案：后端已给出可读 business message 时优先使用。 */
    fun userMessage(): String = when (this) {
        is Network -> message
        is Unauthorized -> message
        is Api -> message.ifBlank { "操作失败（错误码 $code），请稍后重试" }
        is Validation -> message
        is NotFound -> message
        is Unknown -> message
    }

    /** 业务码分区（1xxxx 通用、2xxxx 用户、3xxxx 商品、4xxxx 订单/购物车、5xxxx 支付、6xxxx 售后、7xxxx 营销、8xxxx 系统）。 */
    fun isAuthError(): Boolean = this is Unauthorized || (this is Api && (code == 20001 || code == 20002 || httpStatus == 401))
}

/** 携带 [AppError] 的异常，供 platform:network / storage 等底层向上抛出并由 [appCatching] 统一回收。 */
class AppException(val error: AppError) : Exception(error.message, error.cause)

fun AppError.toException(): AppException = AppException(this)

sealed interface AppResult<out T> {
    data class Success<T>(val data: T) : AppResult<T>
    data class Failure(val error: AppError) : AppResult<Nothing>

    val isSuccess: Boolean get() = this is Success
    val isFailure: Boolean get() = this is Failure

    fun getOrNull(): T? = (this as? Success)?.data
    fun errorOrNull(): AppError? = (this as? Failure)?.error
}

inline fun <T> AppResult<T>.onSuccess(block: (T) -> Unit): AppResult<T> {
    if (this is AppResult.Success) block(data)
    return this
}

inline fun <T> AppResult<T>.onFailure(block: (AppError) -> Unit): AppResult<T> {
    if (this is AppResult.Failure) block(error)
    return this
}

inline fun <T, R> AppResult<T>.map(transform: (T) -> R): AppResult<R> = when (this) {
    is AppResult.Success -> AppResult.Success(transform(data))
    is AppResult.Failure -> this
}

inline fun <T, R> AppResult<T>.flatMap(transform: (T) -> AppResult<R>): AppResult<R> = when (this) {
    is AppResult.Success -> transform(data)
    is AppResult.Failure -> this
}

fun <T> AppResult<T>.getOrThrow(): T = when (this) {
    is AppResult.Success -> data
    is AppResult.Failure -> throw AppException(error)
}

fun <T> AppResult<T>.getOrElse(fallback: (AppError) -> T): T = when (this) {
    is AppResult.Success -> data
    is AppResult.Failure -> fallback(error)
}

/** 执行 suspend 调用并把 [AppException] / 其他异常归一化为 [AppResult.Failure]；协程取消必须透传。 */
suspend inline fun <T> appCatching(crossinline block: suspend () -> T): AppResult<T> = try {
    AppResult.Success(block())
} catch (e: CancellationException) {
    throw e
} catch (e: AppException) {
    AppResult.Failure(e.error)
} catch (e: Throwable) {
    AppResult.Failure(AppError.Unknown(cause = e))
}

/** 面向同步代码（如存储读取）的版本。 */
inline fun <T> appCatchingSync(block: () -> T): AppResult<T> = try {
    AppResult.Success(block())
} catch (e: AppException) {
    AppResult.Failure(e.error)
} catch (e: Throwable) {
    AppResult.Failure(AppError.Unknown(cause = e))
}
