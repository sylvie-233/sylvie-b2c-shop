package com.sylvie.shop.inventory.application

import kotlinx.serialization.Serializable

/** 库存流水类型文案：0入库 1出库 2下单锁定 3释放锁定 4支付扣减 5退款回补 6盘点调整 7初始入库。 */
object InventoryChangeTypes {
    const val INBOUND = 0
    const val OUTBOUND = 1
    const val RESERVE = 2
    const val RELEASE = 3
    const val CONFIRM = 4
    const val RESTORE = 5
    const val STOCKTAKE = 6
    const val INIT = 7

    val ADJUSTABLE: Set<Int> = setOf(INBOUND, OUTBOUND, STOCKTAKE)

    fun text(type: Int): String = when (type) {
        INBOUND -> "入库"
        OUTBOUND -> "出库"
        RESERVE -> "下单锁定"
        RELEASE -> "释放锁定"
        CONFIRM -> "支付扣减"
        RESTORE -> "退款回补"
        STOCKTAKE -> "盘点调整"
        INIT -> "初始入库"
        else -> "未知"
    }
}

@Serializable
data class StockItemDto(
    val skuId: Long = 0,
    val productId: Long = 0,
    val skuCode: String = "",
    val productName: String = "",
    val skuName: String = "",
    val categoryId: Long = 0,
    val imageUrl: String = "",
    val stock: Int = 0,
    val lockedStock: Int = 0,
    val available: Int = 0,
    val lowStockThreshold: Int = 5,
    val lowStock: Boolean = false,
    val salesCount: Int = 0,
)

@Serializable
data class StockAdjustRequest(
    val skuId: Long = 0,
    val changeType: Int = 0,
    val quantity: Int = 0,
    val reason: String = "",
)

@Serializable
data class StockLogDto(
    val id: Long = 0,
    val skuId: Long = 0,
    val productId: Long = 0,
    val productName: String = "",
    val skuName: String = "",
    val skuCode: String = "",
    val changeType: Int = 0,
    val changeTypeText: String = "",
    val changeQty: Int = 0,
    val beforeStock: Int = 0,
    val afterStock: Int = 0,
    val beforeLocked: Int = 0,
    val afterLocked: Int = 0,
    val bizNo: String = "",
    val remark: String = "",
    val operatorId: Long = 0,
    val createdAt: String = "",
)

@Serializable
data class StocktakeItemDto(
    val id: Long = 0,
    val stocktakeNo: String = "",
    val status: Int = 0,
    val remark: String = "",
    val operatorId: Long = 0,
    val itemCount: Int = 0,
    val diffCount: Int = 0,
    val createdAt: String = "",
    val finishedAt: String? = null,
)

@Serializable
data class StocktakeItemRowDto(
    val id: Long = 0,
    val skuId: Long = 0,
    val skuCode: String = "",
    val productName: String = "",
    val skuName: String = "",
    val systemStock: Int = 0,
    val actualStock: Int = 0,
    val diffQty: Int = 0,
)

@Serializable
data class StocktakeDetailDto(
    val id: Long = 0,
    val stocktakeNo: String = "",
    val status: Int = 0,
    val remark: String = "",
    val operatorId: Long = 0,
    val itemCount: Int = 0,
    val diffCount: Int = 0,
    val createdAt: String = "",
    val finishedAt: String? = null,
    val items: List<StocktakeItemRowDto> = emptyList(),
)

@Serializable
data class StocktakeCreateRequest(
    val skuIds: List<Long>? = null,
)

@Serializable
data class StocktakeItemInput(
    val itemId: Long = 0,
    val actualStock: Int = 0,
)

@Serializable
data class StocktakeUpdateItemsRequest(
    val items: List<StocktakeItemInput> = emptyList(),
)

@Serializable
data class StocktakeFinishRequest(
    val items: List<StocktakeItemInput>? = null,
)

@Serializable
internal data class ReservationItemJson(
    val skuId: Long,
    val quantity: Int,
)

@Serializable
data class StockOrderItemInput(
    val skuId: Long = 0,
    val quantity: Int = 0,
)

@Serializable
data class StockOrderCreateRequest(
    val type: Int = 0,
    val remark: String = "",
    val items: List<StockOrderItemInput> = emptyList(),
)

@Serializable
data class StockOrderDto(
    val id: Long = 0,
    val orderNo: String = "",
    val type: Int = 0,
    val typeText: String = "",
    val status: Int = 0,
    val statusText: String = "",
    val remark: String = "",
    val operatorId: Long = 0,
    val itemCount: Int = 0,
    val totalQuantity: Int = 0,
    val createdAt: String = "",
    val confirmedAt: String? = null,
)

@Serializable
data class StockOrderItemDto(
    val id: Long = 0,
    val skuId: Long = 0,
    val productId: Long = 0,
    val skuCode: String = "",
    val productName: String = "",
    val skuName: String = "",
    val quantity: Int = 0,
)

@Serializable
data class StockOrderDetailDto(
    val id: Long = 0,
    val orderNo: String = "",
    val type: Int = 0,
    val typeText: String = "",
    val status: Int = 0,
    val statusText: String = "",
    val remark: String = "",
    val operatorId: Long = 0,
    val itemCount: Int = 0,
    val totalQuantity: Int = 0,
    val createdAt: String = "",
    val confirmedAt: String? = null,
    val items: List<StockOrderItemDto> = emptyList(),
)
