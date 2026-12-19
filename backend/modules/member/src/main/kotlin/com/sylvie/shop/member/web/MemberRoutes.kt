package com.sylvie.shop.member.web

import com.sylvie.shop.member.application.AddressSaveRequest
import com.sylvie.shop.member.application.ChangeMobileRequest
import com.sylvie.shop.member.application.ChangePasswordRequest
import com.sylvie.shop.member.application.FootprintRequest
import com.sylvie.shop.member.application.LogoutRequest
import com.sylvie.shop.member.application.MemberAdminService
import com.sylvie.shop.member.application.MemberAddressService
import com.sylvie.shop.member.MemberAuthService
import com.sylvie.shop.member.application.MemberLoginRequest
import com.sylvie.shop.member.application.MemberPointsRequest
import com.sylvie.shop.member.application.MemberProfileService
import com.sylvie.shop.member.application.MemberRegisterRequest
import com.sylvie.shop.member.application.MemberStatusRequest
import com.sylvie.shop.member.application.MemberTagSaveRequest
import com.sylvie.shop.member.application.MemberTagService
import com.sylvie.shop.member.application.MemberTagsAssignRequest
import com.sylvie.shop.member.application.RefreshTokenRequest
import com.sylvie.shop.member.application.SmsCodeRequest
import com.sylvie.shop.member.application.UpdateProfileRequest
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminDelete
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.portalDelete
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.platform.web.portalPut
import com.sylvie.shop.platform.web.publicPost
import io.ktor.server.routing.Route

// 前台认证：/api/portal/auth
class PortalAuthApiModule(private val authService: MemberAuthService) : ApiModule {
    override val basePath: String = "/api/portal/auth"

    override fun Route.register() {
        publicPost("/sms-code") {
            authService.sendSmsCode(body<SmsCodeRequest>())
        }
        publicPost("/login") {
            authService.login(body<MemberLoginRequest>(), clientIp(), userAgent())
        }
        publicPost("/register") {
            authService.register(body<MemberRegisterRequest>(), clientIp(), userAgent())
        }
        publicPost("/refresh") {
            authService.refresh(body<RefreshTokenRequest>(), clientIp(), userAgent())
        }
        portalPost("/logout", auth = true) {
            authService.logout(body<LogoutRequest>())
            null
        }
        portalGet("/me", auth = true) {
            authService.me(portalPrincipal().userId)
        }
    }
}

// 前台会员中心：/api/portal/member
class PortalMemberApiModule(
    private val profileService: MemberProfileService,
    private val addressService: MemberAddressService,
) : ApiModule {
    override val basePath: String = "/api/portal/member"

    override fun Route.register() {
        portalGet("/profile", auth = true) {
            profileService.profile(portalPrincipal().userId)
        }
        portalPut("/profile", auth = true) {
            profileService.updateProfile(portalPrincipal().userId, body<UpdateProfileRequest>())
        }
        portalPut("/password", auth = true) {
            profileService.changePassword(portalPrincipal().userId, body<ChangePasswordRequest>())
            null
        }
        portalPost("/mobile/change", auth = true) {
            profileService.changeMobile(portalPrincipal().userId, body<ChangeMobileRequest>())
        }
        portalPost("/cancel", auth = true) {
            profileService.cancelAccount(portalPrincipal().userId)
            null
        }

        portalGet("/addresses", auth = true) {
            addressService.list(portalPrincipal().userId)
        }
        portalPost("/addresses", auth = true) {
            addressService.create(portalPrincipal().userId, body<AddressSaveRequest>())
        }
        portalPut("/addresses/{id}", auth = true) {
            addressService.update(portalPrincipal().userId, longParam("id"), body<AddressSaveRequest>())
        }
        portalDelete("/addresses/{id}", auth = true) {
            addressService.delete(portalPrincipal().userId, longParam("id"))
            null
        }
        portalPut("/addresses/{id}/default", auth = true) {
            addressService.setDefault(portalPrincipal().userId, longParam("id"))
        }

        portalGet("/points", auth = true) {
            profileService.points(portalPrincipal().userId, queryInt("type"), queryPage())
        }

        portalGet("/favorites", auth = true) {
            profileService.favorites(portalPrincipal().userId, queryPage())
        }
        portalPost("/favorites/{productId}", auth = true) {
            profileService.addFavorite(portalPrincipal().userId, longParam("productId"))
        }
        portalDelete("/favorites/{productId}", auth = true) {
            profileService.removeFavorite(portalPrincipal().userId, longParam("productId"))
            null
        }

        portalPost("/footprints", auth = true) {
            profileService.recordFootprint(portalPrincipal().userId, body<FootprintRequest>().productId)
            null
        }
        portalGet("/footprints", auth = true) {
            profileService.footprints(portalPrincipal().userId, queryPage())
        }
        portalDelete("/footprints", auth = true) {
            profileService.clearFootprints(portalPrincipal().userId)
            null
        }
        portalDelete("/footprints/{productId}", auth = true) {
            profileService.removeFootprint(portalPrincipal().userId, longParam("productId"))
            null
        }
    }
}

