package com.sylvie.shop.order.application

import com.sylvie.shop.order.api.OrderItemSnapshot
import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.order.api.OrderSnapshot
import com.sylvie.shop.order.infrastructure.OrderRecord
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.platform.persistence.dbTxBlocking
import java.time.LocalDateTime

/** 报表模块只读订单查询端口实现。 */
class OrderReportServiceImpl(private val orderRepository: OrderRepository) : OrderReportApi {

    override fun findOrders(start: LocalDateTime?, end: LocalDateTime?): List<OrderSnapshot> = dbTxBlocking {
        val rows = orderRepository.findOrdersByCreatedRange(start, end)
        loadSnapshots(rows)
    }

    override fun findPaidOrders(start: LocalDateTime?, end: LocalDateTime?): List<OrderSnapshot> = dbTxBlocking {
        val rows = orderRepository.findPaidOrdersByPaidRange(start, end)
        loadSnapshots(rows)
    }

    override fun findOrderItemsByOrderIds(orderIds: Collection<Long>): List<OrderItemSnapshot> = dbTxBlocking {
        if (orderIds.isEmpty()) return@dbTxBlocking emptyList()
        orderRepository.findItemsByOrderIds(orderIds).map { it.toOrderItemSnapshot() }
    }

    override fun findOrdersByUser(userId: Long, limit: Int): List<OrderSnapshot> = dbTxBlocking {
        val rows = orderRepository.findOrdersByUser(userId, limit)
        loadSnapshots(rows)
    }

    /** 调用方必须已处于事务中。 */
    private fun loadSnapshots(rows: List<OrderRecord>): List<OrderSnapshot> {
        if (rows.isEmpty()) return emptyList()
        val ids = rows.map { it.id }
        val extras = orderRepository.findExtrasByOrderIds(ids)
        val itemsByOrder = orderRepository.findItemsByOrderIds(ids).groupBy { it.orderId }
        return rows.map { row -> row.toOrderSnapshot(extras[row.id], itemsByOrder[row.id].orEmpty()) }
    }
}
