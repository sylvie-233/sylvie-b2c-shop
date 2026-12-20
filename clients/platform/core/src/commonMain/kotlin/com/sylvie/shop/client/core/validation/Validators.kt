package com.sylvie.shop.client.core.validation

/** 客户端表单校验规则（与服务端规则保持一致，仅用于即时反馈，最终以服务端为准）。 */
object Validators {
    private val MOBILE_REGEX = Regex("""^1[3-9]\d{9}$""")
    private val SMS_CODE_REGEX = Regex("""^\d{6}$""")
    private val POSTAL_CODE_REGEX = Regex("""^\d{6}$""")
    private val PRICE_REGEX = Regex("""^\d+(\.\d{1,2})?$""")

    fun isValidMobile(value: String): Boolean = MOBILE_REGEX.matches(value.trim())

    fun validateMobile(value: String): String? = when {
        value.isBlank() -> "请输入手机号"
        !isValidMobile(value) -> "请输入正确的 11 位手机号"
        else -> null
    }

    fun validateSmsCode(value: String): String? = when {
        value.isBlank() -> "请输入短信验证码"
        !SMS_CODE_REGEX.matches(value.trim()) -> "验证码为 6 位数字"
        else -> null
    }

    fun validatePassword(value: String): String? = when {
        value.isEmpty() -> "请输入登录密码"
        value.length !in 6..32 -> "密码长度需为 6-32 位"
        else -> null
    }

    fun validateNewPassword(value: String, confirm: String): String? = when {
        validatePassword(value) != null -> validatePassword(value)
        value != confirm -> "两次输入的新密码不一致"
        else -> null
    }

    fun validateNickname(value: String): String? {
        val trimmed = value.trim()
        return when {
            trimmed.length !in 2..20 -> "昵称长度需为 2-20 个字符"
            else -> null
        }
    }

    fun validateRealName(value: String): String? = when {
        value.isBlank() -> "请输入收货人姓名"
        value.trim().length > 32 -> "收货人姓名不能超过 32 个字符"
        else -> null
    }

    fun validateAddressDetail(value: String): String? = when {
        value.isBlank() -> "请输入详细地址"
        value.trim().length !in 5..100 -> "详细地址长度需为 5-100 个字符"
        else -> null
    }

    fun validatePostalCode(value: String): String? {
        val trimmed = value.trim()
        return when {
            trimmed.isEmpty() -> null
            !POSTAL_CODE_REGEX.matches(trimmed) -> "邮政编码需为 6 位数字"
            else -> null
        }
    }

    fun validateRemark(value: String, maxLength: Int = 200): String? =
        if (value.length > maxLength) "备注不能超过 $maxLength 字" else null

    fun isValidPriceFilter(value: String): Boolean = PRICE_REGEX.matches(value.trim())

    fun validatePriceRange(min: String, max: String): String? {
        val minText = min.trim()
        val maxText = max.trim()
        if (minText.isNotEmpty() && !isValidPriceFilter(minText)) return "最低价格式不正确"
        if (maxText.isNotEmpty() && !isValidPriceFilter(maxText)) return "最高价格式不正确"
        if (minText.isNotEmpty() && maxText.isNotEmpty()) {
            val minCents = com.sylvie.shop.client.core.money.Money.parseCentsOrNull(minText) ?: return "最低价格式不正确"
            val maxCents = com.sylvie.shop.client.core.money.Money.parseCentsOrNull(maxText) ?: return "最高价格式不正确"
            if (minCents > maxCents) return "最低价不能大于最高价"
        }
        return null
    }
}