// 后台会员管理：/api/admin/members
class AdminMemberApiModule(
    private val adminService: MemberAdminService,
    private val tagService: MemberTagService,
) : ApiModule {
    override val basePath: String = "/api/admin"

    override fun Route.register() {
        adminGet("/members", "member:view", "会员管理") {
            adminService.listMembers(
                keyword = query("keyword"),
                status = queryInt("status"),
                startDate = query("startDate"),
                endDate = query("endDate"),
                tagId = queryLong("tagId"),
                query = queryPage(),
            )
        }
        adminGet("/members/{id}", "member:view", "会员管理") {
            adminService.getMemberDetail(longParam("id"))
        }
        adminPut("/members/{id}/status", "member:manage", "会员管理", "调整会员状态") {
            val memberId = longParam("id")
            val req = body<MemberStatusRequest>()
            val updated = adminService.updateStatus(memberId, req.status, req.reason)
            opObjectId = memberId.toString()
            opSummary = "调整会员 #$memberId 状态为${if (req.status == 1) "禁用/黑名单" else "正常"}"
            updated
        }
        adminPost("/members/{id}/points", "member:points", "会员管理", "调整会员积分") {
            val memberId = longParam("id")
            val req = body<MemberPointsRequest>()
            val updated = adminService.adjustPoints(memberId, req)
            opObjectId = memberId.toString()
            opSummary = "调整会员 #$memberId 积分 ${req.changeQty}，原因：${req.reason.trim().take(100)}"
            updated
        }
        adminGet("/members/{id}/point-logs", "member:view", "会员管理") {
            adminService.listPointLogs(longParam("id"), queryPage())
        }
        adminPut("/members/{id}/tags", "member:manage", "会员管理", "调整会员标签") {
            val memberId = longParam("id")
            val req = body<MemberTagsAssignRequest>()
            val tags = tagService.assignMemberTags(memberId, req.tagIds)
            opObjectId = memberId.toString()
            opSummary = "调整会员 #$memberId 标签为：${tags.joinToString("、") { it.name }.ifEmpty { "无" }}"
            adminService.getMemberDetail(memberId).profile
        }
        adminGet("/member-tags", "member:view", "会员管理") {
            tagService.listTags()
        }
        adminPost("/member-tags", "member:manage", "会员管理", "新增会员标签") {
            val created = tagService.createTag(body<MemberTagSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增会员标签 ${created.name}"
            created
        }
        adminPut("/member-tags/{id}", "member:manage", "会员管理", "修改会员标签") {
            val id = longParam("id")
            val updated = tagService.updateTag(id, body<MemberTagSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改会员标签 ${updated.name}"
            updated
        }
        adminDelete("/member-tags/{id}", "member:manage", "会员管理", "删除会员标签") {
            val id = longParam("id")
            tagService.deleteTag(id)
            opObjectId = id.toString()
            opSummary = "删除会员标签 #$id"
            null
        }
    }
}
