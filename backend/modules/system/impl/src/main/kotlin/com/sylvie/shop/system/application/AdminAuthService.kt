package com.sylvie.shop.system.application

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.security.AdminAuthority
import com.sylvie.shop.platform.security.AdminAuthorizer
import com.sylvie.shop.platform.security.Audience
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.SubjectType
import com.sylvie.shop.platform.security.TokenPair
import com.sylvie.shop.platform.security.TokenService
import com.sylvie.shop.system.infrastructure.SysAdminRoleTable
import com.sylvie.shop.system.infrastructure.SysAdminTable
import com.sylvie.shop.system.infrastructure.SysPermissionTable
import com.sylvie.shop.system.infrastructure.SysRoleTable
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

@Serializable
data class AdminLoginRequest(
    val username: String = "",
    val password: String = "",
)

@Serializable
data class RefreshTokenRequest(val refreshToken: String = "")

@Serializable
data class LogoutRequest(val refreshToken: String = "")

@Serializable
data class ChangePasswordRequest(val oldPassword: String = "", val newPassword: String = "")

@Serializable
data class MenuNodeDto(
    val id: Long,
    val parentId: Long,
    val code: String,
    val name: String,
    val path: String,
    val icon: String,
    val sort: Int,
    val children: List<MenuNodeDto> = emptyList(),
)

@Serializable
data class AdminProfileDto(
    val id: Long,
    val username: String,
    val nickname: String,
    val avatarUrl: String = "",
    val mobile: String = "",
    val email: String = "",
    val isSuper: Boolean = false,
    val permissions: List<String> = emptyList(),
    val menus: List<MenuNodeDto> = emptyList(),
)

@Serializable
data class AdminLoginResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: String,
    val admin: AdminProfileDto,
)

@Serializable
data class TokenRefreshResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: String,
)

private data class MenuRow(
    val id: Long,
    val parentId: Long,
    val code: String,
    val name: String,
    val path: String,
    val icon: String,
    val sort: Int,
)

