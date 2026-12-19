package com.sylvie.shop.inventory.api

data class ReserveItem(
    val skuId: Long,
    val quantity: Int,
)

data class ReserveResult(
    val success: Boolean,
    val failSkuId: Long? = null,
    val available: Int = 0,
    val message: String = "",
)

data class StockInfo(
    val skuId: Long,
    val productId: Long,
    val stock: Int,              // 实物在库总量
    val lockedStock: Int,        // 已预占（待支付）数量
    val lowStockThreshold: Int,
    val version: Int,
) {
    val available: Int get() = (stock - lockedStock).coerceAtLeast(0)
}

/** 库存只读查询端口（报表/看板等终端读模型依赖，不暴露任何写能力）。 */

/** 库存只读查询端口（报表/看板等终端读模型依赖，不暴露任何写能力）。 */
interface InventoryQuery {
    fun getStocks(skuIds: Collection<Long>): Map<Long, StockInfo>
    fun allStocks(): List<StockInfo>
}

/**
 * 库存对外命令端口：
 * 下单 reserve（Redis Lua 原子预占 + DB locked_stock）→ 支付确认 confirm（DB 扣减）→ 取消/超时 release。
 * 所有方法幂等；restore 用于退款/退货回补。
 */
interface InventoryCommand : InventoryQuery {
    fun reserve(orderNo: String, items: List<ReserveItem>, ttlSeconds: Long = 1200): ReserveResult
    fun confirm(orderNo: String): Boolean
    fun release(orderNo: String): Boolean
    fun restore(skuId: Long, quantity: Int, bizNo: String, reason: String, operatorId: Long = 0): Boolean
    fun adjust(skuId: Long, changeType: Int, quantity: Int, reason: String, operatorId: Long): StockInfo
}

