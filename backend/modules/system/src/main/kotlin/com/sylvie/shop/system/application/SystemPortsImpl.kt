package com.sylvie.shop.system.application

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.security.AdminAuthority
import com.sylvie.shop.platform.security.AdminAuthorizer
import com.sylvie.shop.platform.security.NewRefreshToken
import com.sylvie.shop.platform.security.RefreshTokenRecord
import com.sylvie.shop.platform.security.TokenRepository
import com.sylvie.shop.platform.web.OperationLogEntry
import com.sylvie.shop.platform.web.OperationLogRecorder
import com.sylvie.shop.system.api.NotificationCommand
import com.sylvie.shop.system.api.NotificationService
import com.sylvie.shop.system.infrastructure.SysAdminRoleTable
import com.sylvie.shop.system.infrastructure.SysAdminTable
import com.sylvie.shop.system.infrastructure.SysConfigTable
import com.sylvie.shop.system.infrastructure.SysNotificationTable
import com.sylvie.shop.system.infrastructure.SysOperationLogTable
import com.sylvie.shop.system.infrastructure.SysPermissionTable
import com.sylvie.shop.system.infrastructure.SysRefreshTokenTable
import com.sylvie.shop.system.infrastructure.SysRolePermissionTable
import com.sylvie.shop.system.infrastructure.SysRoleTable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.math.BigDecimal
import java.time.LocalDateTime

/** refresh token 持久化：sys_refresh_token。 */
class RefreshTokenRepositoryImpl : TokenRepository {
    override fun save(record: NewRefreshToken): Long = dbTxBlocking {
        SysRefreshTokenTable.insertAudited {
            it[subjectType] = record.subjectType.toShort()
            it[subjectId] = record.subjectId
            it[tokenHash] = record.tokenHash
            it[device] = record.device
            it[ip] = record.ip
            it[userAgent] = record.userAgent
            it[expiresAt] = record.expiresAt
            it[revokedAt] = null
        } get SysRefreshTokenTable.id
    }

    override fun findByHash(tokenHash: String): RefreshTokenRecord? = dbTxBlocking {
        SysRefreshTokenTable.selectAll()
            .where { (SysRefreshTokenTable.tokenHash eq tokenHash) and SysRefreshTokenTable.notDeleted() }
            .limit(1)
            .map { row ->
                RefreshTokenRecord(
                    id = row[SysRefreshTokenTable.id],
                    subjectType = row[SysRefreshTokenTable.subjectType].toInt(),
                    subjectId = row[SysRefreshTokenTable.subjectId],
                    tokenHash = row[SysRefreshTokenTable.tokenHash],
                    device = row[SysRefreshTokenTable.device],
                    ip = row[SysRefreshTokenTable.ip],
                    userAgent = row[SysRefreshTokenTable.userAgent],
                    expiresAt = row[SysRefreshTokenTable.expiresAt],
                    revokedAt = row[SysRefreshTokenTable.revokedAt],
                    createdAt = row[SysRefreshTokenTable.createdAt],
                )
            }
            .firstOrNull()
    }

    override fun revoke(id: Long, revokedAt: LocalDateTime) {
        dbTxBlocking {
            SysRefreshTokenTable.updateAudited({ SysRefreshTokenTable.id eq id }) {
                it[SysRefreshTokenTable.revokedAt] = revokedAt
            }
        }
    }

    override fun revokeAll(subjectType: Int, subjectId: Long, revokedAt: LocalDateTime) {
        dbTxBlocking {
            SysRefreshTokenTable.updateAudited({
                (SysRefreshTokenTable.subjectType eq subjectType.toShort()) and
                    (SysRefreshTokenTable.subjectId eq subjectId) and
                    SysRefreshTokenTable.revokedAt.isNull()
            }) {
                it[SysRefreshTokenTable.revokedAt] = revokedAt
            }
        }
    }
}

/** RBAC 权限查询：每次请求实时读取，禁用/改权限立即生效。 */
class AdminAuthorizerImpl : AdminAuthorizer {
    override fun authorityOf(adminId: Long): AdminAuthority? = dbTxBlocking {
        val admin = SysAdminTable.selectAll()
            .where { (SysAdminTable.id eq adminId) and SysAdminTable.notDeleted() and SysAdminTable.deletedAt.isNull() }
            .limit(1)
            .firstOrNull() ?: return@dbTxBlocking null

        val isSuper = admin[SysAdminTable.isSuper] == 1.toShort()
        val permissions: Set<String> = if (isSuper) {
            emptySet()
        } else {
            val roleIds = SysAdminRoleTable.selectAll()
                .where { SysAdminRoleTable.adminId eq adminId }
                .map { it[SysAdminRoleTable.roleId] }
            if (roleIds.isEmpty()) {
                emptySet()
            } else {
                val activeRoleIds = SysRoleTable.selectAll()
                    .where {
                        (SysRoleTable.id inList roleIds) and
                            (SysRoleTable.status eq 0.toShort()) and SysRoleTable.notDeleted()
                    }
                    .map { it[SysRoleTable.id] }
                if (activeRoleIds.isEmpty()) {
                    emptySet()
                } else {
                    val permIds = SysRolePermissionTable.selectAll()
                        .where { SysRolePermissionTable.roleId inList activeRoleIds }
                        .map { it[SysRolePermissionTable.permissionId] }
                        .distinct()
                    if (permIds.isEmpty()) emptySet()
                    else SysPermissionTable.selectAll()
                        .where {
                            (SysPermissionTable.id inList permIds) and
                                (SysPermissionTable.status eq 0.toShort()) and SysPermissionTable.notDeleted()
                        }
                        .map { it[SysPermissionTable.code] }
                        .toSet()
                }
            }
        }

        AdminAuthority(
            adminId = admin[SysAdminTable.id],
            username = admin[SysAdminTable.username],
            nickname = admin[SysAdminTable.nickname],
            isSuper = isSuper,
            enabled = admin[SysAdminTable.status] == 0.toShort(),
            permissions = permissions,
        )
    }
}

