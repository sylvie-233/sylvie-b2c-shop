package com.sylvie.shop.client.core.model

/**
 * 客户端平台标识，与契约 `CreateOrderRequest.source` 的取值对齐：
 * 0 PC；1 H5；2 小程序；3 Android；4 Windows。
 */
enum class ClientPlatform(val orderSource: Int, val displayName: String) {
    ANDROID(3, "Android"),
    DESKTOP(4, "Windows"),
}

object AppInfo {
    const val APP_NAME = "Sylvie 商城"
    const val APP_VERSION = "1.0.0"
    const val DEFAULT_FREE_SHIPPING_THRESHOLD = "99.00"
}
