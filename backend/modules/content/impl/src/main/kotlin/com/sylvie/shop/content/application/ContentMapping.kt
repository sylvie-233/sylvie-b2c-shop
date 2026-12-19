package com.sylvie.shop.content.application

import com.sylvie.shop.content.infrastructure.CmsAnnouncementTable
import com.sylvie.shop.content.infrastructure.CmsArticleCategoryTable
import com.sylvie.shop.content.infrastructure.CmsArticleTable
import com.sylvie.shop.content.infrastructure.CmsBannerTable
import com.sylvie.shop.content.infrastructure.CmsFloorTable
import com.sylvie.shop.content.infrastructure.CmsTopicTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.notDeleted
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import org.jetbrains.exposed.v1.core.*
import java.time.LocalDateTime

internal const val MAX_ENABLED_FLOORS = 12
private const val DEFAULT_ANNOUNCEMENT_LIMIT = 5
private const val MAX_ANNOUNCEMENT_LIMIT = 100
private const val ARTICLE_SUMMARY_LENGTH = 80

private val TOPIC_CODE_REGEX = Regex("^[a-z0-9-]{2,32}$")
private val HTML_TAG_REGEX = Regex("<[^>]*>", RegexOption.DOT_MATCHES_ALL)

// ==================== 校验助手 ====================

internal fun requireText(value: String?, field: String, label: String, maxLength: Int, required: Boolean = true): String {
    val text = value?.trim().orEmpty()
    if (required && text.isEmpty()) paramError("${label}不能为空", field)
    if (text.length > maxLength) paramError("${label}长度不能超过 $maxLength", field)
    return text
}

internal fun normalizedStatus(value: Int, field: String = "status"): Short {
    if (value != 0 && value != 1) paramError("状态取值只能为 0 或 1", field)
    return value.toShort()
}

internal fun parseOptionalTime(raw: String?, field: String): LocalDateTime? {
    if (raw.isNullOrBlank()) return null
    return try {
        TimeUtils.parseIso(raw)
    } catch (e: Exception) {
        paramError("$field 时间格式不正确", field)
    }
}

internal fun validateTimeRange(startAt: LocalDateTime?, endAt: LocalDateTime?) {
    if (startAt != null && endAt != null && !startAt.isBefore(endAt)) {
        paramError("开始时间必须早于结束时间", "endAt")
    }
}

internal fun validateTopicCode(raw: String?): String {
    val code = raw?.trim().orEmpty()
    if (!TOPIC_CODE_REGEX.matches(code)) {
        paramError("专题编码只能包含小写字母、数字和连字符，长度 2-32", "code")
    }
    return code
}

private fun parseJsonObject(raw: String?, field: String = "configJson"): Pair<String, JsonObject> {
    val text = raw?.trim().orEmpty()
    if (text.isEmpty()) paramError("$field 不能为空", field)
    val element = try {
        Json.parseToJsonElement(text)
    } catch (e: Exception) {
        paramError("$field 必须为合法 JSON 对象", field)
    }
    if (element !is JsonObject) paramError("$field 必须为合法 JSON 对象", field)
    return text to element
}

internal fun validateFloorConfig(raw: String?): String = parseJsonObject(raw).first

internal fun validateTopicConfig(raw: String?): String {
    val (text, obj) = parseJsonObject(raw)
    val floors = obj["floors"]
    if (floors != null && floors !is JsonArray) {
        paramError("configJson.floors 必须为数组", "configJson")
    }
    return text
}

internal fun isDuplicateKeyException(error: Throwable): Boolean {
    var current: Throwable? = error
    var depth = 0
    while (current != null && depth < 12) {
        if (current is java.sql.SQLIntegrityConstraintViolationException) return true
        val message = current.message.orEmpty()
        if (message.contains("Duplicate entry", ignoreCase = true) || message.contains("uk_topic_code", ignoreCase = true)) {
            return true
        }
        current = current.cause
        depth += 1
    }
    return false
}

// ==================== 通用条件 / 摘要 ====================

internal fun activeAnnouncementCondition(now: LocalDateTime): Op<Boolean> =
    (CmsAnnouncementTable.status eq 1.toShort()) and
        CmsAnnouncementTable.notDeleted() and
        (CmsAnnouncementTable.startAt.isNull() or (CmsAnnouncementTable.startAt lessEq now)) and
        (CmsAnnouncementTable.endAt.isNull() or (CmsAnnouncementTable.endAt greaterEq now))

internal fun safeAnnouncementLimit(raw: Int?): Int = when {
    raw == null || raw <= 0 -> DEFAULT_ANNOUNCEMENT_LIMIT
    raw > MAX_ANNOUNCEMENT_LIMIT -> MAX_ANNOUNCEMENT_LIMIT
    else -> raw
}

internal fun articleSummary(html: String?): String {
    val plain = html.orEmpty()
        .replace(HTML_TAG_REGEX, "")
        .trim()
    return plain.take(ARTICLE_SUMMARY_LENGTH)
}

// ==================== ResultRow 映射 ====================

