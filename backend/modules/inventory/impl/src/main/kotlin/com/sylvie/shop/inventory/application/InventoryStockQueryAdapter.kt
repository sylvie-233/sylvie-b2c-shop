package com.sylvie.shop.inventory.application

import com.sylvie.shop.inventory.infrastructure.InvStockLogTable
import com.sylvie.shop.inventory.infrastructure.InvStockTable
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.AuditContext
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.product.api.spi.SkuStockPort
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

/**
 * SkuStockPort 的叶子适配器（consumer-side SPI 实现约束，见 ADR-009）：
 * 只依赖库存自身数据表与 CacheClient，不注入任何 product 模块 Bean，
 * 避免 product ↔ inventory 在 Koin 运行期形成构造环。
 */
class InventoryStockQueryAdapter(
    private val cache: CacheClient,
) : SkuStockPort {
    private val log = LoggerFactory.getLogger(InventoryStockQueryAdapter::class.java)

    override fun availableStock(skuIds: Collection<Long>): Map<Long, Int> {
        val ids = skuIds.filter { it > 0 }.distinct()
        if (ids.isEmpty()) return emptyMap()
        val stocks = dbTxBlocking {
            InvStockTable.selectAll()
                .where { (InvStockTable.skuId inList ids) and InvStockTable.notDeleted() }
                .map { row ->
                    row[InvStockTable.skuId] to
                        (row[InvStockTable.stock] - row[InvStockTable.lockedStock]).coerceAtLeast(0)
                }
                .toMap()
        }
        return ids.associateWith { stocks[it] ?: 0 }
    }

    override fun initStock(skuId: Long, productId: Long, stock: Int, lowStockThreshold: Int) {
        if (skuId <= 0) return
        val safeStock = stock.coerceAtLeast(0)
        val threshold = lowStockThreshold.coerceAtLeast(0)
        val operatorValue = AuditContext.currentOperatorId()
        val inserted = try {
            dbTxBlocking {
                val exists = InvStockTable.selectAll()
                    .where { InvStockTable.skuId eq skuId }
                    .count() > 0
                if (exists) return@dbTxBlocking false
                InvStockTable.insertAudited {
                    it[InvStockTable.skuId] = skuId
                    it[InvStockTable.productId] = productId
                    it[InvStockTable.stock] = safeStock
                    it[InvStockTable.lockedStock] = 0
                    it[InvStockTable.lowStockThreshold] = threshold
                }
                InvStockLogTable.insertAudited {
                    it[InvStockLogTable.skuId] = skuId
                    it[InvStockLogTable.productId] = productId
                    it[InvStockLogTable.changeType] = InventoryChangeTypes.INIT.toShort()
                    it[InvStockLogTable.changeQty] = safeStock
                    it[InvStockLogTable.beforeStock] = 0
                    it[InvStockLogTable.afterStock] = safeStock
                    it[InvStockLogTable.beforeLocked] = 0
                    it[InvStockLogTable.afterLocked] = 0
                    it[InvStockLogTable.bizNo] = ""
                    it[InvStockLogTable.remark] = "初始入库"
                    it[InvStockLogTable.operatorId] = operatorValue
                }
                true
            }
        } catch (e: Exception) {
            val existsNow = runCatching {
                dbTxBlocking { InvStockTable.selectAll().where { InvStockTable.skuId eq skuId }.count() > 0 }
            }.getOrDefault(false)
            if (existsNow) return
            throw e
        }
        if (!inserted) return
        try {
            cache.setIfAbsent(CacheKeys.stockKey(skuId), safeStock.toString(), 0)
        } catch (e: Exception) {
            log.warn("初始化库存 Redis key 失败 skuId={}: {}", skuId, e.message)
        }
    }
}
