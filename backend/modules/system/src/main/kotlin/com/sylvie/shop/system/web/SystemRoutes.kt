package com.sylvie.shop.system.web

import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.web.ApiCall
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminDelete
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.publicGet
import com.sylvie.shop.platform.web.publicPost
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.system.application.AdminAuthService
import com.sylvie.shop.system.application.AdminLoginRequest
import com.sylvie.shop.system.application.AdminManagementService
import com.sylvie.shop.system.application.AdminSaveRequest
import com.sylvie.shop.system.application.AdminStatusRequest
import com.sylvie.shop.system.application.ChangePasswordRequest
import com.sylvie.shop.system.application.DictItemSaveRequest
import com.sylvie.shop.system.application.DictService
import com.sylvie.shop.system.application.DictTypeSaveRequest
import com.sylvie.shop.system.application.FileService
import com.sylvie.shop.system.application.LogoutRequest
import com.sylvie.shop.system.application.MessageTemplateSaveRequest
import com.sylvie.shop.system.application.MessageTemplateService
import com.sylvie.shop.system.application.NotificationQueryService
import com.sylvie.shop.system.application.OperationLogFilter
import com.sylvie.shop.system.application.PresignRequest
import com.sylvie.shop.system.application.RefreshTokenRequest
import com.sylvie.shop.system.application.ResetPasswordRequest
import com.sylvie.shop.system.application.RolePermissionsRequest
import com.sylvie.shop.system.application.RoleSaveRequest
import com.sylvie.shop.system.application.SettingService
import com.sylvie.shop.system.application.SettingUpdateRequest
import com.sylvie.shop.system.application.TemplateTestRequest
import io.ktor.server.routing.Route

/** 后台认证：/api/admin/auth */
class AdminAuthApiModule(private val authService: AdminAuthService) : ApiModule {
    override val basePath: String = "/api/admin/auth"

    override fun Route.register() {
        publicPost("/login") {
            val req = body<AdminLoginRequest>()
            authService.login(req, clientIp(), userAgent())
        }
        publicPost("/refresh") {
            val req = body<RefreshTokenRequest>()
            authService.refresh(req, clientIp(), userAgent())
        }
        adminPost("/logout", permission = "", module = "认证", action = "退出登录") {
            authService.logout(body<LogoutRequest>())
            null
        }
        adminGet("/me", permission = "") {
            authService.me(adminPrincipal().adminId)
        }
        adminPut("/password", permission = "", module = "认证", action = "修改密码") {
            authService.changePassword(adminPrincipal().adminId, body<ChangePasswordRequest>())
            null
        }
    }
}

