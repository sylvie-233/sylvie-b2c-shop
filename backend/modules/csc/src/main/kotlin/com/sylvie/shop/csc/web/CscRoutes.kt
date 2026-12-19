package com.sylvie.shop.csc.web

import com.sylvie.shop.csc.application.CannedReplySaveRequest
import com.sylvie.shop.csc.application.CscAdminService
import com.sylvie.shop.csc.application.CscPortalService
import com.sylvie.shop.csc.application.TicketAssignRequest
import com.sylvie.shop.csc.application.TicketCreateRequest
import com.sylvie.shop.csc.application.TicketReplyRequest
import com.sylvie.shop.csc.application.TicketStatusRequest
import com.sylvie.shop.platform.web.ApiCall
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminDelete
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.platform.web.publicGet
import io.ktor.server.routing.Route

private const val CSC_MODULE = "客服工单"

private fun ApiCall.queryFlag(name: String): Boolean =
    query(name)?.lowercase() in setOf("true", "1", "yes", "y", "on")

// 前台客服：/api/portal
class PortalCscApiModule(
    private val portalService: CscPortalService,
    private val adminService: CscAdminService,
) : ApiModule {
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        publicGet("/csc/config") {
            portalService.config()
        }
        portalGet("/tickets", auth = true) {
            portalService.listMyTickets(portalPrincipal().userId, queryPage())
        }
        portalPost("/tickets", auth = true) {
            portalService.createTicket(portalPrincipal().userId, body<TicketCreateRequest>())
        }
        portalGet("/tickets/{ticketNo}", auth = true) {
            portalService.getMyTicket(portalPrincipal().userId, param("ticketNo"))
        }
        portalPost("/tickets/{ticketNo}/replies", auth = true) {
            portalService.replyMyTicket(portalPrincipal().userId, param("ticketNo"), body<TicketReplyRequest>())
        }
        portalPost("/tickets/{ticketNo}/close", auth = true) {
            portalService.closeMyTicket(portalPrincipal().userId, param("ticketNo"))
        }
    }
}

// 后台客服工单：/api/admin
class AdminCscApiModule(
    private val service: CscAdminService,
    private val portalService: CscPortalService,
) : ApiModule {
    override val basePath: String = "/api/admin"

    override fun Route.register() {
        registerTickets()
        registerCannedReplies()
    }

    private fun Route.registerTickets() {
        adminGet("/tickets", "csc:ticket", CSC_MODULE) {
            service.listTickets(
                status = queryInt("status"),
                type = queryInt("type"),
                priority = queryInt("priority"),
                keyword = query("keyword"),
                overdueOnly = queryFlag("overdueOnly"),
                assigneeId = queryLong("assigneeId"),
                query = queryPage(),
            )
        }
        adminGet("/tickets/stats", "csc:ticket", CSC_MODULE) {
            service.stats()
        }
        adminGet("/tickets/assignees", "csc:ticket", CSC_MODULE) {
            service.listAssignees()
        }
        adminGet("/tickets/{ticketNo}", "csc:ticket", CSC_MODULE) {
            service.getTicket(param("ticketNo"))
        }
        adminPost("/tickets/{ticketNo}/assign", "csc:ticket_handle", CSC_MODULE, "分配工单") {
            val detail = service.assign(param("ticketNo"), body<TicketAssignRequest>())
            opObjectId = param("ticketNo")
            opSummary = "分配工单 ${param("ticketNo")} 给 ${detail.ticket.assigneeName}"
            detail
        }
        adminPost("/tickets/{ticketNo}/reply", "csc:ticket_handle", CSC_MODULE, "回复工单") {
            val admin = adminPrincipal()
            val adminName = admin.nickname.ifBlank { admin.username }
            val req = body<TicketReplyRequest>()
            val detail = service.reply(param("ticketNo"), req, admin.adminId, adminName)
            opObjectId = param("ticketNo")
            opSummary = if (req.internal) "添加工单内部备注 ${param("ticketNo")}" else "回复工单 ${param("ticketNo")}"
            detail
        }
        adminPost("/tickets/{ticketNo}/status", "csc:ticket_handle", CSC_MODULE, "变更工单状态") {
            val admin = adminPrincipal()
            val adminName = admin.nickname.ifBlank { admin.username }
            val req = body<TicketStatusRequest>()
            val detail = service.updateStatus(param("ticketNo"), req, admin.adminId, adminName)
            opObjectId = param("ticketNo")
            opSummary = "工单 ${param("ticketNo")} 状态变更为 ${detail.ticket.statusText}"
            detail
        }
    }

    private fun Route.registerCannedReplies() {
        adminGet("/canned-replies", "csc:canned", CSC_MODULE) {
            service.listCannedReplies(query("keyword"), query("category"), queryPage())
        }
        adminPost("/canned-replies", "csc:canned_manage", CSC_MODULE, "新增话术") {
            val created = service.createCannedReply(body<CannedReplySaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增话术 ${created.title}"
            created
        }
        adminPut("/canned-replies/{id}", "csc:canned_manage", CSC_MODULE, "修改话术") {
            val id = longParam("id")
            val updated = service.updateCannedReply(id, body<CannedReplySaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改话术 ${updated.title}"
            updated
        }
        adminDelete("/canned-replies/{id}", "csc:canned_manage", CSC_MODULE, "删除话术") {
            val id = longParam("id")
            service.deleteCannedReply(id)
            opObjectId = id.toString()
            opSummary = "删除话术 #$id"
            null
        }
    }
}
