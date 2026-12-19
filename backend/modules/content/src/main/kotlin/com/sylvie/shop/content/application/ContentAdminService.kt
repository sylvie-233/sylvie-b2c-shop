package com.sylvie.shop.content.application

import com.sylvie.shop.content.infrastructure.CmsAnnouncementTable
import com.sylvie.shop.content.infrastructure.CmsArticleCategoryTable
import com.sylvie.shop.content.infrastructure.CmsArticleTable
import com.sylvie.shop.content.infrastructure.CmsBannerTable
import com.sylvie.shop.content.infrastructure.CmsFloorTable
import com.sylvie.shop.content.infrastructure.CmsTopicTable
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.softDeleteWhere
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

// 内容管理后台服务：楼层 / Banner / 专题 / 公告 / 帮助中心。
class ContentAdminService(private val cache: CacheClient? = null) {

    private fun evictHomeCache() {
        runCatching { cache?.delete(CacheKeys.homeFloors()) }
    }

    private suspend fun <T> mapTopicDuplicate(block: suspend () -> T): T {
        try {
            return block()
        } catch (e: BizException) {
            throw e
        } catch (e: Exception) {
            if (isDuplicateKeyException(e)) bizError(ErrorCodes.CONFLICT, "专题编码已存在")
            throw e
        }
    }

    // ==================== 首页楼层 ====================

    suspend fun listFloors(): List<FloorDto> = dbQuery {
        CmsFloorTable.selectAll()
            .where { CmsFloorTable.notDeleted() }
            .orderBy(CmsFloorTable.sort to SortOrder.ASC, CmsFloorTable.id to SortOrder.ASC)
            .map { it.toFloorDto() }
    }

    suspend fun createFloor(req: FloorSaveRequest): FloorDto {
        val input = validateFloor(req)
        val created = dbTx {
            validateEnabledFloorLimit(input.status, excludeId = null)
            val newId = CmsFloorTable.insertAudited {
                it[CmsFloorTable.name] = input.name
                it[CmsFloorTable.type] = input.type.toShort()
                it[CmsFloorTable.sort] = input.sort
                it[CmsFloorTable.configJson] = input.configJson
                it[CmsFloorTable.startAt] = input.startAt
                it[CmsFloorTable.endAt] = input.endAt
                it[CmsFloorTable.status] = input.status
            } get CmsFloorTable.id
            selectFloor(newId).toFloorDto()
        }
        evictHomeCache()
        return created
    }

    suspend fun updateFloor(id: Long, req: FloorSaveRequest): FloorDto {
        val input = validateFloor(req)
        val updated = dbTx {
            if (!floorExists(id)) bizError(ErrorCodes.NOT_FOUND, "楼层不存在")
            validateEnabledFloorLimit(input.status, excludeId = id)
            val rows = CmsFloorTable.updateAudited({ (CmsFloorTable.id eq id) and CmsFloorTable.notDeleted() }) {
                it[CmsFloorTable.name] = input.name
                it[CmsFloorTable.type] = input.type.toShort()
                it[CmsFloorTable.sort] = input.sort
                it[CmsFloorTable.configJson] = input.configJson
                it[CmsFloorTable.startAt] = input.startAt
                it[CmsFloorTable.endAt] = input.endAt
                it[CmsFloorTable.status] = input.status
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "楼层不存在")
            selectFloor(id).toFloorDto()
        }
        evictHomeCache()
        return updated
    }

