package com.sylvie.shop.product.api.spi

import com.sylvie.shop.product.api.SkuActivityOffer

/** 单品活动报价端口（consumer-side SPI）：由 marketing 模块实现，product 消费。 */
interface ActivityOfferPort {
    fun bestOffers(skuIds: Collection<Long>): Map<Long, SkuActivityOffer>
}
