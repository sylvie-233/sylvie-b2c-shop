package com.sylvie.shop.platform.common

import kotlinx.coroutines.ThreadContextElement
import kotlin.coroutines.CoroutineContext

/**
 * 当前操作人上下文（用于持久层自动填充 created_by / updated_by）。
 * 由 platform/web 在请求入口通过 [operatorContext] 写入协程上下文；未登录/系统任务为 0。
 */
object AuditContext {
    private val operator = ThreadLocal.withInitial { 0L }

    fun currentOperatorId(): Long = operator.get()
    fun set(id: Long) = operator.set(id)
    fun clear() = operator.remove()
}

class OperatorContextElement(private val operatorId: Long) : ThreadContextElement<Long> {
    companion object Key : CoroutineContext.Key<OperatorContextElement>

    override val key: CoroutineContext.Key<OperatorContextElement> get() = Key

    override fun updateThreadContext(context: CoroutineContext): Long {
        val old = AuditContext.currentOperatorId()
        AuditContext.set(operatorId)
        return old
    }

    override fun restoreThreadContext(context: CoroutineContext, oldState: Long) {
        if (oldState == 0L) AuditContext.clear() else AuditContext.set(oldState)
    }
}

fun operatorContext(operatorId: Long): OperatorContextElement = OperatorContextElement(operatorId)
