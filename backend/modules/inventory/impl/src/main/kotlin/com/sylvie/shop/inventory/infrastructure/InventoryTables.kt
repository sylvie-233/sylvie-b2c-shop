package com.sylvie.shop.inventory.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

/** SKU 库存：stock 为在库总量，locked_stock 为下单预占数量，可用 = stock - locked_stock。 */
object InvStockTable : BaseTable("inv_stock") {
    val skuId = long("sku_id")
    val productId = long("product_id")
    val stock = integer("stock")
    val lockedStock = integer("locked_stock")
    val lowStockThreshold = integer("low_stock_threshold")
}

/** 库存流水（只追加）。 */
object InvStockLogTable : BaseTable("inv_stock_log") {
    val skuId = long("sku_id")
    val productId = long("product_id")
    val changeType = short("change_type")
    val changeQty = integer("change_qty")
    val beforeStock = integer("before_stock")
    val afterStock = integer("after_stock")
    val beforeLocked = integer("before_locked")
    val afterLocked = integer("after_locked")
    val bizNo = varchar("biz_no", 64)
    val remark = varchar("remark", 255)
    val operatorId = long("operator_id")
}

/** 库存预占记录：status 0锁定 1已确认 2已释放 3已过期。 */
object InvReservationTable : BaseTable("inv_reservation") {
    val orderNo = varchar("order_no", 32)
    val userId = long("user_id")
    val itemsJson = varchar("items_json", 1024)
    val status = short("status")
    val expireAt = datetime("expire_at")
    val confirmedAt = datetime("confirmed_at").nullable()
    val releasedAt = datetime("released_at").nullable()
}

/** 盘点单：status 0盘点中 1已完成 2已取消。 */
object InvStocktakeTable : BaseTable("inv_stocktake") {
    val stocktakeNo = varchar("stocktake_no", 32)
    val status = short("status")
    val remark = varchar("remark", 255)
    val operatorId = long("operator_id")
    val finishedAt = datetime("finished_at").nullable()
}

/** 盘点明细。 */
object InvStocktakeItemTable : BaseTable("inv_stocktake_item") {
    val stocktakeId = long("stocktake_id")
    val skuId = long("sku_id")
    val productId = long("product_id")
    val skuCode = varchar("sku_code", 64)
    val productName = varchar("product_name", 128)
    val skuName = varchar("sku_name", 128)
    val systemStock = integer("system_stock")
    val actualStock = integer("actual_stock")
    val diffQty = integer("diff_qty")
}

object InvStockOrderTable : BaseTable("inv_stock_order") {
    val orderNo = varchar("order_no", 32)
    val type = short("type")
    val status = short("status")
    val remark = varchar("remark", 255)
    val operatorId = long("operator_id")
    val confirmedAt = datetime("confirmed_at").nullable()
}

object InvStockOrderItemTable : BaseTable("inv_stock_order_item") {
    val orderId = long("order_id")
    val skuId = long("sku_id")
    val productId = long("product_id")
    val skuCode = varchar("sku_code", 64)
    val productName = varchar("product_name", 128)
    val skuName = varchar("sku_name", 128)
    val quantity = integer("quantity")
}
