package com.sylvie.shop.system.application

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
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.SubjectType
import com.sylvie.shop.platform.security.TokenService
import com.sylvie.shop.system.infrastructure.SysAdminRoleTable
import com.sylvie.shop.system.infrastructure.SysAdminTable
import com.sylvie.shop.system.infrastructure.SysOperationLogTable
import com.sylvie.shop.system.infrastructure.SysPermissionTable
import com.sylvie.shop.system.infrastructure.SysRolePermissionTable
import com.sylvie.shop.system.infrastructure.SysRoleTable
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

@Serializable
data class AdminItemDto(
    val id: Long,
    val username: String,
    val nickname: String,
    val avatarUrl: String = "",
    val mobile: String = "",
    val email: String = "",
    val isSuper: Boolean = false,
    val status: Int = 0,
    val roleIds: List<Long> = emptyList(),
    val roleNames: List<String> = emptyList(),
    val lastLoginAt: String? = null,
    val lastLoginIp: String = "",
    val remark: String = "",
    val createdAt: String = "",
)

@Serializable
data class AdminSaveRequest(
    val username: String = "",
    val password: String = "",
    val nickname: String = "",
    val mobile: String = "",
    val email: String = "",
    val roleIds: List<Long> = emptyList(),
    val remark: String = "",
)

@Serializable
data class AdminStatusRequest(val status: Int = 0)

@Serializable
data class ResetPasswordRequest(val password: String = "")

