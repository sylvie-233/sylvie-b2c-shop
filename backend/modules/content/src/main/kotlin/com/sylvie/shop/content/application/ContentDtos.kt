package com.sylvie.shop.content.application

import kotlinx.serialization.Serializable

// ==================== 首页楼层 ====================

@Serializable
data class FloorDto(
    val id: Long = 0,
    val name: String = "",
    val type: Int = 0,
    val sort: Int = 0,
    val configJson: String = "",
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class FloorSaveRequest(
    val name: String = "",
    val type: Int = 0,
    val sort: Int = 0,
    val configJson: String = "",
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int = 0,
)

@Serializable
data class FloorSortRequest(
    val ids: List<Long> = emptyList(),
)

// ==================== Banner ====================

@Serializable
data class BannerDto(
    val id: Long = 0,
    val title: String = "",
    val imageUrl: String = "",
    val linkType: Int = 0,
    val linkValue: String = "",
    val position: Int = 0,
    val sort: Int = 0,
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class BannerSaveRequest(
    val title: String = "",
    val imageUrl: String = "",
    val linkType: Int = 0,
    val linkValue: String = "",
    val position: Int = 0,
    val sort: Int = 0,
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int = 0,
)

// ==================== 专题 ====================

@Serializable
data class TopicDto(
    val id: Long = 0,
    val code: String = "",
    val title: String = "",
    val coverUrl: String = "",
    val configJson: String = "",
    val shareTitle: String = "",
    val shareDesc: String = "",
    val status: Int = 0,
    val publishedAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class TopicSaveRequest(
    val code: String = "",
    val title: String = "",
    val coverUrl: String = "",
    val configJson: String = "",
    val shareTitle: String = "",
    val shareDesc: String = "",
    val status: Int = 0,
)

// ==================== 公告 ====================

@Serializable
data class AnnouncementDto(
    val id: Long = 0,
    val title: String = "",
    val content: String = "",
    val isTop: Boolean = false,
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class AnnouncementSaveRequest(
    val title: String = "",
    val content: String = "",
    val isTop: Boolean = false,
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int = 0,
)

// ==================== 帮助中心 ====================

@Serializable
data class ArticleCategoryDto(
    val id: Long = 0,
    val name: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val articleCount: Int = 0,
)

@Serializable
data class ArticleCategorySaveRequest(
    val name: String = "",
    val sort: Int = 0,
    val status: Int = 0,
)

@Serializable
data class ArticleAdminDto(
    val id: Long = 0,
    val categoryId: Long = 0,
    val categoryName: String = "",
    val title: String = "",
    val content: String = "",
    val coverUrl: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val viewCount: Int = 0,
    val publishedAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class ArticleSaveRequest(
    val categoryId: Long = 0,
    val title: String = "",
    val content: String = "",
    val coverUrl: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val publishedAt: String? = null,
)

@Serializable
data class ArticleListDto(
    val id: Long = 0,
    val categoryId: Long = 0,
    val categoryName: String = "",
    val title: String = "",
    val summary: String = "",
    val coverUrl: String = "",
    val viewCount: Int = 0,
    val publishedAt: String? = null,
)

@Serializable
data class ArticleDetailDto(
    val id: Long = 0,
    val categoryId: Long = 0,
    val categoryName: String = "",
    val title: String = "",
    val content: String = "",
    val coverUrl: String = "",
    val viewCount: Int = 0,
    val publishedAt: String? = null,
)
