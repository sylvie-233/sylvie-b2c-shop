package com.sylvie.shop.product.web

import com.sylvie.shop.platform.web.ApiCall

internal fun ApiCall.queryBool(name: String): Boolean? {
    val raw = query(name)?.lowercase() ?: return null
    return when (raw) {
        "true", "1" -> true
        "false", "0" -> false
        else -> null
    }
}

internal fun ApiCall.queryBinaryInt(name: String): Int? {
    val raw = query(name)?.lowercase() ?: return null
    return when (raw) {
        "true" -> 1
        "false" -> 0
        else -> raw.toIntOrNull()
    }
}
