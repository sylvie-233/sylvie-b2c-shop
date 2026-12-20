package com.sylvie.shop.client.core.logging

import co.touchlab.kermit.Logger

/**
 * 客户端统一日志门面（基于 Kermit），业务侧不直接依赖平台日志 API。
 * 注意：日志中禁止输出 Token、密码、完整手机号等敏感信息。
 */
object AppLog {
    fun d(tag: String, message: String) {
        Logger.withTag(tag).d { message }
    }

    fun i(tag: String, message: String) {
        Logger.withTag(tag).i { message }
    }

    fun w(tag: String, message: String, throwable: Throwable? = null) {
        Logger.withTag(tag).w(throwable) { message }
    }

    fun e(tag: String, message: String, throwable: Throwable? = null) {
        Logger.withTag(tag).e(throwable) { message }
    }
}
