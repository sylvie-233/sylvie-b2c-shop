package com.sylvie.shop.platform.common

import kotlinx.serialization.json.Json

/**
 * 全局 JSON 配置：接口序列化与反序列化统一使用。
 * - encodeDefaults=true：保证 code/message 等默认字段始终输出；
 * - explicitNulls=false：null 字段不输出（错误响应无需输出 data=null）；
 * - ignoreUnknownKeys=true：前后端灰度期间容忍多余字段。
 */
val ShopJson: Json = Json {
    encodeDefaults = true
    explicitNulls = false
    ignoreUnknownKeys = true
    isLenient = true
    coerceInputValues = true
}
