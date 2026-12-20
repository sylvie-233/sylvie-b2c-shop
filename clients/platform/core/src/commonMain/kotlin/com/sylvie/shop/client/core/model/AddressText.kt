package com.sylvie.shop.client.core.model

/** 地址展示格式化：直辖市（省 == 市）不重复输出城市，例如「上海市 + 上海市 + 浦东新区」→「上海市浦东新区」。 */
object AddressText {
    fun region(province: String, city: String, district: String): String {
        val p = province.trim()
        val c = city.trim()
        val d = district.trim()
        return buildString {
            if (p.isNotEmpty()) append(p)
            if (c.isNotEmpty() && c != p) append(c)
            if (d.isNotEmpty() && d != p) append(d)
        }
    }
}
