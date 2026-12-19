package com.sylvie.shop.platform.logger

/** 日志与接口脱敏工具。 */
object MaskUtils {
    fun maskMobile(mobile: String?): String {
        val s = mobile?.trim().orEmpty()
        if (s.length < 7) return if (s.isEmpty()) "" else "*".repeat(s.length)
        return s.substring(0, 3) + "****" + s.substring(s.length - 4)
    }

    fun maskEmail(email: String?): String {
        val s = email?.trim().orEmpty()
        val at = s.indexOf('@')
        if (at <= 0) return s
        val name = s.substring(0, at)
        val domain = s.substring(at)
        val masked = if (name.length <= 1) "*" else name.first() + "***" + name.last()
        return masked + domain
    }

    fun maskName(name: String?): String {
        val s = name?.trim().orEmpty()
        if (s.isEmpty()) return ""
        if (s.length == 1) return s
        return s.first() + "*".repeat(s.length - 1)
    }

    fun maskSecret(secret: String?): String {
        val s = secret.orEmpty()
        if (s.length <= 8) return "****"
        return s.take(4) + "****" + s.takeLast(4)
    }

    /** 对任意文本中的 11 位手机号做脱敏，用于日志摘要。 */
    private val mobileRegex = Regex("(?<!\\d)(1[3-9]\\d{9})(?!\\d)")
    fun maskMobilesInText(text: String?): String =
        text?.replace(mobileRegex) { m -> maskMobile(m.value) } ?: ""
}
