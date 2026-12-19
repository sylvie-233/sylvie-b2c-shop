package com.sylvie.shop.member.application

import com.sylvie.shop.member.infrastructure.UsrFavoriteTable
import com.sylvie.shop.member.infrastructure.UsrFootprintTable
import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.member.infrastructure.UsrPointLogTable
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.SubjectType
import com.sylvie.shop.platform.security.TokenService
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

class MemberProfileService(
    private val passwordHasher: PasswordHasher,
    private val tokenService: TokenService,
    private val cache: CacheClient,
) {

    // ===================== 资料与账户安全 =====================

    suspend fun profile(userId: Long): MemberProfileDto = dbQuery {
        val member = findActiveMemberById(userId)
            ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        member.toProfileDto()
    }

    suspend fun updateProfile(userId: Long, req: UpdateProfileRequest): MemberProfileDto {
        val newNickname = req.nickname?.let { raw ->
            val text = raw.trim()
            Validators.requireLength(text, 2, 20, "nickname")
            text
        }
        val newAvatar = req.avatarUrl?.let { raw ->
            val text = raw.trim()
            if (text.length > 512) paramError("avatarUrl 长度不能超过 512", "avatarUrl")
            text
        }
        val newGender = req.gender?.let { value ->
            Validators.requireRange(value, 0, 2, "gender")
            value
        }

        return dbTx {
            val member = findActiveMemberById(userId)
                ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            if (newNickname != null || newAvatar != null || newGender != null) {
                UsrMemberTable.updateAudited({ UsrMemberTable.id eq member.id }) {
                    if (newNickname != null) it[UsrMemberTable.nickname] = newNickname
                    if (newAvatar != null) it[UsrMemberTable.avatarUrl] = newAvatar
                    if (newGender != null) it[UsrMemberTable.gender] = newGender.toShort()
                }
            }
            (findActiveMemberById(member.id) ?: member).toProfileDto()
        }
    }

    suspend fun changePassword(userId: Long, req: ChangePasswordRequest) {
        Validators.requireLength(req.newPassword, 6, 32, "newPassword")
        val member = dbQuery { findActiveMemberById(userId) }
            ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")

        if (member.passwordHash.isNotEmpty()) {
            val oldPassword = req.oldPassword.orEmpty()
            if (oldPassword.isEmpty() || !passwordHasher.verify(oldPassword, member.passwordHash)) {
                throw BizException(ErrorCodes.OLD_PASSWORD_INVALID, "原密码不正确")
            }
        }

        val newHash = passwordHasher.hash(req.newPassword)
        dbTx {
            findActiveMemberById(userId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            UsrMemberTable.updateAudited({ UsrMemberTable.id eq userId }) {
                it[UsrMemberTable.passwordHash] = newHash
            }
        }
        tokenService.revokeAll(SubjectType.MEMBER, userId)
    }

    suspend fun changeMobile(userId: Long, req: ChangeMobileRequest): MemberProfileDto {
        val targetMobile = req.newMobile.trim()
        Validators.requireMobile(targetMobile, "newMobile")
        val oldCode = req.oldCode.trim()
        val newCode = req.newCode.trim()

        val member = dbQuery { findActiveMemberById(userId) }
            ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        if (targetMobile == member.mobile) {
            bizError(ErrorCodes.MOBILE_EXISTS, "手机号已注册")
        }

        val oldKey = CacheKeys.smsCode("bind", member.mobile)
        val oldCached = cache.get(oldKey)
        if (oldCode.isEmpty() || oldCached == null || oldCached != oldCode) {
            throw BizException(ErrorCodes.SMS_CODE_INVALID, "原手机号验证码不正确或已过期")
        }
        val newKey = CacheKeys.smsCode("bind", targetMobile)
        val newCached = cache.get(newKey)
        if (newCode.isEmpty() || newCached == null || newCached != newCode) {
            throw BizException(ErrorCodes.SMS_CODE_INVALID, "新手机号验证码不正确或已过期")
        }

        val occupied = dbQuery {
            UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.mobile eq targetMobile) and
                        (UsrMemberTable.id neq userId) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .limit(1)
                .count() > 0
        }
        if (occupied) bizError(ErrorCodes.MOBILE_EXISTS, "手机号已注册")

        val updated = dbTx {
            findActiveMemberById(userId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            UsrMemberTable.updateAudited({ UsrMemberTable.id eq userId }) {
                it[UsrMemberTable.mobile] = targetMobile
            }
            findActiveMemberById(userId) ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        }
        cache.delete(oldKey)
        cache.delete(newKey)
        return updated.toProfileDto()
    }

    suspend fun cancelAccount(userId: Long) {
        dbTx {
            val member = findActiveMemberById(userId)
                ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            if (member.cancelStatus == 2) {
                bizError(ErrorCodes.CANCEL_COOLDOWN, "账号已注销")
            }
            if (member.cancelStatus == 0) {
                val now = TimeUtils.now()
                UsrMemberTable.updateAudited({
                    (UsrMemberTable.id eq userId) and
                        (UsrMemberTable.cancelStatus eq 0.toShort())
                }) {
                    it[UsrMemberTable.cancelStatus] = 1.toShort()
                    it[UsrMemberTable.cancelApplyAt] = now
                }
            }
        }
        tokenService.revokeAll(SubjectType.MEMBER, userId)
    }

    // ===================== 积分 =====================

    suspend fun points(userId: Long, type: Int?, query: PageQuery): PointsPageDto {
        if (type != null && type !in 0..4) {
            paramError("type 取值不合法", "type")
        }
        return dbQuery {
            val member = findActiveMemberById(userId)
                ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
            var cond: Op<Boolean> = (UsrPointLogTable.userId eq userId) and UsrPointLogTable.notDeleted()
            if (type != null) {
                cond = cond and (UsrPointLogTable.type eq type.toShort())
            }
            val total = UsrPointLogTable.selectAll().where { cond }.count()
            val rows = UsrPointLogTable.selectAll().where { cond }
                .orderBy(UsrPointLogTable.createdAt to SortOrder.DESC, UsrPointLogTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { it.toPointLogDto() }
            PointsPageDto(
                balance = member.pointsBalance,
                page = PageResult.of(rows, total, query),
            )
        }
    }

    // ===================== 收藏 =====================

    suspend fun favorites(userId: Long, query: PageQuery): PageResult<FavoriteDto> = dbQuery {
        val total = UsrFavoriteTable.selectAll()
            .where { (UsrFavoriteTable.userId eq userId) and UsrFavoriteTable.notDeleted() }
            .count()
        val rows = UsrFavoriteTable.selectAll()
            .where { (UsrFavoriteTable.userId eq userId) and UsrFavoriteTable.notDeleted() }
            .orderBy(UsrFavoriteTable.createdAt to SortOrder.DESC, UsrFavoriteTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { row ->
                FavoriteDto(
                    id = row[UsrFavoriteTable.id],
                    productId = row[UsrFavoriteTable.productId],
                    createdAt = TimeUtils.formatIsoRequired(row[UsrFavoriteTable.createdAt]),
                )
            }
        PageResult.of(rows, total, query)
    }

    suspend fun addFavorite(userId: Long, productId: Long): FavoriteResult {
        if (productId <= 0) paramError("商品ID不合法", "productId")
        val uid = userId
        val pid = productId
        try {
            dbTx {
                val exists = UsrFavoriteTable.selectAll()
                    .where { (UsrFavoriteTable.userId eq uid) and (UsrFavoriteTable.productId eq pid) }
                    .limit(1)
                    .count() > 0
                if (!exists) {
                    UsrFavoriteTable.insertAudited {
                        it[UsrFavoriteTable.userId] = uid
                        it[UsrFavoriteTable.productId] = pid
                    }
                }
            }
        } catch (e: Exception) {
            val exists = dbQuery {
                UsrFavoriteTable.selectAll()
                    .where { (UsrFavoriteTable.userId eq uid) and (UsrFavoriteTable.productId eq pid) }
                    .limit(1)
                    .count() > 0
            }
            if (!exists) throw e
        }
        return FavoriteResult(favorited = true)
    }

    suspend fun removeFavorite(userId: Long, productId: Long) {
        val uid = userId
        val pid = productId
        dbTx {
            UsrFavoriteTable.deleteWhere {
                (UsrFavoriteTable.userId eq uid) and (UsrFavoriteTable.productId eq pid)
            }
        }
    }

    // ===================== 足迹 =====================

    suspend fun recordFootprint(userId: Long, productId: Long) {
        if (productId <= 0) paramError("商品ID不合法", "productId")
        val uid = userId
        val pid = productId
        try {
            dbTx {
                val now = TimeUtils.now()
                val updated = UsrFootprintTable.updateAudited({
                    (UsrFootprintTable.userId eq uid) and (UsrFootprintTable.productId eq pid)
                }) {
                    it[UsrFootprintTable.viewedAt] = now
                }
                if (updated == 0) {
                    UsrFootprintTable.insertAudited {
                        it[UsrFootprintTable.userId] = uid
                        it[UsrFootprintTable.productId] = pid
                        it[UsrFootprintTable.viewedAt] = now
                    }
                }
            }
        } catch (e: Exception) {
            val retried = dbTx {
                UsrFootprintTable.updateAudited({
                    (UsrFootprintTable.userId eq uid) and (UsrFootprintTable.productId eq pid)
                }) {
                    it[UsrFootprintTable.viewedAt] = TimeUtils.now()
                }
            }
            if (retried == 0) throw e
        }
    }

    suspend fun footprints(userId: Long, query: PageQuery): PageResult<FootprintDto> = dbQuery {
        val total = UsrFootprintTable.selectAll()
            .where { (UsrFootprintTable.userId eq userId) and UsrFootprintTable.notDeleted() }
            .count()
        val rows = UsrFootprintTable.selectAll()
            .where { (UsrFootprintTable.userId eq userId) and UsrFootprintTable.notDeleted() }
            .orderBy(UsrFootprintTable.viewedAt to SortOrder.DESC, UsrFootprintTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { row ->
                FootprintDto(
                    productId = row[UsrFootprintTable.productId],
                    viewedAt = TimeUtils.formatIsoRequired(row[UsrFootprintTable.viewedAt]),
                )
            }
        PageResult.of(rows, total, query)
    }

    suspend fun clearFootprints(userId: Long) {
        val uid = userId
        dbTx {
            UsrFootprintTable.deleteWhere { UsrFootprintTable.userId eq uid }
        }
    }

    suspend fun removeFootprint(userId: Long, productId: Long) {
        val uid = userId
        val pid = productId
        dbTx {
            UsrFootprintTable.deleteWhere {
                (UsrFootprintTable.userId eq uid) and (UsrFootprintTable.productId eq pid)
            }
        }
    }
}
