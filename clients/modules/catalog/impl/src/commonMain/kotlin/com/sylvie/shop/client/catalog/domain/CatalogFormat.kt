package com.sylvie.shop.client.catalog.domain

/**
 * 好评率展示：后端返回纯数字字符串（如 `"96.50"` 表示 96.50%），统一补上百分号并去掉无意义的尾零。
 * 例："98.00" -> "98%"；"96.50" -> "96.5%"；"" -> "--"；"96.5%" -> "96.5%"。
 */
fun formatGoodRate(raw: String?): String {
    val text = raw?.trim().orEmpty()
    if (text.isEmpty()) return "--"
    val hasPercent = text.endsWith("%")
    val number = text.removeSuffix("%").trim()
    if (number.isEmpty()) return "--"
    val cleaned = if (number.contains('.')) {
        number.trimEnd('0').trimEnd('.')
    } else {
        number
    }
    return "$cleaned%"
}
