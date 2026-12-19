package com.sylvie.shop.content.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

// 内容模块数据表（cms_*），字段名与类型严格对应 SCHEMA_TABLES.md / V1.0.9__cms_init_schema.sql；基础审计字段由 BaseTable 提供。
object CmsBannerTable : BaseTable("cms_banner") {
    val title = varchar("title", 128)
    val imageUrl = varchar("image_url", 512)
    val linkType = short("link_type")
    val linkValue = varchar("link_value", 255)
    val position = short("position")
    val sort = integer("sort")
    val startAt = datetime("start_at").nullable()
    val endAt = datetime("end_at").nullable()
    val status = short("status")
}

object CmsFloorTable : BaseTable("cms_floor") {
    val name = varchar("name", 64)
    val type = short("type")
    val sort = integer("sort")
    val configJson = text("config_json").nullable()
    val startAt = datetime("start_at").nullable()
    val endAt = datetime("end_at").nullable()
    val status = short("status")
}

object CmsTopicTable : BaseTable("cms_topic") {
    val code = varchar("code", 32)
    val title = varchar("title", 128)
    val coverUrl = varchar("cover_url", 512)
    val configJson = text("config_json").nullable()
    val shareTitle = varchar("share_title", 128)
    val shareDesc = varchar("share_desc", 255)
    val status = short("status")
    val publishedAt = datetime("published_at").nullable()
}

object CmsAnnouncementTable : BaseTable("cms_announcement") {
    val title = varchar("title", 128)
    val content = text("content").nullable()
    val isTop = short("is_top")
    val startAt = datetime("start_at").nullable()
    val endAt = datetime("end_at").nullable()
    val status = short("status")
}

object CmsArticleCategoryTable : BaseTable("cms_article_category") {
    val name = varchar("name", 64)
    val sort = integer("sort")
    val status = short("status")
}

object CmsArticleTable : BaseTable("cms_article") {
    val categoryId = long("category_id")
    val title = varchar("title", 128)
    val content = text("content").nullable()
    val coverUrl = varchar("cover_url", 512)
    val sort = integer("sort")
    val status = short("status")
    val viewCount = integer("view_count")
    val publishedAt = datetime("published_at").nullable()
}