internal fun ResultRow.toFloorDto(): FloorDto = FloorDto(
    id = this[CmsFloorTable.id],
    name = this[CmsFloorTable.name],
    type = this[CmsFloorTable.type].toInt(),
    sort = this[CmsFloorTable.sort],
    configJson = this[CmsFloorTable.configJson] ?: "",
    startAt = TimeUtils.formatIso(this[CmsFloorTable.startAt]),
    endAt = TimeUtils.formatIso(this[CmsFloorTable.endAt]),
    status = this[CmsFloorTable.status].toInt(),
    createdAt = TimeUtils.formatIso(this[CmsFloorTable.createdAt]) ?: "",
)

internal fun ResultRow.toBannerDto(): BannerDto = BannerDto(
    id = this[CmsBannerTable.id],
    title = this[CmsBannerTable.title],
    imageUrl = this[CmsBannerTable.imageUrl],
    linkType = this[CmsBannerTable.linkType].toInt(),
    linkValue = this[CmsBannerTable.linkValue],
    position = this[CmsBannerTable.position].toInt(),
    sort = this[CmsBannerTable.sort],
    startAt = TimeUtils.formatIso(this[CmsBannerTable.startAt]),
    endAt = TimeUtils.formatIso(this[CmsBannerTable.endAt]),
    status = this[CmsBannerTable.status].toInt(),
    createdAt = TimeUtils.formatIso(this[CmsBannerTable.createdAt]) ?: "",
)

internal fun ResultRow.toTopicDto(): TopicDto = TopicDto(
    id = this[CmsTopicTable.id],
    code = this[CmsTopicTable.code],
    title = this[CmsTopicTable.title],
    coverUrl = this[CmsTopicTable.coverUrl],
    configJson = this[CmsTopicTable.configJson] ?: "",
    shareTitle = this[CmsTopicTable.shareTitle],
    shareDesc = this[CmsTopicTable.shareDesc],
    status = this[CmsTopicTable.status].toInt(),
    publishedAt = TimeUtils.formatIso(this[CmsTopicTable.publishedAt]),
    createdAt = TimeUtils.formatIso(this[CmsTopicTable.createdAt]) ?: "",
)

internal fun ResultRow.toAnnouncementDto(): AnnouncementDto = AnnouncementDto(
    id = this[CmsAnnouncementTable.id],
    title = this[CmsAnnouncementTable.title],
    content = this[CmsAnnouncementTable.content] ?: "",
    isTop = this[CmsAnnouncementTable.isTop] == 1.toShort(),
    startAt = TimeUtils.formatIso(this[CmsAnnouncementTable.startAt]),
    endAt = TimeUtils.formatIso(this[CmsAnnouncementTable.endAt]),
    status = this[CmsAnnouncementTable.status].toInt(),
    createdAt = TimeUtils.formatIso(this[CmsAnnouncementTable.createdAt]) ?: "",
)

internal fun ResultRow.toArticleCategoryDto(articleCount: Int): ArticleCategoryDto = ArticleCategoryDto(
    id = this[CmsArticleCategoryTable.id],
    name = this[CmsArticleCategoryTable.name],
    sort = this[CmsArticleCategoryTable.sort],
    status = this[CmsArticleCategoryTable.status].toInt(),
    articleCount = articleCount,
)

internal fun ResultRow.toArticleAdminDto(categoryName: String): ArticleAdminDto = ArticleAdminDto(
    id = this[CmsArticleTable.id],
    categoryId = this[CmsArticleTable.categoryId],
    categoryName = categoryName,
    title = this[CmsArticleTable.title],
    content = this[CmsArticleTable.content] ?: "",
    coverUrl = this[CmsArticleTable.coverUrl],
    sort = this[CmsArticleTable.sort],
    status = this[CmsArticleTable.status].toInt(),
    viewCount = this[CmsArticleTable.viewCount],
    publishedAt = TimeUtils.formatIso(this[CmsArticleTable.publishedAt]),
    createdAt = TimeUtils.formatIso(this[CmsArticleTable.createdAt]) ?: "",
)

internal fun ResultRow.toArticleListDto(categoryName: String): ArticleListDto = ArticleListDto(
    id = this[CmsArticleTable.id],
    categoryId = this[CmsArticleTable.categoryId],
    categoryName = categoryName,
    title = this[CmsArticleTable.title],
    summary = articleSummary(this[CmsArticleTable.content]),
    coverUrl = this[CmsArticleTable.coverUrl],
    viewCount = this[CmsArticleTable.viewCount],
    publishedAt = TimeUtils.formatIso(this[CmsArticleTable.publishedAt]),
)

internal fun ResultRow.toArticleDetailDto(categoryName: String): ArticleDetailDto = ArticleDetailDto(
    id = this[CmsArticleTable.id],
    categoryId = this[CmsArticleTable.categoryId],
    categoryName = categoryName,
    title = this[CmsArticleTable.title],
    content = this[CmsArticleTable.content] ?: "",
    coverUrl = this[CmsArticleTable.coverUrl],
    viewCount = this[CmsArticleTable.viewCount],
    publishedAt = TimeUtils.formatIso(this[CmsArticleTable.publishedAt]),
)
