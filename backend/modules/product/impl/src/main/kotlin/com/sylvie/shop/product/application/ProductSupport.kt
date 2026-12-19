package com.sylvie.shop.product.application

import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.paramError
import java.math.BigDecimal
import java.math.RoundingMode

internal object ProductJson {
    inline fun <reified T> decodeOr(raw: String?, fallback: T): T {
        if (raw.isNullOrBlank()) return fallback
        return runCatching { ShopJson.decodeFromString<T>(raw) }.getOrDefault(fallback)
    }

    inline fun <reified T> encode(value: T): String = ShopJson.encodeToString(value)
}

internal fun decodeStringList(raw: String?): List<String> =
    ProductJson.decodeOr(raw, emptyList<String>()).filter { it.isNotBlank() }

internal fun decodeSpecValues(raw: String?): Map<String, String> =
    ProductJson.decodeOr(raw, emptyMap<String, String>())

internal fun decodeSpecs(raw: String?): List<SpecDimensionDto> =
    ProductJson.decodeOr(raw, emptyList<SpecDimensionDto>())

internal fun decodeStringMap(raw: String?): Map<String, Int> =
    ProductJson.decodeOr(raw, emptyMap<String, Int>())

internal fun formatWeight(value: BigDecimal): String =
    value.setScale(3, RoundingMode.HALF_UP).toPlainString()

internal fun parseWeight(raw: String?, field: String = "weight"): BigDecimal {
    val text = raw?.trim().orEmpty()
    if (text.isEmpty()) return BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP)
    val value = try {
        BigDecimal(text)
    } catch (e: NumberFormatException) {
        paramError("$field 格式不正确", field)
    }
    if (value.signum() < 0) paramError("$field 不能小于 0", field)
    if (value > BigDecimal("9999999.999")) paramError("$field 超出允许范围", field)
    return value.setScale(3, RoundingMode.HALF_UP)
}

internal fun parseAmount(
    raw: String?,
    field: String,
    allowZero: Boolean = true,
    required: Boolean = false,
): BigDecimal {
    val text = raw?.trim().orEmpty()
    if (text.isEmpty()) {
        if (required) paramError("$field 不能为空", field)
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
    }
    val value = try {
        BigDecimal(text)
    } catch (e: NumberFormatException) {
        paramError("$field 格式不正确", field)
    }
    if (value.signum() < 0) paramError("$field 不能小于 0", field)
    if (!allowZero && value.signum() <= 0) paramError("$field 必须大于 0", field)
    if (value > BigDecimal("9999999999.99")) paramError("$field 超出允许范围", field)
    return value.setScale(2, RoundingMode.HALF_UP)
}

internal fun formatAmount(value: BigDecimal): String =
    value.setScale(2, RoundingMode.HALF_UP).toPlainString()

internal fun stockStatusOf(available: Int): Int = when {
    available <= 0 -> 2
    available <= 10 -> 1
    else -> 0
}

internal fun buildProductTags(
    isNew: Boolean,
    isHot: Boolean,
    hasOffer: Boolean,
    offerType: Int?,
    serviceTags: List<String>,
): List<String> {
    val tags = LinkedHashSet<String>()
    if (isNew) tags.add("新品")
    if (isHot) tags.add("热销")
    if (hasOffer) tags.add(if (offerType == 3) "秒杀" else "限时")
    if (serviceTags.any { it.contains("包邮") }) tags.add("包邮")
    return tags.take(3)
}

internal fun displayNickname(nickname: String, anonymous: Boolean): String =
    if (anonymous) "匿名用户" else nickname

internal fun containsSensitiveWord(content: String, words: List<String>): Boolean =
    words.any { it.isNotBlank() && content.contains(it, ignoreCase = true) }

internal fun csvBytes(header: List<String>, rows: List<List<String>>): ByteArray {
    fun esc(value: String): String {
        val s = value.replace("\"", "\"\"")
        return if (s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r')) "\"$s\"" else s
    }
    val sb = StringBuilder("\uFEFF")
    sb.append(header.joinToString(",") { esc(it) }).append("\r\n")
    rows.forEach { row -> sb.append(row.joinToString(",") { esc(it) }).append("\r\n") }
    return sb.toString().toByteArray(Charsets.UTF_8)
}

internal fun parseCsv(text: String): List<List<String>> {
    val source = text.removePrefix("\uFEFF")
    val rows = mutableListOf<List<String>>()
    var row = mutableListOf<String>()
    val field = StringBuilder()
    var inQuotes = false
    var i = 0
    while (i < source.length) {
        val c = source[i]
        if (inQuotes) {
            if (c == '"') {
                if (i + 1 < source.length && source[i + 1] == '"') {
                    field.append('"')
                    i++
                } else {
                    inQuotes = false
                }
            } else {
                field.append(c)
            }
        } else {
            when (c) {
                '"' -> inQuotes = true
                ',' -> {
                    row.add(field.toString())
                    field.setLength(0)
                }
                '\r' -> {
                    if (i + 1 < source.length && source[i + 1] == '\n') i++
                    row.add(field.toString())
                    field.setLength(0)
                    rows.add(row)
                    row = mutableListOf()
                }
                '\n' -> {
                    row.add(field.toString())
                    field.setLength(0)
                    rows.add(row)
                    row = mutableListOf()
                }
                else -> field.append(c)
            }
        }
        i++
    }
    if (field.isNotEmpty() || row.isNotEmpty()) {
        row.add(field.toString())
        rows.add(row)
    }
    return rows.filter { r -> r.any { it.isNotBlank() } }
}

internal fun normalizeSpecDimensions(dimensions: List<SpecDimensionDto>): List<SpecDimensionDto> {
    val result = mutableListOf<SpecDimensionDto>()
    val seenNames = LinkedHashSet<String>()
    dimensions.forEach { dim ->
        val dimName = dim.name.trim()
        if (dimName.isEmpty()) paramError("规格维度名称不能为空", "specs")
        if (!seenNames.add(dimName)) paramError("规格维度名称重复: $dimName", "specs")
        val values = dim.values.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (values.isEmpty()) paramError("规格维度 $dimName 至少需要一个值", "specs")
        if (values.any { it.length > 64 }) paramError("规格值长度不能超过 64", "specs")
        result.add(SpecDimensionDto(dimName, values))
    }
    if (result.size > 3) paramError("规格维度最多 3 个", "specs")
    result.forEach { dim ->
        if (dim.values.size > 10) paramError("每个规格维度最多 10 个值", "specs")
    }
    return result
}

internal fun deriveSpecsFromSkus(skus: List<SkuSaveInput>): List<SpecDimensionDto> {
    val order = LinkedHashMap<String, LinkedHashSet<String>>()
    skus.forEach { sku ->
        sku.specValues.forEach { (k, v) ->
            val key = k.trim()
            val value = v.trim()
            if (key.isNotEmpty() && value.isNotEmpty()) {
                order.getOrPut(key) { LinkedHashSet() }.add(value)
            }
        }
    }
    return order.map { (k, v) -> SpecDimensionDto(k, v.toList()) }
}

internal fun slugSkuCode(base: String, suffix: String, maxLen: Int = 64): String {
    val room = (maxLen - suffix.length).coerceAtLeast(1)
    return base.take(room) + suffix
}
