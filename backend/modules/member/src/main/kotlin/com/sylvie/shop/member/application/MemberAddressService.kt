package com.sylvie.shop.member.application

import com.sylvie.shop.member.infrastructure.UsrAddressTable
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

class MemberAddressService {

    suspend fun list(userId: Long): List<AddressDto> = dbQuery {
        UsrAddressTable.selectAll()
            .where { (UsrAddressTable.userId eq userId) and UsrAddressTable.notDeleted() }
            .orderBy(
                UsrAddressTable.isDefault to SortOrder.DESC,
                UsrAddressTable.updatedAt to SortOrder.DESC,
                UsrAddressTable.id to SortOrder.DESC,
            )
            .map { it.toAddressDto() }
    }

    suspend fun create(userId: Long, req: AddressSaveRequest): AddressDto {
        val data = validateAddress(req)
        val uid = userId
        return dbTx {
            val count = UsrAddressTable.selectAll()
                .where { (UsrAddressTable.userId eq uid) and UsrAddressTable.notDeleted() }
                .count()
            if (count >= ADDRESS_LIMIT) {
                bizError(ErrorCodes.ADDRESS_LIMIT_EXCEEDED, "收货地址最多 20 条")
            }
            val wantDefault = req.isDefault == true || count == 0L
            if (wantDefault) {
                UsrAddressTable.updateAudited({
                    (UsrAddressTable.userId eq uid) and UsrAddressTable.notDeleted()
                }) {
                    it[UsrAddressTable.isDefault] = 0.toShort()
                }
            }
            val addressId = UsrAddressTable.insertAudited {
                it[UsrAddressTable.userId] = uid
                it[UsrAddressTable.receiverName] = data.receiverName
                it[UsrAddressTable.receiverPhone] = data.receiverPhone
                it[UsrAddressTable.province] = data.province
                it[UsrAddressTable.city] = data.city
                it[UsrAddressTable.district] = data.district
                it[UsrAddressTable.detailAddress] = data.detailAddress
                it[UsrAddressTable.postalCode] = data.postalCode
                it[UsrAddressTable.tag] = data.tag
                it[UsrAddressTable.isDefault] = if (wantDefault) 1.toShort() else 0.toShort()
            } get UsrAddressTable.id
            UsrAddressTable.selectAll()
                .where { UsrAddressTable.id eq addressId }
                .limit(1)
                .first()
                .toAddressDto()
        }
    }

    suspend fun update(userId: Long, addressId: Long, req: AddressSaveRequest): AddressDto {
        val data = validateAddress(req)
        val uid = userId
        val aid = addressId
        val requestedDefault = req.isDefault
        return dbTx {
            findOwnedAddress(uid, aid)
            if (requestedDefault == true) {
                UsrAddressTable.updateAudited({
                    (UsrAddressTable.userId eq uid) and
                        UsrAddressTable.notDeleted() and
                        (UsrAddressTable.id neq aid)
                }) {
                    it[UsrAddressTable.isDefault] = 0.toShort()
                }
            }
            UsrAddressTable.updateAudited({
                (UsrAddressTable.id eq aid) and (UsrAddressTable.userId eq uid)
            }) {
                it[UsrAddressTable.receiverName] = data.receiverName
                it[UsrAddressTable.receiverPhone] = data.receiverPhone
                it[UsrAddressTable.province] = data.province
                it[UsrAddressTable.city] = data.city
                it[UsrAddressTable.district] = data.district
                it[UsrAddressTable.detailAddress] = data.detailAddress
                it[UsrAddressTable.postalCode] = data.postalCode
                it[UsrAddressTable.tag] = data.tag
                if (requestedDefault != null) {
                    it[UsrAddressTable.isDefault] = if (requestedDefault) 1.toShort() else 0.toShort()
                }
            }
            findOwnedAddress(uid, aid).toAddressDto()
        }
    }

