package com.sylvie.shop.system.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.date
import org.jetbrains.exposed.v1.javatime.datetime

object SysAdminTable : BaseTable("sys_admin") {
    val username = varchar("username", 32)
    val passwordHash = varchar("password_hash", 100)
    val nickname = varchar("nickname", 32)
    val avatarUrl = varchar("avatar_url", 512)
    val mobile = varchar("mobile", 20)
    val email = varchar("email", 128)
    val isSuper = short("is_super")
    val status = short("status")
    val lastLoginAt = datetime("last_login_at").nullable()
    val lastLoginIp = varchar("last_login_ip", 45)
    val remark = varchar("remark", 255)
    val deletedAt = datetime("deleted_at").nullable()
}

object SysRoleTable : BaseTable("sys_role") {
    val code = varchar("code", 32)
    val name = varchar("name", 32)
    val dataScope = short("data_scope")
    val status = short("status")
    val isSystem = short("is_system")
    val remark = varchar("remark", 255)
}

object SysPermissionTable : BaseTable("sys_permission") {
    val parentId = long("parent_id")
    val code = varchar("code", 64)
    val name = varchar("name", 64)
    val type = short("type")
    val path = varchar("path", 128)
    val component = varchar("component", 128)
    val icon = varchar("icon", 64)
    val sort = integer("sort")
    val visible = short("visible")
    val status = short("status")
}

object SysAdminRoleTable : BaseTable("sys_admin_role") {
    val adminId = long("admin_id")
    val roleId = long("role_id")
}

object SysRolePermissionTable : BaseTable("sys_role_permission") {
    val roleId = long("role_id")
    val permissionId = long("permission_id")
}

object SysOperationLogTable : BaseTable("sys_operation_log") {
    val adminId = long("admin_id")
    val adminName = varchar("admin_name", 32)
    val module = varchar("module", 32)
    val action = varchar("action", 64)
    val method = varchar("method", 16)
    val path = varchar("path", 255)
    val objectId = varchar("object_id", 64)
    val summary = varchar("summary", 512)
    val requestJson = text("request_json").nullable()
    val ip = varchar("ip", 45)
    val userAgent = varchar("user_agent", 255)
    val result = short("result")
    val errorMsg = varchar("error_msg", 512)
    val traceId = varchar("trace_id", 64)
    val durationMs = integer("duration_ms")
}

object SysConfigTable : BaseTable("sys_config") {
    val configKey = varchar("config_key", 64)
    val configValue = varchar("config_value", 1024)
    val valueType = varchar("value_type", 16)
    val name = varchar("name", 64)
    val groupName = varchar("group_name", 32)
    val remark = varchar("remark", 255)
    val isBuiltin = short("is_builtin")
}

object SysDictTypeTable : BaseTable("sys_dict_type") {
    val code = varchar("code", 64)
    val name = varchar("name", 64)
    val status = short("status")
    val remark = varchar("remark", 255)
}

object SysDictItemTable : BaseTable("sys_dict_item") {
    val dictTypeId = long("dict_type_id")
    val label = varchar("label", 64)
    val value = varchar("value", 64)
    val sort = integer("sort")
    val status = short("status")
    val remark = varchar("remark", 255)
}

object SysMessageTemplateTable : BaseTable("sys_message_template") {
    val code = varchar("code", 64)
    val name = varchar("name", 64)
    val channel = short("channel")
    val title = varchar("title", 128)
    val content = varchar("content", 1024)
    val variables = varchar("variables", 255)
    val status = short("status")
    val remark = varchar("remark", 255)
}

object SysNotificationTable : BaseTable("sys_notification") {
    val userId = long("user_id")
    val type = short("type")
    val title = varchar("title", 128)
    val content = varchar("content", 1024)
    val bizType = varchar("biz_type", 32)
    val bizNo = varchar("biz_no", 64)
    val isRead = short("is_read")
    val readAt = datetime("read_at").nullable()
}

object SysRefreshTokenTable : BaseTable("sys_refresh_token") {
    val subjectType = short("subject_type")
    val subjectId = long("subject_id")
    val tokenHash = char("token_hash", 64)
    val device = varchar("device", 64)
    val ip = varchar("ip", 45)
    val userAgent = varchar("user_agent", 255)
    val expiresAt = datetime("expires_at")
    val revokedAt = datetime("revoked_at").nullable()
}

object SysFileTable : BaseTable("sys_file") {
    val fileKey = varchar("file_key", 255)
    val fileName = varchar("file_name", 255)
    val url = varchar("url", 512)
    val contentType = varchar("content_type", 128)
    val size = long("size")
    val bizType = varchar("biz_type", 32)
    val uploaderType = short("uploader_type")
    val uploaderId = long("uploader_id")
}

object SysSmsLogTable : BaseTable("sys_sms_log") {
    val mobile = varchar("mobile", 20)
    val scene = varchar("scene", 32)
    val templateCode = varchar("template_code", 64)
    val content = varchar("content", 255)
    val provider = varchar("provider", 32)
    val status = short("status")
    val errorMsg = varchar("error_msg", 255)
    val ip = varchar("ip", 45)
}
