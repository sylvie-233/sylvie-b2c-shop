package com.sylvie.shop.product.api.spi

/** 库存可用量端口（consumer-side SPI）：由 inventory 模块实现，product 消费。 */
interface SkuStockPort {
    fun availableStock(skuIds: Collection<Long>): Map<Long, Int>

    /** 新建 SKU 时初始化库存（幂等：已存在则忽略）。由 inventory 模块实现。 */
    fun initStock(skuId: Long, productId: Long, stock: Int, lowStockThreshold: Int = 5) {}
}
