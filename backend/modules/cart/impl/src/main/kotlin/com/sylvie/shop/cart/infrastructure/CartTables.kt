package com.sylvie.shop.cart.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable

// 购物车条目表：oms_cart_item，字段与 SCHEMA_TABLES.md 保持一致。
object OmsCartItemTable : BaseTable("oms_cart_item") {
    val userId = long("user_id")
    val skuId = long("sku_id")
    val productId = long("product_id")
    val quantity = integer("quantity")
    val selected = short("selected")
}
