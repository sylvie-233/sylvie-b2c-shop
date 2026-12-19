package com.sylvie.shop.product.api.spi

/** 商品是否已被订单引用端口（consumer-side SPI）：由 order 模块实现，product 消费。 */
interface ProductOrderUsagePort {
    fun hasOrders(productId: Long): Boolean
    fun hasOrdersForSku(skuId: Long): Boolean
}