/** 后台系统管理：/api/admin */
class AdminSystemApiModule(
    private val authService: AdminAuthService,
    private val adminService: AdminManagementService,
    private val settingService: SettingService,
    private val dictService: DictService,
    private val templateService: MessageTemplateService,
) : ApiModule {
    override val basePath: String = "/api/admin"

    override fun Route.register() {
        registerAdmins()
        registerRoles()
        registerLogs()
        registerSettings()
        registerDicts()
        registerTemplates()
    }

    private fun Route.registerAdmins() {
        adminGet("/admins", "system:admin") {
            adminService.listAdmins(query("keyword"), queryInt("status"), queryPage())
        }
        adminGet("/admins/{id}", "system:admin") {
            adminService.getAdmin(longParam("id"))
        }
        adminPost("/admins", "system:admin", "系统管理", "新增管理员") {
            val req = body<AdminSaveRequest>()
            val created = adminService.createAdmin(req)
            opObjectId = created.id.toString()
            opSummary = "新增管理员 ${created.username}（${created.nickname}）"
            created
        }
        adminPut("/admins/{id}", "system:admin", "系统管理", "修改管理员") {
            val id = longParam("id")
            val updated = adminService.updateAdmin(id, body<AdminSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改管理员 ${updated.username}"
            updated
        }
        adminPut("/admins/{id}/status", "system:admin", "系统管理", "启停管理员") {
            val id = longParam("id")
            val req = body<AdminStatusRequest>()
            val updated = adminService.updateAdminStatus(id, req.status, adminPrincipal().adminId)
            opObjectId = id.toString()
            opSummary = "管理员 ${updated.username} 状态改为 ${if (req.status == 0) "启用" else "禁用"}"
            updated
        }
        adminPut("/admins/{id}/password", "system:admin", "系统管理", "重置管理员密码") {
            val id = longParam("id")
            adminService.resetPassword(id, body<ResetPasswordRequest>().password)
            opObjectId = id.toString()
            opSummary = "重置管理员密码"
            null
        }
        adminDelete("/admins/{id}", "system:admin", "系统管理", "删除管理员") {
            val id = longParam("id")
            adminService.deleteAdmin(id, adminPrincipal().adminId)
            opObjectId = id.toString()
            opSummary = "删除管理员 #$id"
            null
        }
    }

    private fun Route.registerRoles() {
        adminGet("/roles", "system:role") {
            adminService.listRoles()
        }
        adminPost("/roles", "system:role", "系统管理", "新增角色") {
            val created = adminService.createRole(body<RoleSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增角色 ${created.code}（${created.name}）"
            created
        }
        adminPut("/roles/{id}", "system:role", "系统管理", "修改角色") {
            val id = longParam("id")
            val updated = adminService.updateRole(id, body<RoleSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改角色 ${updated.code}（${updated.name}）"
            updated
        }
        adminPut("/roles/{id}/permissions", "system:role", "系统管理", "分配角色权限") {
            val id = longParam("id")
            val updated = adminService.setRolePermissions(id, body<RolePermissionsRequest>())
            opObjectId = id.toString()
            opSummary = "角色 ${updated.code} 权限数 ${updated.permissionIds.size}"
            updated
        }
        adminDelete("/roles/{id}", "system:role", "系统管理", "删除角色") {
            val id = longParam("id")
            adminService.deleteRole(id)
            opObjectId = id.toString()
            opSummary = "删除角色 #$id"
            null
        }
        adminGet("/permissions/tree", "system:role") {
            adminService.permissionTree()
        }
    }

    private fun Route.registerLogs() {
        adminGet("/logs", "system:log") {
            val filter = OperationLogFilter(
                adminId = queryLong("adminId"),
                module = query("module"),
                result = queryInt("result"),
                startDate = query("startDate"),
                endDate = query("endDate"),
                keyword = query("keyword"),
            )
            adminService.listLogs(filter, queryPage())
        }
    }

    private fun Route.registerSettings() {
        adminGet("/settings", "system:setting") {
            settingService.list()
        }
        adminPut("/settings", "system:setting", "系统管理", "修改系统参数") {
            val req = body<SettingUpdateRequest>()
            val result = settingService.batchUpdate(req)
            opSummary = "更新参数 ${req.items.size} 项: ${req.items.joinToString(",") { it.key }.take(200)}"
            result
        }
    }

    private fun Route.registerDicts() {
        adminGet("/dicts", "system:dict") { dictService.listTypes() }
        adminPost("/dicts", "system:dict", "系统管理", "新增字典类型") {
            val created = dictService.createType(body<DictTypeSaveRequest>())
            opObjectId = created.id.toString()
            created
        }
        adminPut("/dicts/{id}", "system:dict", "系统管理", "修改字典类型") {
            val id = longParam("id")
            val updated = dictService.updateType(id, body<DictTypeSaveRequest>())
            opObjectId = id.toString()
            updated
        }
        adminDelete("/dicts/{id}", "system:dict", "系统管理", "删除字典类型") {
            val id = longParam("id")
            dictService.deleteType(id)
            opObjectId = id.toString()
            null
        }
        adminGet("/dicts/{id}/items", "system:dict") {
            dictService.listItems(longParam("id"))
        }
        adminPost("/dicts/{id}/items", "system:dict", "系统管理", "新增字典项") {
            val typeId = longParam("id")
            val created = dictService.createItem(typeId, body<DictItemSaveRequest>())
            opObjectId = created.id.toString()
            created
        }
        adminPut("/dict-items/{id}", "system:dict", "系统管理", "修改字典项") {
            val id = longParam("id")
            val updated = dictService.updateItem(id, body<DictItemSaveRequest>())
            opObjectId = id.toString()
            updated
        }
        adminDelete("/dict-items/{id}", "system:dict", "系统管理", "删除字典项") {
            val id = longParam("id")
            dictService.deleteItem(id)
            opObjectId = id.toString()
            null
        }
    }

    private fun Route.registerTemplates() {
        adminGet("/message-templates", "system:template") { templateService.list() }
        adminPost("/message-templates", "system:template", "系统管理", "新增消息模板") {
            val created = templateService.create(body<MessageTemplateSaveRequest>())
            opObjectId = created.id.toString()
            created
        }
        adminPut("/message-templates/{id}", "system:template", "系统管理", "修改消息模板") {
            val id = longParam("id")
            val updated = templateService.update(id, body<MessageTemplateSaveRequest>())
            opObjectId = id.toString()
            updated
        }
        adminDelete("/message-templates/{id}", "system:template", "系统管理", "删除消息模板") {
            val id = longParam("id")
            templateService.delete(id)
            opObjectId = id.toString()
            null
        }
        adminPost("/message-templates/{id}/test", "system:template", "系统管理", "测试发送消息模板") {
            val id = longParam("id")
            templateService.testSend(id, body<TemplateTestRequest>())
        }
    }
}

/** 前台站内信：/api/portal/member */
class PortalMessageApiModule(private val notificationService: NotificationQueryService) : ApiModule {
    override val basePath: String = "/api/portal/member"

    override fun Route.register() {
        portalGet("/messages", auth = true) {
            notificationService.list(portalPrincipal().userId, queryInt("type"), queryPage())
        }
        portalGet("/messages/unread-count", auth = true) {
            mapOf("count" to notificationService.unreadCount(portalPrincipal().userId))
        }
        portalPost("/messages/{id}/read", auth = true) {
            notificationService.markRead(portalPrincipal().userId, longParam("id"))
            null
        }
        portalPost("/messages/read-all", auth = true) {
            notificationService.markAllRead(portalPrincipal().userId, queryInt("type"))
            null
        }
    }
}

/** 前台公开字典：/api/portal/dicts */
class PortalDictApiModule(private val dictService: DictService) : ApiModule {
    override val basePath: String = "/api/portal/dicts"

    override fun Route.register() {
        publicGet("/{code}") { dictService.publicItems(param("code")) }
    }
}

/** 管理后台上传预签名：/api/admin/files */
class AdminFileApiModule(private val fileService: FileService) : ApiModule {
    override val basePath: String = "/api/admin/files"

    override fun Route.register() {
        adminPost("/presign", permission = "", module = "文件", action = "申请上传") {
            fileService.presign(1, adminPrincipal().adminId, body<PresignRequest>())
        }
    }
}

/** 前台上传预签名：/api/portal/files */
class PortalFileApiModule(private val fileService: FileService) : ApiModule {
    override val basePath: String = "/api/portal/files"

    override fun Route.register() {
        portalPost("/presign", auth = true) {
            fileService.presign(0, portalPrincipal().userId, body<PresignRequest>())
        }
    }
}
