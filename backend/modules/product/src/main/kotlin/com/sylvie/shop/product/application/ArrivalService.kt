package com.sylvie.shop.product.application

import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.ArrivalNotifyPort
import com.sylvie.shop.product.api.SkuStockPort
import com.sylvie.shop.product.infrastructure.PmsArrivalSubscribeTable
import com.sylvie.shop.product.infrastructure.PmsProductSkuTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import com.sylvie.shop.system.api.NotificationCommand
import com.sylvie.shop.system.api.NotificationService
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

@Serializable
data class ArrivalSubscribeRequest(
    val skuId: Long = 0,
)

@Serializable
data class ArrivalSubscribeResultDto(
    val subscribed: Boolean = true,
    val message: String = "",
)

@Serializable
data class ArrivalSubscribeDto(
    val id: Long = 0,
    val productId: Long = 0,
    val skuId: Long = 0,
    val productName: String = "",
    val skuName: String = "",
    val skuCode: String = "",
    val imageUrl: String = "",
    val status: Int = 0,
    val statusText: String = "",
    val notifiedAt: String? = null,
    val createdAt: String = "",
)

/** 到货提醒订阅与补货通知。 */
class ArrivalService(
    private val notificationService: NotificationService,
    private val stockPort: SkuStockPort? = null,
) : ArrivalNotifyPort {

    suspend fun subscribe(userId: Long, productId: Long, req: ArrivalSubscribeRequest): ArrivalSubscribeResultDto {
        val skuId = req.skuId
        if (skuId <= 0) paramError("请选择商品规格", "skuId")
        val row = dbQuery {
            val productExists = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq productId) and PmsProductTable.notDeleted() }
                .count() > 0
            if (!productExists) bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            val sku = PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.id eq skuId) and
                        (PmsProductSkuTable.productId eq productId) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.SKU_NOT_FOUND, "商品规格不存在")
            sku
        }
        val available = stockPort?.availableStock(listOf(row[PmsProductSkuTable.id]))?.get(row[PmsProductSkuTable.id]) ?: 0
        if (available > 0) bizError(ErrorCodes.CONFLICT, "该规格当前有货，可直接购买")
        dbTx {
            val existing = PmsArrivalSubscribeTable.selectAll()
                .where {
                    (PmsArrivalSubscribeTable.userId eq userId) and
                        (PmsArrivalSubscribeTable.skuId eq skuId)
                }
                .limit(1)
                .firstOrNull()
            if (existing != null) {
                PmsArrivalSubscribeTable.updateAudited({ PmsArrivalSubscribeTable.id eq existing[PmsArrivalSubscribeTable.id] }) {
                    it[PmsArrivalSubscribeTable.productId] = productId
                    it[PmsArrivalSubscribeTable.status] = 0.toShort()
                    it[PmsArrivalSubscribeTable.notifiedAt] = null
                    it[PmsArrivalSubscribeTable.isDeleted] = 0.toShort()
                }
            } else {
                PmsArrivalSubscribeTable.insertAudited {
                    it[PmsArrivalSubscribeTable.userId] = userId
                    it[PmsArrivalSubscribeTable.productId] = productId
                    it[PmsArrivalSubscribeTable.skuId] = skuId
                    it[PmsArrivalSubscribeTable.status] = 0.toShort()
                    it[PmsArrivalSubscribeTable.notifiedAt] = null
                }
            }
        }
        return ArrivalSubscribeResultDto(subscribed = true, message = "已订阅到货提醒，补货后将通过站内信通知您")
    }

    suspend fun list(userId: Long): List<ArrivalSubscribeDto> {
        val rows = dbQuery {
            PmsArrivalSubscribeTable.selectAll()
                .where { (PmsArrivalSubscribeTable.userId eq userId) and PmsArrivalSubscribeTable.notDeleted() }
                .orderBy(PmsArrivalSubscribeTable.createdAt to SortOrder.DESC, PmsArrivalSubscribeTable.id to SortOrder.DESC)
                .toList()
        }
        if (rows.isEmpty()) return emptyList()
        val skuIds = rows.map { it[PmsArrivalSubscribeTable.skuId] }.distinct()
        val productIds = rows.map { it[PmsArrivalSubscribeTable.productId] }.distinct()
        val skus = dbQuery {
            PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.id inList skuIds }
                .associate { it[PmsProductSkuTable.id] to it }
        }
        val products = dbQuery {
            PmsProductTable.selectAll()
                .where { PmsProductTable.id inList productIds }
                .associate { row ->
                    row[PmsProductTable.id] to (row[PmsProductTable.name] to row[PmsProductTable.mainImage])
                }
        }
        return rows.map { row ->
            val sku = skus[row[PmsArrivalSubscribeTable.skuId]]
            val product = products[row[PmsArrivalSubscribeTable.productId]]
            val status = row[PmsArrivalSubscribeTable.status].toInt()
            ArrivalSubscribeDto(
                id = row[PmsArrivalSubscribeTable.id],
                productId = row[PmsArrivalSubscribeTable.productId],
                skuId = row[PmsArrivalSubscribeTable.skuId],
                productName = product?.first ?: "",
                skuName = sku?.get(PmsProductSkuTable.name) ?: "",
                skuCode = sku?.get(PmsProductSkuTable.skuCode) ?: "",
                imageUrl = sku?.get(PmsProductSkuTable.imageUrl)?.ifBlank { product?.second.orEmpty() } ?: product?.second.orEmpty(),
                status = status,
                statusText = when (status) {
                    0 -> "待通知"
                    1 -> "已通知"
                    2 -> "已取消"
                    else -> "未知"
                },
                notifiedAt = TimeUtils.formatIso(row[PmsArrivalSubscribeTable.notifiedAt]),
                createdAt = TimeUtils.formatIso(row[PmsArrivalSubscribeTable.createdAt]) ?: "",
            )
        }
    }

    suspend fun cancel(userId: Long, id: Long) {
        dbTx {
            val row = PmsArrivalSubscribeTable.selectAll()
                .where {
                    (PmsArrivalSubscribeTable.id eq id) and
                        (PmsArrivalSubscribeTable.userId eq userId) and
                        PmsArrivalSubscribeTable.notDeleted()
                }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "订阅记录不存在")
            if (row[PmsArrivalSubscribeTable.status].toInt() == 1) {
                bizError(ErrorCodes.CONFLICT, "已通知的订阅无需取消")
            }
            PmsArrivalSubscribeTable.updateAudited({ PmsArrivalSubscribeTable.id eq id }) {
                it[PmsArrivalSubscribeTable.status] = 2.toShort()
            }
        }
    }

    override fun notifyRestock(skuIds: Collection<Long>): Int {
        val ids = skuIds.filter { it > 0 }.distinct()
        if (ids.isEmpty()) return 0
        data class Pending(
            val userId: Long,
            val productName: String,
            val skuName: String,
        )
        val pending: List<Pending> = dbTxBlocking {
            val rows = PmsArrivalSubscribeTable.selectAll()
                .where {
                    (PmsArrivalSubscribeTable.skuId inList ids) and
                        (PmsArrivalSubscribeTable.status eq 0.toShort()) and
                        PmsArrivalSubscribeTable.notDeleted()
                }
                .toList()
            if (rows.isEmpty()) return@dbTxBlocking emptyList()
            val now = TimeUtils.now()
            val productIds = rows.map { it[PmsArrivalSubscribeTable.productId] }.distinct()
            val products = PmsProductTable.selectAll()
                .where { PmsProductTable.id inList productIds }
                .associate { it[PmsProductTable.id] to it[PmsProductTable.name] }
            val skus = PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.id inList ids }
                .associate { it[PmsProductSkuTable.id] to it[PmsProductSkuTable.name] }
            rows.map { row ->
                PmsArrivalSubscribeTable.updateAudited({ PmsArrivalSubscribeTable.id eq row[PmsArrivalSubscribeTable.id] }) {
                    it[PmsArrivalSubscribeTable.status] = 1.toShort()
                    it[PmsArrivalSubscribeTable.notifiedAt] = now
                }
                Pending(
                    userId = row[PmsArrivalSubscribeTable.userId],
                    productName = products[row[PmsArrivalSubscribeTable.productId]] ?: "商品",
                    skuName = skus[row[PmsArrivalSubscribeTable.skuId]] ?: "",
                )
            }
        }
        pending.forEach { item ->
            runCatching {
                notificationService.send(
                    NotificationCommand(
                        userId = item.userId,
                        type = 0,
                        title = "到货提醒",
                        content = "您订阅的「${item.productName}${if (item.skuName.isNotBlank()) " ${item.skuName}" else ""}」已补货，快去看看吧。",
                        bizType = "arrival",
                        bizNo = ids.firstOrNull()?.toString().orEmpty(),
                    ),
                )
            }
        }
        return pending.size
    }
}