/** 系统参数读取：Redis 60s 缓存 + DB 兜底，批量修改后失效缓存。 */
class SettingProviderImpl(private val cache: CacheClient?) : SettingProvider {
    private val ttlSeconds = 60L

    private fun raw(key: String): String? {
        val cacheKey = CacheKeys.settingValue(key)
        cache?.get(cacheKey)?.let { return it }
        val value = dbTxBlocking {
            SysConfigTable.selectAll()
                .where { (SysConfigTable.configKey eq key) and SysConfigTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.get(SysConfigTable.configValue)
        }
        if (value != null) cache?.set(cacheKey, value, ttlSeconds)
        return value
    }

    fun evict(key: String) {
        cache?.delete(CacheKeys.settingValue(key))
    }

    override fun getString(key: String, default: String): String = raw(key) ?: default

    override fun getInt(key: String, default: Int): Int = raw(key)?.trim()?.toIntOrNull() ?: default

    override fun getLong(key: String, default: Long): Long = raw(key)?.trim()?.toLongOrNull() ?: default

    override fun getBoolean(key: String, default: Boolean): Boolean {
        val v = raw(key)?.trim()?.lowercase() ?: return default
        return v == "true" || v == "1" || v == "yes" || v == "on"
    }

    override fun getBigDecimal(key: String, default: BigDecimal): BigDecimal =
        raw(key)?.let { runCatching { Money.of(it) }.getOrNull() } ?: default
}

/** 后台操作日志落库。 */
class OperationLogRecorderImpl : OperationLogRecorder {
    override suspend fun record(entry: OperationLogEntry) {
        dbTx {
            SysOperationLogTable.insertAudited {
                it[adminId] = entry.adminId
                it[adminName] = entry.adminName.take(32)
                it[module] = entry.module.take(32)
                it[action] = entry.action.take(64)
                it[method] = entry.method.take(16)
                it[path] = entry.path.take(255)
                it[objectId] = entry.objectId.take(64)
                it[summary] = entry.summary.take(512)
                it[requestJson] = entry.requestJson.ifBlank { null }
                it[ip] = entry.ip.take(45)
                it[userAgent] = entry.userAgent.take(255)
                it[result] = entry.result.toShort()
                it[errorMsg] = entry.errorMsg.take(512)
                it[traceId] = entry.traceId.take(64)
                it[durationMs] = entry.durationMs.coerceIn(0, Int.MAX_VALUE.toLong()).toInt()
            }
        }
    }
}

/** 站内信写入（事件处理器/定时任务调用）。 */
class NotificationServiceImpl : NotificationService {
    override fun send(cmd: NotificationCommand) = sendBatch(listOf(cmd))

    override fun sendBatch(cmds: List<NotificationCommand>) {
        if (cmds.isEmpty()) return
        dbTxBlocking {
            cmds.forEach { cmd ->
                SysNotificationTable.insertAudited {
                    it[userId] = cmd.userId
                    it[type] = cmd.type.toShort()
                    it[title] = cmd.title.take(128)
                    it[content] = cmd.content.take(1024)
                    it[bizType] = cmd.bizType.take(32)
                    it[bizNo] = cmd.bizNo.take(64)
                    it[isRead] = 0
                    it[readAt] = null
                }
            }
        }
    }
}

/** Excel/CSV 导出辅助：UTF-8 BOM 防止 Excel 中文乱码。 */
fun csvBytes(header: List<String>, rows: List<List<String>>): ByteArray {
    fun esc(v: String): String {
        val s = v.replace("\"", "\"\"")
        return if (s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r')) "\"$s\"" else s
    }
    val sb = StringBuilder("﻿")
    sb.append(header.joinToString(",") { esc(it) }).append("\r\n")
    rows.forEach { row -> sb.append(row.joinToString(",") { esc(it) }).append("\r\n") }
    return sb.toString().toByteArray(Charsets.UTF_8)
}

/** 管理员目录：启用状态且未删除的管理员列表。 */
class AdminDirectoryImpl : com.sylvie.shop.system.api.AdminDirectory {
    override fun listActiveAdmins(): List<com.sylvie.shop.system.api.AdminBrief> = dbTxBlocking {
        SysAdminTable.selectAll()
            .where {
                (SysAdminTable.status eq 0.toShort()) and
                    SysAdminTable.notDeleted() and
                    SysAdminTable.deletedAt.isNull()
            }
            .orderBy(SysAdminTable.id to SortOrder.ASC)
            .map { row ->
                com.sylvie.shop.system.api.AdminBrief(
                    id = row[SysAdminTable.id],
                    username = row[SysAdminTable.username],
                    nickname = row[SysAdminTable.nickname],
                    isSuper = row[SysAdminTable.isSuper] == 1.toShort(),
                )
            }
    }
}
