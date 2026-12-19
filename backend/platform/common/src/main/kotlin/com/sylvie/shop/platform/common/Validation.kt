package com.sylvie.shop.platform.common

/**
 * 轻量参数校验工具：失败统一抛出 10001 参数错误并带字段名。
 */
object Validators {
    private val MOBILE_REGEX = Regex("^1[3-9]\\d{9}$")
    private val EMAIL_REGEX = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")

    fun require(condition: Boolean, message: String, field: String = "") {
        if (!condition) paramError(message, field)
    }

    fun requireNotBlank(value: String?, field: String, message: String? = null) {
        if (value.isNullOrBlank()) paramError(message ?: "$field 不能为空", field)
    }

    fun requireMobile(value: String?, field: String = "mobile") {
        if (value == null || !MOBILE_REGEX.matches(value)) {
            bizError(ErrorCodes.MOBILE_FORMAT_INVALID, "手机号格式不正确", listOf(FieldError(field, "手机号格式不正确")))
        }
    }

    fun requireEmail(value: String?, field: String = "email", required: Boolean = false) {
        if (value.isNullOrBlank()) {
            if (required) paramError("邮箱不能为空", field)
            return
        }
        if (!EMAIL_REGEX.matches(value)) paramError("邮箱格式不正确", field)
    }

    fun requireLength(value: String?, min: Int, max: Int, field: String) {
        val len = value?.length ?: 0
        if (value == null || len < min || len > max) {
            paramError("$field 长度需在 $min-$max 之间", field)
        }
    }

    fun requireRange(value: Int, min: Int, max: Int, field: String) {
        if (value < min || value > max) paramError("$field 需在 $min-$max 之间", field)
    }

    fun requirePositive(value: Int, field: String) {
        if (value <= 0) paramError("$field 必须大于 0", field)
    }

    fun requireNonNegative(value: Int, field: String) {
        if (value < 0) paramError("$field 不能小于 0", field)
    }

    fun requireIn(value: Int, allowed: Collection<Int>, field: String) {
        if (value !in allowed) paramError("$field 取值不合法", field)
    }

    fun <T> requireNotNull(value: T?, code: Int, message: String): T =
        value ?: bizError(code, message)
}

/** 解析查询字符串中的整数列表，如 "1,2,3"；忽略非法片段。 */
fun parseLongList(raw: String?): List<Long> =
    raw?.split(",")?.mapNotNull { it.trim().toLongOrNull() }?.distinct() ?: emptyList()

fun parseStringList(raw: String?): List<String> =
    raw?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }?.distinct() ?: emptyList()
