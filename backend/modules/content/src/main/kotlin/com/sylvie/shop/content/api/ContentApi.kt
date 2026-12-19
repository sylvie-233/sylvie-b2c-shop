package com.sylvie.shop.content.api

import java.time.LocalDateTime

data class FloorView(
    val id: Long,
    val name: String,
    val type: Int,            // 0轮播Banner 1金刚区 2专题区 3商品瀑布 4公告条
    val sort: Int,
    val configJson: String,   // 楼层配置（轮播 position / 金刚区 items / 商品瀑布 productIds 等）
    val startAt: LocalDateTime?,
    val endAt: LocalDateTime?,
)

data class BannerView(
    val id: Long,
    val title: String,
    val imageUrl: String,
    val linkType: Int,        // 0无 1商品 2类目 3专题 4H5链接
    val linkValue: String,
    val position: Int,        // 0首页轮播 1类目页 2活动页
    val sort: Int,
)

data class TopicView(
    val id: Long,
    val code: String,
    val title: String,
    val coverUrl: String,
    val configJson: String,
    val shareTitle: String,
    val shareDesc: String,
)

data class AnnouncementView(
    val id: Long,
    val title: String,
    val content: String,
    val isTop: Boolean,
    val startAt: LocalDateTime?,
    val endAt: LocalDateTime?,
)

/** 内容模块对外查询端口（app 层聚合首页/专题时使用）。 */
interface ContentQuery {
    fun listActiveFloors(): List<FloorView>
    fun listActiveBanners(position: Int): List<BannerView>
    fun getTopicByCode(code: String): TopicView?
    fun listActiveAnnouncements(limit: Int = 5): List<AnnouncementView>
    fun getAnnouncement(id: Long): AnnouncementView?
}