    suspend fun deleteFloor(id: Long) {
        val rows = dbTx {
            CmsFloorTable.softDeleteWhere { (CmsFloorTable.id eq id) and CmsFloorTable.notDeleted() }
        }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "楼层不存在")
        evictHomeCache()
    }

    suspend fun sortFloors(req: FloorSortRequest) {
        val orderedIds = req.ids.distinct()
        dbTx {
            if (orderedIds.isEmpty()) return@dbTx
            val existingIds = CmsFloorTable.selectAll()
                .where { (CmsFloorTable.id inList orderedIds) and CmsFloorTable.notDeleted() }
                .map { it[CmsFloorTable.id] }
                .toSet()
            var position = 0
            orderedIds.forEach { floorId ->
                if (floorId in existingIds) {
                    position += 1
                    CmsFloorTable.updateAudited({ (CmsFloorTable.id eq floorId) and CmsFloorTable.notDeleted() }) {
                        it[CmsFloorTable.sort] = position
                    }
                }
            }
        }
        evictHomeCache()
    }

    private fun selectFloor(id: Long): org.jetbrains.exposed.v1.core.ResultRow =
        CmsFloorTable.selectAll()
            .where { (CmsFloorTable.id eq id) and CmsFloorTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "楼层不存在")

    private fun floorExists(id: Long): Boolean =
        CmsFloorTable.selectAll()
            .where { (CmsFloorTable.id eq id) and CmsFloorTable.notDeleted() }
            .count() > 0

    private fun validateEnabledFloorLimit(status: Short, excludeId: Long?) {
        if (status != 1.toShort()) return
        var cond: Op<Boolean> = CmsFloorTable.notDeleted() and (CmsFloorTable.status eq 1.toShort())
        if (excludeId != null) cond = cond and (CmsFloorTable.id neq excludeId)
        val enabledCount = CmsFloorTable.selectAll().where { cond }.count()
        if (enabledCount >= MAX_ENABLED_FLOORS) {
            bizError(ErrorCodes.CONFLICT, "首页最多 12 个楼层")
        }
    }

    private fun validateFloor(req: FloorSaveRequest): FloorInput {
        val name = requireText(req.name, "name", "楼层名称", 64)
        Validators.requireRange(req.type, 0, 4, "type")
        Validators.requireNonNegative(req.sort, "sort")
        val configJson = validateFloorConfig(req.configJson)
        val startAt = parseOptionalTime(req.startAt, "startAt")
        val endAt = parseOptionalTime(req.endAt, "endAt")
        validateTimeRange(startAt, endAt)
        val status = normalizedStatus(req.status)
        return FloorInput(name, req.type, req.sort, configJson, startAt, endAt, status)
    }

    private data class FloorInput(
        val name: String,
        val type: Int,
        val sort: Int,
        val configJson: String,
        val startAt: LocalDateTime?,
        val endAt: LocalDateTime?,
        val status: Short,
    )

    // ==================== Banner ====================

    suspend fun listBanners(position: Int?, status: Int?, keyword: String?, query: PageQuery): PageResult<BannerDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = CmsBannerTable.notDeleted()
            if (position != null) cond = cond and (CmsBannerTable.position eq position.toShort())
            if (status != null) cond = cond and (CmsBannerTable.status eq status.toShort())
            if (!keyword.isNullOrBlank()) {
                cond = cond and (CmsBannerTable.title like "%${keyword.trim()}%")
            }
            return cond
        }
        val total = CmsBannerTable.selectAll().where { condition() }.count()
        val rows = CmsBannerTable.selectAll().where { condition() }
            .orderBy(CmsBannerTable.sort to SortOrder.ASC, CmsBannerTable.id to SortOrder.ASC)
            .limit(query.safeSize).offset(query.offset)
            .map { it.toBannerDto() }
        PageResult.of(rows, total, query)
    }

    suspend fun createBanner(req: BannerSaveRequest): BannerDto {
        val input = validateBanner(req)
        val created = dbTx {
            val newId = CmsBannerTable.insertAudited {
                it[CmsBannerTable.title] = input.title
                it[CmsBannerTable.imageUrl] = input.imageUrl
                it[CmsBannerTable.linkType] = input.linkType.toShort()
                it[CmsBannerTable.linkValue] = input.linkValue
                it[CmsBannerTable.position] = input.position.toShort()
                it[CmsBannerTable.sort] = input.sort
                it[CmsBannerTable.startAt] = input.startAt
                it[CmsBannerTable.endAt] = input.endAt
                it[CmsBannerTable.status] = input.status
            } get CmsBannerTable.id
            selectBanner(newId).toBannerDto()
        }
        evictHomeCache()
        return created
    }

    suspend fun updateBanner(id: Long, req: BannerSaveRequest): BannerDto {
        val input = validateBanner(req)
        val updated = dbTx {
            bannerExists(id) || bizError(ErrorCodes.NOT_FOUND, "Banner 不存在")
            val rows = CmsBannerTable.updateAudited({ (CmsBannerTable.id eq id) and CmsBannerTable.notDeleted() }) {
                it[CmsBannerTable.title] = input.title
                it[CmsBannerTable.imageUrl] = input.imageUrl
                it[CmsBannerTable.linkType] = input.linkType.toShort()
                it[CmsBannerTable.linkValue] = input.linkValue
                it[CmsBannerTable.position] = input.position.toShort()
                it[CmsBannerTable.sort] = input.sort
                it[CmsBannerTable.startAt] = input.startAt
                it[CmsBannerTable.endAt] = input.endAt
                it[CmsBannerTable.status] = input.status
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "Banner 不存在")
            selectBanner(id).toBannerDto()
        }
        evictHomeCache()
        return updated
    }

    suspend fun deleteBanner(id: Long) {
        val rows = dbTx {
            CmsBannerTable.softDeleteWhere { (CmsBannerTable.id eq id) and CmsBannerTable.notDeleted() }
        }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "Banner 不存在")
        evictHomeCache()
    }

    private fun selectBanner(id: Long): org.jetbrains.exposed.v1.core.ResultRow =
        CmsBannerTable.selectAll()
            .where { (CmsBannerTable.id eq id) and CmsBannerTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "Banner 不存在")

    private fun bannerExists(id: Long): Boolean =
        CmsBannerTable.selectAll()
            .where { (CmsBannerTable.id eq id) and CmsBannerTable.notDeleted() }
            .count() > 0

    private fun validateBanner(req: BannerSaveRequest): BannerInput {
        val title = requireText(req.title, "title", "标题", 128, required = false)
        val imageUrl = requireText(req.imageUrl, "imageUrl", "图片地址", 512)
        Validators.requireRange(req.linkType, 0, 4, "linkType")
        val linkValue = req.linkValue.trim()
        if (req.linkType != 0 && linkValue.isEmpty()) paramError("跳转目标值不能为空", "linkValue")
        if (linkValue.length > 255) paramError("跳转目标值长度不能超过 255", "linkValue")
        Validators.requireRange(req.position, 0, 2, "position")
        Validators.requireNonNegative(req.sort, "sort")
        val startAt = parseOptionalTime(req.startAt, "startAt")
        val endAt = parseOptionalTime(req.endAt, "endAt")
        validateTimeRange(startAt, endAt)
        val status = normalizedStatus(req.status)
        return BannerInput(title, imageUrl, req.linkType, linkValue, req.position, req.sort, startAt, endAt, status)
    }

    private data class BannerInput(
        val title: String,
        val imageUrl: String,
        val linkType: Int,
        val linkValue: String,
        val position: Int,
        val sort: Int,
        val startAt: LocalDateTime?,
        val endAt: LocalDateTime?,
        val status: Short,
    )

    // ==================== 专题 ====================

    suspend fun listTopics(keyword: String?, status: Int?, query: PageQuery): PageResult<TopicDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = CmsTopicTable.notDeleted()
            if (status != null) cond = cond and (CmsTopicTable.status eq status.toShort())
            if (!keyword.isNullOrBlank()) {
                val kw = "%${keyword.trim()}%"
                cond = cond and ((CmsTopicTable.title like kw) or (CmsTopicTable.code like kw))
            }
            return cond
        }
        val total = CmsTopicTable.selectAll().where { condition() }.count()
        val rows = CmsTopicTable.selectAll().where { condition() }
            .orderBy(CmsTopicTable.createdAt to SortOrder.DESC, CmsTopicTable.id to SortOrder.DESC)
            .limit(query.safeSize).offset(query.offset)
            .map { it.toTopicDto() }
        PageResult.of(rows, total, query)
    }

    suspend fun getTopic(id: Long): TopicDto = dbQuery {
        selectTopic(id).toTopicDto()
    }

    suspend fun createTopic(req: TopicSaveRequest): TopicDto {
        val input = validateTopic(req)
        val now = TimeUtils.now()
        val created = mapTopicDuplicate {
            dbTx {
                val duplicated = CmsTopicTable.selectAll()
                    .where { CmsTopicTable.code eq input.code }
                    .count() > 0
                if (duplicated) bizError(ErrorCodes.CONFLICT, "专题编码已存在")
                val publishedAt = if (input.status == 1.toShort()) now else null
                val newId = CmsTopicTable.insertAudited {
                    it[CmsTopicTable.code] = input.code
                    it[CmsTopicTable.title] = input.title
                    it[CmsTopicTable.coverUrl] = input.coverUrl
                    it[CmsTopicTable.configJson] = input.configJson
                    it[CmsTopicTable.shareTitle] = input.shareTitle
                    it[CmsTopicTable.shareDesc] = input.shareDesc
                    it[CmsTopicTable.status] = input.status
                    it[CmsTopicTable.publishedAt] = publishedAt
                } get CmsTopicTable.id
                selectTopic(newId).toTopicDto()
            }
        }
        evictHomeCache()
        return created
    }

    suspend fun updateTopic(id: Long, req: TopicSaveRequest): TopicDto {
        val input = validateTopic(req)
        val now = TimeUtils.now()
        val updated = mapTopicDuplicate {
            dbTx {
                val existing = CmsTopicTable.selectAll()
                    .where { (CmsTopicTable.id eq id) and CmsTopicTable.notDeleted() }
                    .limit(1)
                    .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "专题不存在")
                val duplicated = CmsTopicTable.selectAll()
                    .where { (CmsTopicTable.code eq input.code) and (CmsTopicTable.id neq id) }
                    .count() > 0
                if (duplicated) bizError(ErrorCodes.CONFLICT, "专题编码已存在")
                val publishedAt = when {
                    input.status != 1.toShort() -> null
                    else -> existing[CmsTopicTable.publishedAt] ?: now
                }
                val rows = CmsTopicTable.updateAudited({ (CmsTopicTable.id eq id) and CmsTopicTable.notDeleted() }) {
                    it[CmsTopicTable.code] = input.code
                    it[CmsTopicTable.title] = input.title
                    it[CmsTopicTable.coverUrl] = input.coverUrl
                    it[CmsTopicTable.configJson] = input.configJson
                    it[CmsTopicTable.shareTitle] = input.shareTitle
                    it[CmsTopicTable.shareDesc] = input.shareDesc
                    it[CmsTopicTable.status] = input.status
                    it[CmsTopicTable.publishedAt] = publishedAt
                }
                if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "专题不存在")
                selectTopic(id).toTopicDto()
            }
        }
        evictHomeCache()
        return updated
    }

    suspend fun deleteTopic(id: Long) {
        val rows = dbTx {
            CmsTopicTable.softDeleteWhere { (CmsTopicTable.id eq id) and CmsTopicTable.notDeleted() }
        }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "专题不存在")
        evictHomeCache()
    }

    suspend fun copyTopic(id: Long): TopicDto {
        val copied = mapTopicDuplicate {
            dbTx {
                val source = CmsTopicTable.selectAll()
                    .where { (CmsTopicTable.id eq id) and CmsTopicTable.notDeleted() }
                    .limit(1)
                    .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "专题不存在")
                val sourceCode = source[CmsTopicTable.code]
                val sourceTitle = source[CmsTopicTable.title]
                val sourceCover = source[CmsTopicTable.coverUrl]
                val sourceConfig = source[CmsTopicTable.configJson]
                val sourceShareTitle = source[CmsTopicTable.shareTitle]
                val sourceShareDesc = source[CmsTopicTable.shareDesc]
                val newCode = nextCopyCode(sourceCode)
                val newTitle = sourceTitle.take(124) + "（副本）"
                val newId = CmsTopicTable.insertAudited {
                    it[CmsTopicTable.code] = newCode
                    it[CmsTopicTable.title] = newTitle
                    it[CmsTopicTable.coverUrl] = sourceCover
                    it[CmsTopicTable.configJson] = sourceConfig
                    it[CmsTopicTable.shareTitle] = sourceShareTitle
                    it[CmsTopicTable.shareDesc] = sourceShareDesc
                    it[CmsTopicTable.status] = 0.toShort()
                    it[CmsTopicTable.publishedAt] = null
                } get CmsTopicTable.id
                selectTopic(newId).toTopicDto()
            }
        }
        evictHomeCache()
        return copied
    }

    private fun selectTopic(id: Long): org.jetbrains.exposed.v1.core.ResultRow =
        CmsTopicTable.selectAll()
            .where { (CmsTopicTable.id eq id) and CmsTopicTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "专题不存在")

    private fun nextCopyCode(baseCode: String): String {
        val maxLength = 32
        for (sequence in 1..9999) {
            val suffix = if (sequence == 1) "copy" else "copy$sequence"
            val budget = maxLength - suffix.length - 1
            val base = baseCode.take(budget.coerceAtLeast(1))
            val candidate = "$base-$suffix"
            val exists = CmsTopicTable.selectAll()
                .where { CmsTopicTable.code eq candidate }
                .count() > 0
            if (!exists) return candidate
        }
        bizError(ErrorCodes.CONFLICT, "无法生成唯一专题编码")
    }

    private fun validateTopic(req: TopicSaveRequest): TopicInput {
        val code = validateTopicCode(req.code)
        val title = requireText(req.title, "title", "专题标题", 128)
        val coverUrl = requireText(req.coverUrl, "coverUrl", "封面图地址", 512, required = false)
        val configJson = validateTopicConfig(req.configJson)
        val shareTitle = requireText(req.shareTitle, "shareTitle", "分享标题", 128, required = false)
        val shareDesc = requireText(req.shareDesc, "shareDesc", "分享描述", 255, required = false)
        val status = normalizedStatus(req.status)
        return TopicInput(code, title, coverUrl, configJson, shareTitle, shareDesc, status)
    }

    private data class TopicInput(
        val code: String,
        val title: String,
        val coverUrl: String,
        val configJson: String,
        val shareTitle: String,
        val shareDesc: String,
        val status: Short,
    )

    // ==================== 公告 ====================

    suspend fun listAnnouncements(keyword: String?, status: Int?, query: PageQuery): PageResult<AnnouncementDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = CmsAnnouncementTable.notDeleted()
            if (status != null) cond = cond and (CmsAnnouncementTable.status eq status.toShort())
            if (!keyword.isNullOrBlank()) {
                cond = cond and (CmsAnnouncementTable.title like "%${keyword.trim()}%")
            }
            return cond
        }
        val total = CmsAnnouncementTable.selectAll().where { condition() }.count()
        val rows = CmsAnnouncementTable.selectAll().where { condition() }
            .orderBy(
                CmsAnnouncementTable.isTop to SortOrder.DESC,
                CmsAnnouncementTable.createdAt to SortOrder.DESC,
                CmsAnnouncementTable.id to SortOrder.DESC,
            )
            .limit(query.safeSize).offset(query.offset)
            .map { it.toAnnouncementDto() }
        PageResult.of(rows, total, query)
    }

    suspend fun createAnnouncement(req: AnnouncementSaveRequest): AnnouncementDto {
        val input = validateAnnouncement(req)
        val created = dbTx {
            val newId = CmsAnnouncementTable.insertAudited {
                it[CmsAnnouncementTable.title] = input.title
                it[CmsAnnouncementTable.content] = input.content
                it[CmsAnnouncementTable.isTop] = input.isTop
                it[CmsAnnouncementTable.startAt] = input.startAt
                it[CmsAnnouncementTable.endAt] = input.endAt
                it[CmsAnnouncementTable.status] = input.status
            } get CmsAnnouncementTable.id
            selectAnnouncement(newId).toAnnouncementDto()
        }
        evictHomeCache()
        return created
    }

    suspend fun updateAnnouncement(id: Long, req: AnnouncementSaveRequest): AnnouncementDto {
        val input = validateAnnouncement(req)
        val updated = dbTx {
            announcementExists(id) || bizError(ErrorCodes.NOT_FOUND, "公告不存在")
            val rows = CmsAnnouncementTable.updateAudited({ (CmsAnnouncementTable.id eq id) and CmsAnnouncementTable.notDeleted() }) {
                it[CmsAnnouncementTable.title] = input.title
                it[CmsAnnouncementTable.content] = input.content
                it[CmsAnnouncementTable.isTop] = input.isTop
                it[CmsAnnouncementTable.startAt] = input.startAt
                it[CmsAnnouncementTable.endAt] = input.endAt
                it[CmsAnnouncementTable.status] = input.status
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "公告不存在")
            selectAnnouncement(id).toAnnouncementDto()
        }
        evictHomeCache()
        return updated
    }

    suspend fun deleteAnnouncement(id: Long) {
        val rows = dbTx {
            CmsAnnouncementTable.softDeleteWhere { (CmsAnnouncementTable.id eq id) and CmsAnnouncementTable.notDeleted() }
        }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "公告不存在")
        evictHomeCache()
    }

    private fun selectAnnouncement(id: Long): org.jetbrains.exposed.v1.core.ResultRow =
        CmsAnnouncementTable.selectAll()
            .where { (CmsAnnouncementTable.id eq id) and CmsAnnouncementTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "公告不存在")

    private fun announcementExists(id: Long): Boolean =
        CmsAnnouncementTable.selectAll()
            .where { (CmsAnnouncementTable.id eq id) and CmsAnnouncementTable.notDeleted() }
            .count() > 0

    private fun validateAnnouncement(req: AnnouncementSaveRequest): AnnouncementInput {
        val title = requireText(req.title, "title", "公告标题", 128)
        val content = req.content.trim()
        val startAt = parseOptionalTime(req.startAt, "startAt")
        val endAt = parseOptionalTime(req.endAt, "endAt")
        validateTimeRange(startAt, endAt)
        val isTop = if (req.isTop) 1.toShort() else 0.toShort()
        val status = normalizedStatus(req.status)
        return AnnouncementInput(title, content, isTop, startAt, endAt, status)
    }

    private data class AnnouncementInput(
        val title: String,
        val content: String,
        val isTop: Short,
        val startAt: LocalDateTime?,
        val endAt: LocalDateTime?,
        val status: Short,
    )

    // ==================== 帮助中心：分类 ====================

    suspend fun listHelpCategories(): List<ArticleCategoryDto> = dbQuery {
        val categories = CmsArticleCategoryTable.selectAll()
            .where { CmsArticleCategoryTable.notDeleted() }
            .orderBy(CmsArticleCategoryTable.sort to SortOrder.ASC, CmsArticleCategoryTable.id to SortOrder.ASC)
            .toList()
        val counts = CmsArticleTable.selectAll()
            .where { CmsArticleTable.notDeleted() }
            .groupingBy { it[CmsArticleTable.categoryId] }
            .eachCount()
        categories.map { row -> row.toArticleCategoryDto(counts[row[CmsArticleCategoryTable.id]] ?: 0) }
    }

    suspend fun createHelpCategory(req: ArticleCategorySaveRequest): ArticleCategoryDto {
        val input = validateCategory(req)
        return dbTx {
            val newId = CmsArticleCategoryTable.insertAudited {
                it[CmsArticleCategoryTable.name] = input.name
                it[CmsArticleCategoryTable.sort] = input.sort
                it[CmsArticleCategoryTable.status] = input.status
            } get CmsArticleCategoryTable.id
            selectCategory(newId).toArticleCategoryDto(0)
        }
    }

    suspend fun updateHelpCategory(id: Long, req: ArticleCategorySaveRequest): ArticleCategoryDto {
        val input = validateCategory(req)
        return dbTx {
            categoryExists(id) || bizError(ErrorCodes.NOT_FOUND, "帮助分类不存在")
            val rows = CmsArticleCategoryTable.updateAudited({ (CmsArticleCategoryTable.id eq id) and CmsArticleCategoryTable.notDeleted() }) {
                it[CmsArticleCategoryTable.name] = input.name
                it[CmsArticleCategoryTable.sort] = input.sort
                it[CmsArticleCategoryTable.status] = input.status
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "帮助分类不存在")
            val articleCount = CmsArticleTable.selectAll()
                .where { (CmsArticleTable.categoryId eq id) and CmsArticleTable.notDeleted() }
                .count()
                .toInt()
            selectCategory(id).toArticleCategoryDto(articleCount)
        }
    }

    suspend fun deleteHelpCategory(id: Long) {
        dbTx {
            categoryExists(id) || bizError(ErrorCodes.NOT_FOUND, "帮助分类不存在")
            val articleCount = CmsArticleTable.selectAll()
                .where { (CmsArticleTable.categoryId eq id) and CmsArticleTable.notDeleted() }
                .count()
            if (articleCount > 0) bizError(ErrorCodes.CONFLICT, "分类下存在文章，无法删除")
            val rows = CmsArticleCategoryTable.softDeleteWhere {
                (CmsArticleCategoryTable.id eq id) and CmsArticleCategoryTable.notDeleted()
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "帮助分类不存在")
        }
    }

    private fun selectCategory(id: Long): org.jetbrains.exposed.v1.core.ResultRow =
        CmsArticleCategoryTable.selectAll()
            .where { (CmsArticleCategoryTable.id eq id) and CmsArticleCategoryTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "帮助分类不存在")

    private fun categoryExists(id: Long): Boolean =
        CmsArticleCategoryTable.selectAll()
            .where { (CmsArticleCategoryTable.id eq id) and CmsArticleCategoryTable.notDeleted() }
            .count() > 0

    private fun validateCategory(req: ArticleCategorySaveRequest): CategoryInput {
        val name = requireText(req.name, "name", "分类名称", 64)
        Validators.requireNonNegative(req.sort, "sort")
        val status = normalizedStatus(req.status)
        return CategoryInput(name, req.sort, status)
    }

    private data class CategoryInput(val name: String, val sort: Int, val status: Short)

    // ==================== 帮助中心：文章 ====================

    suspend fun listHelpArticles(
        categoryId: Long?,
        keyword: String?,
        status: Int?,
        query: PageQuery,
    ): PageResult<ArticleAdminDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = CmsArticleTable.notDeleted()
            if (categoryId != null) cond = cond and (CmsArticleTable.categoryId eq categoryId)
            if (status != null) cond = cond and (CmsArticleTable.status eq status.toShort())
            if (!keyword.isNullOrBlank()) {
                cond = cond and (CmsArticleTable.title like "%${keyword.trim()}%")
            }
            return cond
        }
        val total = CmsArticleTable.selectAll().where { condition() }.count()
        val rows = CmsArticleTable.selectAll().where { condition() }
            .orderBy(CmsArticleTable.sort to SortOrder.ASC, CmsArticleTable.id to SortOrder.ASC)
            .limit(query.safeSize).offset(query.offset)
            .toList()
        val names = categoryNameMap()
        val list = rows.map { row ->
            row.toArticleAdminDto(names[row[CmsArticleTable.categoryId]] ?: "")
        }
        PageResult.of(list, total, query)
    }

    suspend fun getHelpArticle(id: Long): ArticleAdminDto = dbQuery {
        val row = selectArticle(id)
        row.toArticleAdminDto(categoryNameOf(row[CmsArticleTable.categoryId]))
    }

    suspend fun createHelpArticle(req: ArticleSaveRequest): ArticleAdminDto {
        val input = validateArticle(req)
        val now = TimeUtils.now()
        return dbTx {
            val categoryName = ensureCategoryExists(input.categoryId)
            val publishedAt = input.explicitPublishedAt ?: if (input.status == 1.toShort()) now else null
            val newId = CmsArticleTable.insertAudited {
                it[CmsArticleTable.categoryId] = input.categoryId
                it[CmsArticleTable.title] = input.title
                it[CmsArticleTable.content] = input.content
                it[CmsArticleTable.coverUrl] = input.coverUrl
                it[CmsArticleTable.sort] = input.sort
                it[CmsArticleTable.status] = input.status
                it[CmsArticleTable.viewCount] = 0
                it[CmsArticleTable.publishedAt] = publishedAt
            } get CmsArticleTable.id
            selectArticle(newId).toArticleAdminDto(categoryName)
        }
    }

    suspend fun updateHelpArticle(id: Long, req: ArticleSaveRequest): ArticleAdminDto {
        val input = validateArticle(req)
        val now = TimeUtils.now()
        return dbTx {
            val existing = selectArticle(id)
            val categoryName = ensureCategoryExists(input.categoryId)
            val publishedAt = when {
                input.explicitPublishedAt != null -> input.explicitPublishedAt
                input.status == 1.toShort() -> existing[CmsArticleTable.publishedAt] ?: now
                else -> null
            }
            val rows = CmsArticleTable.updateAudited({ (CmsArticleTable.id eq id) and CmsArticleTable.notDeleted() }) {
                it[CmsArticleTable.categoryId] = input.categoryId
                it[CmsArticleTable.title] = input.title
                it[CmsArticleTable.content] = input.content
                it[CmsArticleTable.coverUrl] = input.coverUrl
                it[CmsArticleTable.sort] = input.sort
                it[CmsArticleTable.status] = input.status
                it[CmsArticleTable.publishedAt] = publishedAt
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "文章不存在")
            selectArticle(id).toArticleAdminDto(categoryName)
        }
    }

    suspend fun deleteHelpArticle(id: Long) {
        val rows = dbTx {
            CmsArticleTable.softDeleteWhere { (CmsArticleTable.id eq id) and CmsArticleTable.notDeleted() }
        }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "文章不存在")
    }

    private fun selectArticle(id: Long): org.jetbrains.exposed.v1.core.ResultRow =
        CmsArticleTable.selectAll()
            .where { (CmsArticleTable.id eq id) and CmsArticleTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "文章不存在")

    private fun ensureCategoryExists(categoryId: Long): String {
        if (categoryId <= 0) paramError("帮助分类不存在", "categoryId")
        val row = CmsArticleCategoryTable.selectAll()
            .where { (CmsArticleCategoryTable.id eq categoryId) and CmsArticleCategoryTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: paramError("帮助分类不存在", "categoryId")
        return row[CmsArticleCategoryTable.name]
    }

    private fun categoryNameMap(): Map<Long, String> =
        CmsArticleCategoryTable.selectAll()
            .where { CmsArticleCategoryTable.notDeleted() }
            .associate { it[CmsArticleCategoryTable.id] to it[CmsArticleCategoryTable.name] }

    private fun categoryNameOf(categoryId: Long): String =
        CmsArticleCategoryTable.selectAll()
            .where { (CmsArticleCategoryTable.id eq categoryId) and CmsArticleCategoryTable.notDeleted() }
            .limit(1)
            .firstOrNull()?.get(CmsArticleCategoryTable.name) ?: ""

    private fun validateArticle(req: ArticleSaveRequest): ArticleInput {
        val title = requireText(req.title, "title", "文章标题", 128)
        val content = req.content.trim()
        if (content.isEmpty()) paramError("正文不能为空", "content")
        val coverUrl = requireText(req.coverUrl, "coverUrl", "封面图地址", 512, required = false)
        Validators.requireNonNegative(req.sort, "sort")
        val status = normalizedStatus(req.status)
        val explicitPublishedAt = parseOptionalTime(req.publishedAt, "publishedAt")
        return ArticleInput(req.categoryId, title, content, coverUrl, req.sort, status, explicitPublishedAt)
    }

    private data class ArticleInput(
        val categoryId: Long,
        val title: String,
        val content: String,
        val coverUrl: String,
        val sort: Int,
        val status: Short,
        val explicitPublishedAt: LocalDateTime?,
    )
}