    suspend fun delete(userId: Long, addressId: Long) {
        val uid = userId
        val aid = addressId
        dbTx {
            val row = findOwnedAddress(uid, aid)
            val wasDefault = row[UsrAddressTable.isDefault] == 1.toShort()
            val deleted = UsrAddressTable.deleteWhere {
                (UsrAddressTable.id eq aid) and (UsrAddressTable.userId eq uid)
            }
            if (deleted == 0) bizError(ErrorCodes.ADDRESS_NOT_FOUND, "收货地址不存在")
            if (wasDefault) {
                val latest = UsrAddressTable.selectAll()
                    .where { (UsrAddressTable.userId eq uid) and UsrAddressTable.notDeleted() }
                    .orderBy(
                        UsrAddressTable.createdAt to SortOrder.DESC,
                        UsrAddressTable.id to SortOrder.DESC,
                    )
                    .limit(1)
                    .firstOrNull()
                if (latest != null) {
                    val latestId = latest[UsrAddressTable.id]
                    UsrAddressTable.updateAudited({
                        (UsrAddressTable.userId eq uid) and
                            UsrAddressTable.notDeleted() and
                            (UsrAddressTable.isDefault eq 1.toShort())
                    }) {
                        it[UsrAddressTable.isDefault] = 0.toShort()
                    }
                    UsrAddressTable.updateAudited({ UsrAddressTable.id eq latestId }) {
                        it[UsrAddressTable.isDefault] = 1.toShort()
                    }
                }
            }
        }
    }

    suspend fun setDefault(userId: Long, addressId: Long): AddressDto {
        val uid = userId
        val aid = addressId
        return dbTx {
            findOwnedAddress(uid, aid)
            UsrAddressTable.updateAudited({
                (UsrAddressTable.userId eq uid) and
                    UsrAddressTable.notDeleted() and
                    (UsrAddressTable.id neq aid)
            }) {
                it[UsrAddressTable.isDefault] = 0.toShort()
            }
            UsrAddressTable.updateAudited({
                (UsrAddressTable.id eq aid) and (UsrAddressTable.userId eq uid)
            }) {
                it[UsrAddressTable.isDefault] = 1.toShort()
            }
            findOwnedAddress(uid, aid).toAddressDto()
        }
    }

    private fun findOwnedAddress(userId: Long, addressId: Long): ResultRow =
        UsrAddressTable.selectAll()
            .where {
                (UsrAddressTable.id eq addressId) and
                    (UsrAddressTable.userId eq userId) and
                    UsrAddressTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
            ?: bizError(ErrorCodes.ADDRESS_NOT_FOUND, "收货地址不存在")

    private fun validateAddress(req: AddressSaveRequest): ValidatedAddress {
        val name = req.receiverName.trim()
        Validators.requireNotBlank(name, "receiverName")
        Validators.requireLength(name, 1, 32, "receiverName")

        val phone = req.receiverPhone.trim()
        Validators.requireMobile(phone, "receiverPhone")

        val province = req.province.trim()
        Validators.requireNotBlank(province, "province")
        Validators.requireLength(province, 1, 32, "province")

        val city = req.city.trim()
        Validators.requireNotBlank(city, "city")
        Validators.requireLength(city, 1, 32, "city")

        val district = req.district.trim()
        Validators.requireNotBlank(district, "district")
        Validators.requireLength(district, 1, 32, "district")

        val detail = req.detailAddress.trim()
        Validators.requireLength(detail, 5, 100, "detailAddress")

        val postal = req.postalCode.trim()
        if (postal.length > 10) paramError("postalCode 长度不能超过 10", "postalCode")

        val tag = req.tag.trim()
        if (tag.length > 16) paramError("tag 长度不能超过 16", "tag")

        return ValidatedAddress(
            receiverName = name,
            receiverPhone = phone,
            province = province,
            city = city,
            district = district,
            detailAddress = detail,
            postalCode = postal,
            tag = tag,
        )
    }

    private data class ValidatedAddress(
        val receiverName: String,
        val receiverPhone: String,
        val province: String,
        val city: String,
        val district: String,
        val detailAddress: String,
        val postalCode: String,
        val tag: String,
    )

    companion object {
        private const val ADDRESS_LIMIT = 20L
    }
}
