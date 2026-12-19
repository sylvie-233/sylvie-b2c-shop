package com.sylvie.shop.platform.logger

import kotlinx.coroutines.ThreadContextElement
import org.slf4j.MDC
import kotlin.coroutines.CoroutineContext

/**
 * 日志上下文：traceId / userId 通过 MDC 注入日志。
 * 协程切换线程时通过 [LogContextElement] 自动迁移 ThreadLocal，避免 MDC 丢失。
 */
object LogContext {
    const val TRACE_ID = "traceId"
    const val USER_ID = "userId"
    const val ADMIN_ID = "adminId"

    fun setTraceId(traceId: String) { MDC.put(TRACE_ID, traceId) }
    fun setUserId(userId: Long) { MDC.put(USER_ID, userId.toString()) }
    fun setAdminId(adminId: Long) { MDC.put(ADMIN_ID, adminId.toString()) }
    fun traceId(): String = MDC.get(TRACE_ID) ?: ""
    fun clear() { MDC.clear() }
}

/** 把 MDC 值带过协程挂起点（withContext(LogContextElement(...))）。 */
class LogContextElement(
    private val traceId: String? = null,
    private val userId: Long? = null,
    private val adminId: Long? = null,
) : ThreadContextElement<Map<String, String?>> {
    companion object Key : CoroutineContext.Key<LogContextElement>

    override val key: CoroutineContext.Key<LogContextElement> get() = Key

    override fun updateThreadContext(context: CoroutineContext): Map<String, String?> {
        val old = mapOf(
            LogContext.TRACE_ID to MDC.get(LogContext.TRACE_ID),
            LogContext.USER_ID to MDC.get(LogContext.USER_ID),
            LogContext.ADMIN_ID to MDC.get(LogContext.ADMIN_ID),
        )
        traceId?.let { LogContext.setTraceId(it) }
        userId?.let { LogContext.setUserId(it) }
        adminId?.let { LogContext.setAdminId(it) }
        return old
    }

    override fun restoreThreadContext(context: CoroutineContext, oldState: Map<String, String?>) {
        oldState.forEach { (k, v) -> if (v == null) MDC.remove(k) else MDC.put(k, v) }
    }
}