class AdminAuthService(
    private val passwordHasher: PasswordHasher,
    private val tokenService: TokenService,
    private val authorizer: AdminAuthorizer,
    private val cache: CacheClient? = null,
) {
    private val log = LoggerFactory.getLogger(AdminAuthService::class.java)

    suspend fun login(req: AdminLoginRequest, ip: String, userAgent: String): AdminLoginResponse {
        val username = req.username.trim()
        if (username.isEmpty() || req.password.isEmpty()) paramError("请输入用户名和密码", "username")

        val lockKey = CacheKeys.loginFail("admin:$username")
        val failCount = cache?.get(lockKey)?.toIntOrNull() ?: 0
        if (failCount >= 5) {
            throw BizException(ErrorCodes.ADMIN_LOGIN_LOCKED, "登录失败次数过多，请 30 分钟后再试")
        }

        val admin = dbTx {
            SysAdminTable.selectAll()
                .where {
                    (SysAdminTable.username eq username) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull()
                }
                .limit(1)
                .firstOrNull()
        }
        if (admin == null || !passwordHasher.verify(req.password, admin[SysAdminTable.passwordHash])) {
            cache?.let {
                val count = it.incr(lockKey, 1800)
                if (count >= 5) it.set(lockKey, "5", 1800)
            }
            throw BizException(ErrorCodes.ADMIN_LOGIN_FAILED, "用户名或密码错误")
        }
        if (admin[SysAdminTable.status] != 0.toShort()) {
            throw BizException(ErrorCodes.ADMIN_DISABLED, "账号已被禁用，请联系管理员")
        }
        cache?.delete(lockKey)

        val adminId = admin[SysAdminTable.id]
        val now = TimeUtils.now()
        dbTx {
            SysAdminTable.updateAudited({ SysAdminTable.id eq adminId }) {
                it[lastLoginAt] = now
                it[lastLoginIp] = ip.take(45)
            }
        }

        val pair = tokenService.issuePair(
            subjectType = SubjectType.ADMIN,
            subjectId = adminId,
            audience = Audience.ADMIN,
            extraClaims = mapOf("username" to username),
            device = "web-admin",
            ip = ip,
            userAgent = userAgent,
        )
        val profile = buildProfile(adminId)
        return pair.toLoginResponse(profile)
    }

    suspend fun refresh(req: RefreshTokenRequest, ip: String, userAgent: String): TokenRefreshResponse {
        if (req.refreshToken.isBlank()) paramError("refreshToken 不能为空", "refreshToken")
        val pair = tokenService.refresh(
            rawRefreshToken = req.refreshToken,
            subjectType = SubjectType.ADMIN,
            audience = Audience.ADMIN,
            ip = ip,
            userAgent = userAgent,
        )
        return pair.toRefreshResponse()
    }

    fun logout(req: LogoutRequest) {
        if (req.refreshToken.isNotBlank()) tokenService.revoke(req.refreshToken)
    }

    suspend fun me(adminId: Long): AdminProfileDto = buildProfile(adminId)

    suspend fun changePassword(adminId: Long, req: ChangePasswordRequest) {
        Validators.requireLength(req.newPassword, 6, 32, "newPassword")
        if (req.newPassword == req.oldPassword) paramError("新密码不能与原密码相同", "newPassword")
        val admin = dbTx {
            SysAdminTable.selectAll()
                .where { (SysAdminTable.id eq adminId) and SysAdminTable.notDeleted() }
                .limit(1)
                .firstOrNull()
        } ?: bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
        if (!passwordHasher.verify(req.oldPassword, admin[SysAdminTable.passwordHash])) {
            throw BizException(ErrorCodes.ADMIN_OLD_PASSWORD_INVALID, "原密码不正确")
        }
        val newHash = passwordHasher.hash(req.newPassword)
        dbTx {
            SysAdminTable.updateAudited({ SysAdminTable.id eq adminId }) {
                it[passwordHash] = newHash
            }
        }
        tokenService.revokeAll(SubjectType.ADMIN, adminId)
    }

    /** 首次启动引导：无管理员时创建默认超管（admin / Admin@123456，可用 ADMIN_DEFAULT_PASSWORD 覆盖）。 */
    fun bootstrapDefaultAdmin(): Boolean {
        val created = dbTxBlocking {
            val exists = SysAdminTable.selectAll()
                .where { SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
                .limit(1)
                .count() > 0
            if (exists) return@dbTxBlocking false

            val superRoleId = SysRoleTable.selectAll()
                .where { (SysRoleTable.code eq "super_admin") and SysRoleTable.notDeleted() }
                .limit(1)
                .firstOrNull()?.get(SysRoleTable.id) ?: (SysRoleTable.insertAudited {
                    it[code] = "super_admin"
                    it[name] = "超级管理员"
                    it[dataScope] = 0.toShort()
                    it[status] = 0.toShort()
                    it[isSystem] = 1.toShort()
                    it[remark] = "内置超管角色"
                } get SysRoleTable.id)

            val defaultPassword = System.getenv("ADMIN_DEFAULT_PASSWORD")?.takeIf { it.isNotBlank() } ?: "Admin@123456"
            val newAdminId = SysAdminTable.insertAudited {
                it[username] = "admin"
                it[passwordHash] = passwordHasher.hash(defaultPassword)
                it[nickname] = "超级管理员"
                it[avatarUrl] = ""
                it[mobile] = ""
                it[email] = ""
                it[isSuper] = 1.toShort()
                it[status] = 0.toShort()
                it[lastLoginAt] = null
                it[lastLoginIp] = ""
                it[remark] = "系统初始化创建"
                it[deletedAt] = null
            } get SysAdminTable.id
            SysAdminRoleTable.insertAudited {
                it[SysAdminRoleTable.adminId] = newAdminId
                it[SysAdminRoleTable.roleId] = superRoleId
            }
            true
        }
        if (created) {
            log.info("已初始化默认管理员账号：admin / {}（请尽快修改密码）", System.getenv("ADMIN_DEFAULT_PASSWORD")?.takeIf { it.isNotBlank() } ?: "Admin@123456")
        }
        return created
    }

    private suspend fun buildProfile(adminId: Long): AdminProfileDto {
        val admin = dbTx {
            SysAdminTable.selectAll()
                .where { (SysAdminTable.id eq adminId) and SysAdminTable.notDeleted() }
                .limit(1)
                .firstOrNull()
        } ?: bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
        if (admin[SysAdminTable.status] != 0.toShort()) bizError(ErrorCodes.ADMIN_DISABLED, "账号已被禁用")

        val authority: AdminAuthority? = authorizer.authorityOf(adminId)
        val isSuper = admin[SysAdminTable.isSuper] == 1.toShort() || authority?.isSuper == true
        val permissions: List<String> = if (isSuper) {
            dbTx {
                SysPermissionTable.selectAll()
                    .where { (SysPermissionTable.status eq 0.toShort()) and SysPermissionTable.notDeleted() }
                    .orderBy(SysPermissionTable.sort to SortOrder.ASC, SysPermissionTable.id to SortOrder.ASC)
                    .map { it[SysPermissionTable.code] }
            }
        } else {
            authority?.permissions?.sorted().orEmpty()
        }
        val menus = buildMenus(isSuper, permissions.toSet())

        return AdminProfileDto(
            id = admin[SysAdminTable.id],
            username = admin[SysAdminTable.username],
            nickname = admin[SysAdminTable.nickname],
            avatarUrl = admin[SysAdminTable.avatarUrl],
            mobile = admin[SysAdminTable.mobile],
            email = admin[SysAdminTable.email],
            isSuper = isSuper,
            permissions = permissions,
            menus = menus,
        )
    }

    private suspend fun buildMenus(isSuper: Boolean, permissions: Set<String>): List<MenuNodeDto> {
        val rows = dbTx {
            SysPermissionTable.selectAll()
                .where {
                    (SysPermissionTable.type eq 0.toShort()) and
                        (SysPermissionTable.status eq 0.toShort()) and
                        (SysPermissionTable.visible eq 1.toShort()) and SysPermissionTable.notDeleted()
                }
                .orderBy(SysPermissionTable.sort to SortOrder.ASC, SysPermissionTable.id to SortOrder.ASC)
                .map {
                    MenuRow(
                        id = it[SysPermissionTable.id],
                        parentId = it[SysPermissionTable.parentId],
                        code = it[SysPermissionTable.code],
                        name = it[SysPermissionTable.name],
                        path = it[SysPermissionTable.path],
                        icon = it[SysPermissionTable.icon],
                        sort = it[SysPermissionTable.sort],
                    )
                }
        }
        val byParent = rows.groupBy { it.parentId }

        fun build(parentId: Long, depth: Int): List<MenuNodeDto> {
            if (depth > 4) return emptyList()
            return byParent[parentId].orEmpty().mapNotNull { row ->
                val children = build(row.id, depth + 1)
                val visible = isSuper || row.code in permissions || children.isNotEmpty()
                if (!visible) return@mapNotNull null
                MenuNodeDto(
                    id = row.id,
                    parentId = row.parentId,
                    code = row.code,
                    name = row.name,
                    path = row.path,
                    icon = row.icon,
                    sort = row.sort,
                    children = children,
                )
            }
        }
        return build(0L, 0)
    }

    private fun TokenPair.toLoginResponse(profile: AdminProfileDto) = AdminLoginResponse(
        accessToken = accessToken,
        refreshToken = refreshToken,
        expiresInSeconds = expiresInSeconds,
        refreshExpiresAt = TimeUtils.formatIsoRequired(refreshExpiresAt),
        admin = profile,
    )

    private fun TokenPair.toRefreshResponse() = TokenRefreshResponse(
        accessToken = accessToken,
        refreshToken = refreshToken,
        expiresInSeconds = expiresInSeconds,
        refreshExpiresAt = TimeUtils.formatIsoRequired(refreshExpiresAt),
    )
}
