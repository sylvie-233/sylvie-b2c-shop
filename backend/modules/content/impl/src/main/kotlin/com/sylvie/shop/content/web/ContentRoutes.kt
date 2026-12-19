package com.sylvie.shop.content.web

import com.sylvie.shop.content.application.AnnouncementSaveRequest
import com.sylvie.shop.content.application.ArticleCategorySaveRequest
import com.sylvie.shop.content.application.ArticleSaveRequest
import com.sylvie.shop.content.application.BannerSaveRequest
import com.sylvie.shop.content.application.ContentAdminService
import com.sylvie.shop.content.application.ContentPortalService
import com.sylvie.shop.content.application.FloorSaveRequest
import com.sylvie.shop.content.application.FloorSortRequest
import com.sylvie.shop.content.application.TopicSaveRequest
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminDelete
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.publicGet
import io.ktor.server.routing.Route

private const val CONTENT_MODULE = "内容管理"

// 内容管理后台路由：/api/admin
class AdminContentApiModule(private val service: ContentAdminService) : ApiModule {
    override val basePath: String = "/api/admin"

    override fun Route.register() {
        registerFloors()
        registerBanners()
        registerTopics()
        registerAnnouncements()
        registerHelp()
    }

    private fun Route.registerFloors() {
        adminGet("/floors", "content:floor", CONTENT_MODULE) {
            service.listFloors()
        }
        adminPost("/floors", "content:floor", CONTENT_MODULE, "新增楼层") {
            val created = service.createFloor(body<FloorSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增楼层 ${created.name}"
            created
        }
        adminPut("/floors/sort", "content:floor", CONTENT_MODULE, "楼层排序") {
            val req = body<FloorSortRequest>()
            service.sortFloors(req)
            opSummary = "调整楼层排序，共 ${req.ids.size} 个"
            null
        }
        adminPut("/floors/{id}", "content:floor", CONTENT_MODULE, "修改楼层") {
            val id = longParam("id")
            val updated = service.updateFloor(id, body<FloorSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改楼层 ${updated.name}"
            updated
        }
        adminDelete("/floors/{id}", "content:floor", CONTENT_MODULE, "删除楼层") {
            val id = longParam("id")
            service.deleteFloor(id)
            opObjectId = id.toString()
            opSummary = "删除楼层 #$id"
            null
        }
    }

    private fun Route.registerBanners() {
        adminGet("/banners", "content:banner", CONTENT_MODULE) {
            service.listBanners(
                position = queryInt("position"),
                status = queryInt("status"),
                keyword = query("keyword"),
                query = queryPage(),
            )
        }
        adminPost("/banners", "content:banner", CONTENT_MODULE, "新增Banner") {
            val created = service.createBanner(body<BannerSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增Banner ${created.title}"
            created
        }
        adminPut("/banners/{id}", "content:banner", CONTENT_MODULE, "修改Banner") {
            val id = longParam("id")
            val updated = service.updateBanner(id, body<BannerSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改Banner ${updated.title}"
            updated
        }
        adminDelete("/banners/{id}", "content:banner", CONTENT_MODULE, "删除Banner") {
            val id = longParam("id")
            service.deleteBanner(id)
            opObjectId = id.toString()
            opSummary = "删除Banner #$id"
            null
        }
    }

    private fun Route.registerTopics() {
        adminGet("/topics", "content:topic", CONTENT_MODULE) {
            service.listTopics(query("keyword"), queryInt("status"), queryPage())
        }
        adminGet("/topics/{id}", "content:topic", CONTENT_MODULE) {
            service.getTopic(longParam("id"))
        }
        adminPost("/topics", "content:topic", CONTENT_MODULE, "新增专题") {
            val created = service.createTopic(body<TopicSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增专题 ${created.code}（${created.title}）"
            created
        }
        adminPut("/topics/{id}", "content:topic", CONTENT_MODULE, "修改专题") {
            val id = longParam("id")
            val updated = service.updateTopic(id, body<TopicSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改专题 ${updated.code}（${updated.title}）"
            updated
        }
        adminDelete("/topics/{id}", "content:topic", CONTENT_MODULE, "删除专题") {
            val id = longParam("id")
            service.deleteTopic(id)
            opObjectId = id.toString()
            opSummary = "删除专题 #$id"
            null
        }
        adminPost("/topics/{id}/copy", "content:topic", CONTENT_MODULE, "复制专题") {
            val id = longParam("id")
            val copied = service.copyTopic(id)
            opObjectId = copied.id.toString()
            opSummary = "复制专题 ${copied.code}（${copied.title}）"
            copied
        }
    }

    private fun Route.registerAnnouncements() {
        adminGet("/announcements", "content:announcement", CONTENT_MODULE) {
            service.listAnnouncements(query("keyword"), queryInt("status"), queryPage())
        }
        adminPost("/announcements", "content:announcement", CONTENT_MODULE, "新增公告") {
            val created = service.createAnnouncement(body<AnnouncementSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增公告 ${created.title}"
            created
        }
        adminPut("/announcements/{id}", "content:announcement", CONTENT_MODULE, "修改公告") {
            val id = longParam("id")
            val updated = service.updateAnnouncement(id, body<AnnouncementSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改公告 ${updated.title}"
            updated
        }
        adminDelete("/announcements/{id}", "content:announcement", CONTENT_MODULE, "删除公告") {
            val id = longParam("id")
            service.deleteAnnouncement(id)
            opObjectId = id.toString()
            opSummary = "删除公告 #$id"
            null
        }
    }

    private fun Route.registerHelp() {
        adminGet("/help/categories", "content:help", CONTENT_MODULE) {
            service.listHelpCategories()
        }
        adminPost("/help/categories", "content:help", CONTENT_MODULE, "新增帮助分类") {
            val created = service.createHelpCategory(body<ArticleCategorySaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增帮助分类 ${created.name}"
            created
        }
        adminPut("/help/categories/{id}", "content:help", CONTENT_MODULE, "修改帮助分类") {
            val id = longParam("id")
            val updated = service.updateHelpCategory(id, body<ArticleCategorySaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改帮助分类 ${updated.name}"
            updated
        }
        adminDelete("/help/categories/{id}", "content:help", CONTENT_MODULE, "删除帮助分类") {
            val id = longParam("id")
            service.deleteHelpCategory(id)
            opObjectId = id.toString()
            opSummary = "删除帮助分类 #$id"
            null
        }
        adminGet("/help/articles", "content:help", CONTENT_MODULE) {
            service.listHelpArticles(
                categoryId = queryLong("categoryId"),
                keyword = query("keyword"),
                status = queryInt("status"),
                query = queryPage(),
            )
        }
        adminGet("/help/articles/{id}", "content:help", CONTENT_MODULE) {
            service.getHelpArticle(longParam("id"))
        }
        adminPost("/help/articles", "content:help", CONTENT_MODULE, "新增帮助文章") {
            val created = service.createHelpArticle(body<ArticleSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增帮助文章 ${created.title}"
            created
        }
        adminPut("/help/articles/{id}", "content:help", CONTENT_MODULE, "修改帮助文章") {
            val id = longParam("id")
            val updated = service.updateHelpArticle(id, body<ArticleSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改帮助文章 ${updated.title}"
            updated
        }
        adminDelete("/help/articles/{id}", "content:help", CONTENT_MODULE, "删除帮助文章") {
            val id = longParam("id")
            service.deleteHelpArticle(id)
            opObjectId = id.toString()
            opSummary = "删除帮助文章 #$id"
            null
        }
    }
}

// 前台内容路由：/api/portal（公开）
class PortalContentApiModule(private val service: ContentPortalService) : ApiModule {
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        publicGet("/announcements") {
            service.listAnnouncements(queryInt("limit"))
        }
        publicGet("/announcements/{id}") {
            service.getAnnouncement(longParam("id"))
        }
        publicGet("/help/categories") {
            service.listHelpCategories()
        }
        publicGet("/help/articles") {
            service.listHelpArticles(
                categoryId = queryLong("categoryId"),
                keyword = query("keyword"),
                query = queryPage(),
            )
        }
        publicGet("/help/articles/{id}") {
            service.getHelpArticle(longParam("id"))
        }
    }
}
