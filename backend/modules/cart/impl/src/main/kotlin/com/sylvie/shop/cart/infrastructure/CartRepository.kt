package com.sylvie.shop.cart.infrastructure

import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

data class CartItemRecord(
    val id: Long,
    val userId: Long,
    val skuId: Long,
    val productId: Long,
    val quantity: Int,
    val selected: Boolean,
)

// oms_cart_item 数据访问；所有方法需要在事务上下文中调用。
class CartRepository {

    fun listByUser(memberId: Long): List<CartItemRecord> =
        OmsCartItemTable.selectAll()
            .where { (OmsCartItemTable.userId eq memberId) and OmsCartItemTable.notDeleted() }
            .orderBy(OmsCartItemTable.createdAt to SortOrder.DESC, OmsCartItemTable.id to SortOrder.DESC)
            .map { it.toRecord() }

    fun listSelected(memberId: Long): List<CartItemRecord> =
        OmsCartItemTable.selectAll()
            .where {
                (OmsCartItemTable.userId eq memberId) and
                    (OmsCartItemTable.selected eq 1.toShort()) and
                    OmsCartItemTable.notDeleted()
            }
            .orderBy(OmsCartItemTable.createdAt to SortOrder.DESC, OmsCartItemTable.id to SortOrder.DESC)
            .map { it.toRecord() }

    fun findOwned(memberId: Long, itemId: Long): CartItemRecord? =
        OmsCartItemTable.selectAll()
            .where {
                (OmsCartItemTable.id eq itemId) and
                    (OmsCartItemTable.userId eq memberId) and
                    OmsCartItemTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
            ?.toRecord()

    // 加购时锁定同用户同 SKU 的行，避免并发累加丢失更新。
    fun findBySkuForUpdate(memberId: Long, skuId: Long): CartItemRecord? =
        OmsCartItemTable.selectAll()
            .where {
                (OmsCartItemTable.userId eq memberId) and
                    (OmsCartItemTable.skuId eq skuId) and
                    OmsCartItemTable.notDeleted()
            }
            .limit(1)
            .forUpdate(ForUpdateOption.ForUpdate)
            .firstOrNull()
            ?.toRecord()

    fun listByIds(memberId: Long, itemIds: List<Long>): List<CartItemRecord> {
        if (itemIds.isEmpty()) return emptyList()
        return OmsCartItemTable.selectAll()
            .where {
                (OmsCartItemTable.userId eq memberId) and
                    (OmsCartItemTable.id inList itemIds) and
                    OmsCartItemTable.notDeleted()
            }
            .map { it.toRecord() }
    }

    fun countByUser(memberId: Long): Int =
        OmsCartItemTable.selectAll()
            .where { (OmsCartItemTable.userId eq memberId) and OmsCartItemTable.notDeleted() }
            .count()
            .toInt()

    fun insertItem(
        memberId: Long,
        itemSkuId: Long,
        itemProductId: Long,
        qty: Int,
        isSelected: Boolean,
    ): Long =
        OmsCartItemTable.insertAudited {
            it[OmsCartItemTable.userId] = memberId
            it[OmsCartItemTable.skuId] = itemSkuId
            it[OmsCartItemTable.productId] = itemProductId
            it[OmsCartItemTable.quantity] = qty
            it[OmsCartItemTable.selected] = if (isSelected) 1.toShort() else 0.toShort()
        } get OmsCartItemTable.id

    fun updateOwned(
        memberId: Long,
        itemId: Long,
        newQuantity: Int?,
        isSelected: Boolean?,
    ): Int {
        if (newQuantity == null && isSelected == null) return 1
        return OmsCartItemTable.updateAudited({
            (OmsCartItemTable.id eq itemId) and
                (OmsCartItemTable.userId eq memberId) and
                OmsCartItemTable.notDeleted()
        }) {
            if (newQuantity != null) it[OmsCartItemTable.quantity] = newQuantity
            if (isSelected != null) it[OmsCartItemTable.selected] = if (isSelected) 1.toShort() else 0.toShort()
        }
    }

    fun updateQuantityOwned(memberId: Long, itemId: Long, newQuantity: Int): Int =
        OmsCartItemTable.updateAudited({
            (OmsCartItemTable.id eq itemId) and
                (OmsCartItemTable.userId eq memberId) and
                OmsCartItemTable.notDeleted()
        }) {
            it[OmsCartItemTable.quantity] = newQuantity
        }

    fun updateAllSelected(memberId: Long, isSelected: Boolean): Int =
        OmsCartItemTable.updateAudited({
            (OmsCartItemTable.userId eq memberId) and OmsCartItemTable.notDeleted()
        }) {
            it[OmsCartItemTable.selected] = if (isSelected) 1.toShort() else 0.toShort()
        }

    fun deleteOwned(memberId: Long, itemId: Long): Int =
        OmsCartItemTable.deleteWhere {
            (OmsCartItemTable.id eq itemId) and
                (OmsCartItemTable.userId eq memberId) and
                OmsCartItemTable.notDeleted()
        }

    fun deleteOwnedByIds(memberId: Long, itemIds: List<Long>): Int {
        if (itemIds.isEmpty()) return 0
        return OmsCartItemTable.deleteWhere {
            (OmsCartItemTable.userId eq memberId) and
                (OmsCartItemTable.id inList itemIds) and
                OmsCartItemTable.notDeleted()
        }
    }

    fun deleteAllOwned(memberId: Long): Int =
        OmsCartItemTable.deleteWhere {
            (OmsCartItemTable.userId eq memberId) and OmsCartItemTable.notDeleted()
        }

    private fun ResultRow.toRecord(): CartItemRecord = CartItemRecord(
        id = this[OmsCartItemTable.id],
        userId = this[OmsCartItemTable.userId],
        skuId = this[OmsCartItemTable.skuId],
        productId = this[OmsCartItemTable.productId],
        quantity = this[OmsCartItemTable.quantity],
        selected = this[OmsCartItemTable.selected] == 1.toShort(),
    )
}
