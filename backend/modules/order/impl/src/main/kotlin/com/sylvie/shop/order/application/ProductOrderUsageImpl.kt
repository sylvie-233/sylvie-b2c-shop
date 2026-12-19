package com.sylvie.shop.order.application

import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.product.api.spi.ProductOrderUsagePort

/** 商品删除前校验：是否已有订单项引用该商品/SKU（含所有历史订单）。 */
class ProductOrderUsageImpl(private val orderRepository: OrderRepository) : ProductOrderUsagePort {
    override fun hasOrders(productId: Long): Boolean = dbTxBlocking {
        orderRepository.countItemsByProductId(productId) > 0
    }

    override fun hasOrdersForSku(skuId: Long): Boolean = dbTxBlocking {
        orderRepository.countItemsBySkuId(skuId) > 0
    }
}