@Serializable
data class RoleItemDto(
    val id: Long,
    val code: String,
    val name: String,
    val dataScope: Int = 0,
    val status: Int = 0,
    val isSystem: Boolean = false,
    val remark: String = "",
    val permissionIds: List<Long> = emptyList(),
    val adminCount: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class RoleSaveRequest(
    val code: String = "",
    val name: String = "",
    val dataScope: Int = 0,
    val remark: String = "",
    val status: Int = 0,
    val permissionIds: List<Long>? = null,
)

@Serializable
data class RolePermissionsRequest(val permissionIds: List<Long> = emptyList())

@Serializable
data class PermissionNodeDto(
    val id: Long,
    val parentId: Long,
    val code: String,
    val name: String,
    val type: Int,
    val path: String = "",
    val icon: String = "",
    val sort: Int = 0,
    val children: List<PermissionNodeDto> = emptyList(),
)

@Serializable
data class OperationLogDto(
    val id: Long,
    val adminId: Long,
    val adminName: String,
    val module: String,
    val action: String,
    val method: String,
    val path: String,
    val objectId: String,
    val summary: String,
    val ip: String,
    val userAgent: String,
    val result: Int,
    val errorMsg: String,
    val traceId: String,
    val durationMs: Int,
    val createdAt: String,
)

data class OperationLogFilter(
    val adminId: Long? = null,
    val module: String? = null,
    val result: Int? = null,
    val startDate: String? = null,
    val endDate: String? = null,
    val keyword: String? = null,
)

class AdminManagementService(
    private val passwordHasher: PasswordHasher,
    private val tokenService: TokenService,
) {

    // ==================== 管理员 ====================

    suspend fun listAdmins(keyword: String?, status: Int?, query: PageQuery): PageResult<AdminItemDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull()
            if (!keyword.isNullOrBlank()) {
                val kw = "%${keyword.trim()}%"
                cond = cond and ((SysAdminTable.username like kw) or (SysAdminTable.nickname like kw) or (SysAdminTable.mobile like kw))
            }
            if (status != null) cond = cond and (SysAdminTable.status eq status.toShort())
            return cond
        }
        val total = SysAdminTable.selectAll().where { condition() }.count()
        val rows = SysAdminTable.selectAll().where { condition() }
            .orderBy(SysAdminTable.createdAt to SortOrder.DESC, SysAdminTable.id to SortOrder.DESC)
            .limit(query.safeSize).offset(query.offset)
            .toList()
        val roleMap = loadAdminRoles(rows.map { it[SysAdminTable.id] })
        PageResult.of(rows.map { row -> toAdminItem(row, roleMap[row[SysAdminTable.id]].orEmpty()) }, total, query)
    }

    suspend fun getAdmin(id: Long): AdminItemDto = dbQuery {
        val row = SysAdminTable.selectAll()
            .where { (SysAdminTable.id eq id) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .limit(1).firstOrNull() ?: bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
        toAdminItem(row, loadAdminRoles(listOf(id))[id].orEmpty())
    }

    suspend fun createAdmin(req: AdminSaveRequest): AdminItemDto = dbTx {
        val username = req.username.trim()
        Validators.requireLength(username, 3, 32, "username")
        Validators.require(username.matches(Regex("^[a-zA-Z0-9_]+$")), "用户名只能包含字母、数字、下划线", "username")
        Validators.requireLength(req.password, 6, 32, "password")
        Validators.requireLength(req.nickname.trim(), 1, 32, "nickname")
        if (req.mobile.isNotBlank()) Validators.requireMobile(req.mobile, "mobile")
        if (req.email.isNotBlank()) Validators.requireEmail(req.email, "email")

        val dup = SysAdminTable.selectAll()
            .where { (SysAdminTable.username eq username) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .count() > 0
        if (dup) bizError(ErrorCodes.USERNAME_EXISTS, "用户名已存在")

        val roleIds = req.roleIds.distinct()
        val roles = validateRoles(roleIds)
        val isSuper = roles.any { it.second == "super_admin" }

        val id = SysAdminTable.insertAudited {
            it[SysAdminTable.username] = username
            it[passwordHash] = passwordHasher.hash(req.password)
            it[nickname] = req.nickname.trim()
            it[avatarUrl] = ""
            it[mobile] = req.mobile.trim()
            it[email] = req.email.trim()
            it[SysAdminTable.isSuper] = (if (isSuper) 1 else 0).toShort()
            it[status] = 0.toShort()
            it[lastLoginAt] = null
            it[lastLoginIp] = ""
            it[remark] = req.remark.take(255)
            it[deletedAt] = null
        } get SysAdminTable.id
        assignRoles(id, roleIds)
        val row = SysAdminTable.selectAll().where { SysAdminTable.id eq id }.first()
        toAdminItem(row, loadAdminRoles(listOf(id))[id].orEmpty())
    }

    suspend fun updateAdmin(id: Long, req: AdminSaveRequest): AdminItemDto = dbTx {
        val row = SysAdminTable.selectAll()
            .where { (SysAdminTable.id eq id) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .limit(1).firstOrNull() ?: bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
        Validators.requireLength(req.nickname.trim(), 1, 32, "nickname")
        if (req.mobile.isNotBlank()) Validators.requireMobile(req.mobile, "mobile")
        if (req.email.isNotBlank()) Validators.requireEmail(req.email, "email")
        val roleIds = req.roleIds.distinct()
        val roles = validateRoles(roleIds)
        val isSuper = roles.any { it.second == "super_admin" }
        if (row[SysAdminTable.isSuper] == 1.toShort() && !isSuper) {
            bizError(ErrorCodes.ADMIN_DISABLED, "超管账号必须保留超管角色")
        }
        SysAdminTable.updateAudited({ SysAdminTable.id eq id }) {
            it[nickname] = req.nickname.trim()
            it[mobile] = req.mobile.trim()
            it[email] = req.email.trim()
            it[remark] = req.remark.take(255)
            it[SysAdminTable.isSuper] = (if (isSuper) 1 else 0).toShort()
        }
        assignRoles(id, roleIds)
        val updated = SysAdminTable.selectAll().where { SysAdminTable.id eq id }.first()
        toAdminItem(updated, loadAdminRoles(listOf(id))[id].orEmpty())
    }

    suspend fun updateAdminStatus(id: Long, status: Int, actorId: Long): AdminItemDto = dbTx {
        if (id == actorId) paramError("不能修改自己的账号状态", "status")
        if (status != 0 && status != 1) paramError("状态取值不合法", "status")
        val row = SysAdminTable.selectAll()
            .where { (SysAdminTable.id eq id) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .limit(1).firstOrNull() ?: bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
        if (row[SysAdminTable.isSuper] == 1.toShort() && status == 1) {
            bizError(ErrorCodes.ADMIN_DISABLED, "不能禁用超级管理员")
        }
        SysAdminTable.updateAudited({ SysAdminTable.id eq id }) { it[SysAdminTable.status] = status.toShort() }
        if (status == 1) tokenService.revokeAll(SubjectType.ADMIN, id)
        val updated = SysAdminTable.selectAll().where { SysAdminTable.id eq id }.first()
        toAdminItem(updated, loadAdminRoles(listOf(id))[id].orEmpty())
    }

    suspend fun resetPassword(id: Long, newPassword: String) {
        Validators.requireLength(newPassword, 6, 32, "password")
        dbTx {
            val exists = SysAdminTable.selectAll()
                .where { (SysAdminTable.id eq id) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
            SysAdminTable.updateAudited({ SysAdminTable.id eq id }) {
                it[passwordHash] = passwordHasher.hash(newPassword)
            }
        }
        tokenService.revokeAll(SubjectType.ADMIN, id)
    }

    suspend fun deleteAdmin(id: Long, actorId: Long) = dbTx {
        if (id == actorId) paramError("不能删除自己的账号", "id")
        val row = SysAdminTable.selectAll()
            .where { (SysAdminTable.id eq id) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .limit(1).firstOrNull() ?: bizError(ErrorCodes.ADMIN_NOT_FOUND, "管理员不存在")
        if (row[SysAdminTable.isSuper] == 1.toShort()) bizError(ErrorCodes.ADMIN_DISABLED, "不能删除超级管理员")
        val now = TimeUtils.now()
        SysAdminTable.updateAudited({ SysAdminTable.id eq id }) {
            it[isDeleted] = 1.toShort()
            it[deletedAt] = now
            it[SysAdminTable.status] = 1.toShort()
        }
        tokenService.revokeAll(SubjectType.ADMIN, id)
    }

    // ==================== 角色与权限 ====================

    suspend fun listRoles(): List<RoleItemDto> = dbQuery {
        val roles = SysRoleTable.selectAll().where { SysRoleTable.notDeleted() }
            .orderBy(SysRoleTable.id to SortOrder.ASC).toList()
        val roleIds = roles.map { it[SysRoleTable.id] }
        val permLinks = if (roleIds.isEmpty()) emptyList() else SysRolePermissionTable.selectAll()
            .where { SysRolePermissionTable.roleId inList roleIds }.toList()
        val permsByRole = permLinks.groupBy({ it[SysRolePermissionTable.roleId] }, { it[SysRolePermissionTable.permissionId] })
        val adminLinks = if (roleIds.isEmpty()) emptyList() else SysAdminRoleTable.selectAll()
            .where { SysAdminRoleTable.roleId inList roleIds }.toList()
        val adminIds = adminLinks.map { it[SysAdminRoleTable.adminId] }.distinct()
        val activeAdminIds = if (adminIds.isEmpty()) emptySet() else SysAdminTable.selectAll()
            .where { (SysAdminTable.id inList adminIds) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .map { it[SysAdminTable.id] }.toSet()
        val adminCountByRole = adminLinks.filter { it[SysAdminRoleTable.adminId] in activeAdminIds }
            .groupBy({ it[SysAdminRoleTable.roleId] }, { it[SysAdminRoleTable.adminId] })
            .mapValues { it.value.distinct().size }

        roles.map { row ->
            val id = row[SysRoleTable.id]
            RoleItemDto(
                id = id,
                code = row[SysRoleTable.code],
                name = row[SysRoleTable.name],
                dataScope = row[SysRoleTable.dataScope].toInt(),
                status = row[SysRoleTable.status].toInt(),
                isSystem = row[SysRoleTable.isSystem] == 1.toShort(),
                remark = row[SysRoleTable.remark],
                permissionIds = permsByRole[id].orEmpty().sorted(),
                adminCount = adminCountByRole[id] ?: 0,
                createdAt = TimeUtils.formatIso(row[SysRoleTable.createdAt]) ?: "",
            )
        }
    }

    suspend fun createRole(req: RoleSaveRequest): RoleItemDto {
        val id = dbTx {
        val code = req.code.trim()
        Validators.requireLength(code, 2, 32, "code")
        Validators.require(code.matches(Regex("^[a-zA-Z0-9_]+$")), "角色编码只能包含字母、数字、下划线", "code")
        Validators.requireLength(req.name.trim(), 1, 32, "name")
        if (req.dataScope !in 0..2) paramError("数据范围取值不合法", "dataScope")
        val dup = SysRoleTable.selectAll().where { (SysRoleTable.code eq code) and SysRoleTable.notDeleted() }.count() > 0
        if (dup) bizError(ErrorCodes.CONFLICT, "角色编码已存在")
        val permissionIds = req.permissionIds?.distinct() ?: emptyList()
        validatePermissions(permissionIds)
        val id = SysRoleTable.insertAudited {
            it[SysRoleTable.code] = code
            it[SysRoleTable.name] = req.name.trim()
            it[dataScope] = req.dataScope.toShort()
            it[status] = (if (req.status == 1) 1 else 0).toShort()
            it[isSystem] = 0.toShort()
            it[remark] = req.remark.take(255)
        } get SysRoleTable.id
        replaceRolePermissions(id, permissionIds)
        id
        }
        return listRoles().first { it.id == id }
    }

    suspend fun updateRole(id: Long, req: RoleSaveRequest): RoleItemDto {
        dbTx {
        val row = SysRoleTable.selectAll().where { (SysRoleTable.id eq id) and SysRoleTable.notDeleted() }
            .limit(1).firstOrNull() ?: bizError(ErrorCodes.ROLE_NOT_FOUND, "角色不存在")
        Validators.requireLength(req.name.trim(), 1, 32, "name")
        if (req.dataScope !in 0..2) paramError("数据范围取值不合法", "dataScope")
        if (row[SysRoleTable.isSystem] == 1.toShort() && req.status == 1) {
            bizError(ErrorCodes.ROLE_NOT_DELETABLE, "内置角色不能停用")
        }
        SysRoleTable.updateAudited({ SysRoleTable.id eq id }) {
            it[name] = req.name.trim()
            it[dataScope] = req.dataScope.toShort()
            it[status] = (if (req.status == 1) 1 else 0).toShort()
            it[remark] = req.remark.take(255)
        }
        req.permissionIds?.let { ids ->
            val distinct = ids.distinct()
            validatePermissions(distinct)
            replaceRolePermissions(id, distinct)
        }
        }
        return listRoles().first { it.id == id }
    }

    suspend fun setRolePermissions(id: Long, req: RolePermissionsRequest): RoleItemDto {
        dbTx {
            val exists = SysRoleTable.selectAll().where { (SysRoleTable.id eq id) and SysRoleTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.ROLE_NOT_FOUND, "角色不存在")
            val ids = req.permissionIds.distinct()
            validatePermissions(ids)
            replaceRolePermissions(id, ids)
        }
        return listRoles().first { it.id == id }
    }

    suspend fun deleteRole(id: Long) = dbTx {
        val row = SysRoleTable.selectAll().where { (SysRoleTable.id eq id) and SysRoleTable.notDeleted() }
            .limit(1).firstOrNull() ?: bizError(ErrorCodes.ROLE_NOT_FOUND, "角色不存在")
        if (row[SysRoleTable.isSystem] == 1.toShort()) bizError(ErrorCodes.ROLE_NOT_DELETABLE, "内置角色不能删除")
        val adminCount = SysAdminRoleTable.selectAll().where { SysAdminRoleTable.roleId eq id }.count()
        if (adminCount > 0) bizError(ErrorCodes.ROLE_HAS_ADMINS, "该角色下仍有管理员，无法删除")
        SysRolePermissionTable.deleteWhere { SysRolePermissionTable.roleId eq id }
        SysRoleTable.softDeleteById(id)
    }

    suspend fun permissionTree(): List<PermissionNodeDto> = dbQuery {
        val rows = SysPermissionTable.selectAll()
            .where { (SysPermissionTable.status eq 0.toShort()) and SysPermissionTable.notDeleted() }
            .orderBy(SysPermissionTable.sort to SortOrder.ASC, SysPermissionTable.id to SortOrder.ASC)
            .toList()
        val byParent = rows.groupBy { it[SysPermissionTable.parentId] }
        fun build(parentId: Long, depth: Int): List<PermissionNodeDto> {
            if (depth > 3) return emptyList()
            return byParent[parentId].orEmpty().map { row ->
                PermissionNodeDto(
                    id = row[SysPermissionTable.id],
                    parentId = row[SysPermissionTable.parentId],
                    code = row[SysPermissionTable.code],
                    name = row[SysPermissionTable.name],
                    type = row[SysPermissionTable.type].toInt(),
                    path = row[SysPermissionTable.path],
                    icon = row[SysPermissionTable.icon],
                    sort = row[SysPermissionTable.sort],
                    children = build(row[SysPermissionTable.id], depth + 1),
                )
            }
        }
        build(0L, 0)
    }

    // ==================== 操作日志 ====================

    suspend fun listLogs(filter: OperationLogFilter, query: PageQuery): PageResult<OperationLogDto> = dbQuery {
        val startAt: LocalDateTime? = filter.startDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateStart(it) }
        val endAt: LocalDateTime? = filter.endDate?.takeIf { it.isNotBlank() }?.let { TimeUtils.parseDateEnd(it) }
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = SysOperationLogTable.notDeleted()
            filter.adminId?.let { cond = cond and (SysOperationLogTable.adminId eq it) }
            filter.module?.takeIf { it.isNotBlank() }?.let { cond = cond and (SysOperationLogTable.module eq it) }
            filter.result?.let { cond = cond and (SysOperationLogTable.result eq it.toShort()) }
            startAt?.let { cond = cond and (SysOperationLogTable.createdAt greaterEq it) }
            endAt?.let { cond = cond and (SysOperationLogTable.createdAt lessEq it) }
            filter.keyword?.takeIf { it.isNotBlank() }?.let { kwRaw ->
                val kw = "%${kwRaw.trim()}%"
                cond = cond and (
                    (SysOperationLogTable.action like kw) or
                        (SysOperationLogTable.path like kw) or
                        (SysOperationLogTable.adminName like kw) or
                        (SysOperationLogTable.summary like kw) or
                        (SysOperationLogTable.errorMsg like kw)
                    )
            }
            return cond
        }
        val total = SysOperationLogTable.selectAll().where { condition() }.count()
        val rows = SysOperationLogTable.selectAll().where { condition() }
            .orderBy(SysOperationLogTable.createdAt to SortOrder.DESC, SysOperationLogTable.id to SortOrder.DESC)
            .limit(query.safeSize).offset(query.offset)
            .map { row ->
                OperationLogDto(
                    id = row[SysOperationLogTable.id],
                    adminId = row[SysOperationLogTable.adminId],
                    adminName = row[SysOperationLogTable.adminName],
                    module = row[SysOperationLogTable.module],
                    action = row[SysOperationLogTable.action],
                    method = row[SysOperationLogTable.method],
                    path = row[SysOperationLogTable.path],
                    objectId = row[SysOperationLogTable.objectId],
                    summary = row[SysOperationLogTable.summary],
                    ip = row[SysOperationLogTable.ip],
                    userAgent = row[SysOperationLogTable.userAgent],
                    result = row[SysOperationLogTable.result].toInt(),
                    errorMsg = row[SysOperationLogTable.errorMsg],
                    traceId = row[SysOperationLogTable.traceId],
                    durationMs = row[SysOperationLogTable.durationMs],
                    createdAt = TimeUtils.formatIso(row[SysOperationLogTable.createdAt]) ?: "",
                )
            }
        PageResult.of(rows, total, query)
    }

    // ==================== 内部辅助 ====================

    private fun loadAdminRoles(adminIds: List<Long>): Map<Long, List<Pair<Long, String>>> {
        if (adminIds.isEmpty()) return emptyMap()
        val links = SysAdminRoleTable.selectAll()
            .where { SysAdminRoleTable.adminId inList adminIds }
            .map { it[SysAdminRoleTable.adminId] to it[SysAdminRoleTable.roleId] }
        if (links.isEmpty()) return emptyMap()
        val roleIds = links.map { it.second }.distinct()
        val roleNames = SysRoleTable.selectAll()
            .where { SysRoleTable.id inList roleIds }
            .associate { it[SysRoleTable.id] to it[SysRoleTable.name] }
        return links.groupBy({ it.first }, { it.second })
            .mapValues { entry -> entry.value.map { rid -> rid to (roleNames[rid] ?: "") } }
    }

    private fun toAdminItem(
        row: org.jetbrains.exposed.v1.core.ResultRow,
        roles: List<Pair<Long, String>>,
    ) = AdminItemDto(
        id = row[SysAdminTable.id],
        username = row[SysAdminTable.username],
        nickname = row[SysAdminTable.nickname],
        avatarUrl = row[SysAdminTable.avatarUrl],
        mobile = row[SysAdminTable.mobile],
        email = row[SysAdminTable.email],
        isSuper = row[SysAdminTable.isSuper] == 1.toShort(),
        status = row[SysAdminTable.status].toInt(),
        roleIds = roles.map { it.first },
        roleNames = roles.map { it.second }.filter { it.isNotBlank() },
        lastLoginAt = TimeUtils.formatIso(row[SysAdminTable.lastLoginAt]),
        lastLoginIp = row[SysAdminTable.lastLoginIp],
        remark = row[SysAdminTable.remark],
        createdAt = TimeUtils.formatIso(row[SysAdminTable.createdAt]) ?: "",
    )

    private fun validateRoles(roleIds: List<Long>): List<Pair<Long, String>> {
        if (roleIds.isEmpty()) return emptyList()
        val roles = SysRoleTable.selectAll()
            .where { (SysRoleTable.id inList roleIds) and SysRoleTable.notDeleted() }
            .map { it[SysRoleTable.id] to it[SysRoleTable.code] }
        if (roles.size != roleIds.size) bizError(ErrorCodes.ROLE_NOT_FOUND, "存在不合法的角色ID")
        return roles
    }

    private fun validatePermissions(ids: List<Long>) {
        if (ids.isEmpty()) return
        val exist = SysPermissionTable.selectAll().where { SysPermissionTable.id inList ids }.count()
        if (exist.toInt() != ids.size) bizError(ErrorCodes.PERMISSION_NOT_FOUND, "存在不合法的权限ID")
    }

    private fun assignRoles(targetAdminId: Long, roleIds: List<Long>) {
        SysAdminRoleTable.deleteWhere { SysAdminRoleTable.adminId eq targetAdminId }
        roleIds.forEach { rid ->
            SysAdminRoleTable.insertAudited {
                it[SysAdminRoleTable.adminId] = targetAdminId
                it[SysAdminRoleTable.roleId] = rid
            }
        }
    }

    private fun replaceRolePermissions(targetRoleId: Long, permissionIds: List<Long>) {
        SysRolePermissionTable.deleteWhere { SysRolePermissionTable.roleId eq targetRoleId }
        permissionIds.forEach { pid ->
            SysRolePermissionTable.insertAudited {
                it[SysRolePermissionTable.roleId] = targetRoleId
                it[SysRolePermissionTable.permissionId] = pid
            }
        }
    }
}
