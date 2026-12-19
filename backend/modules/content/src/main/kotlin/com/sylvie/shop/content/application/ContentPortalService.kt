package com.sylvie.shop.content.application

import com.sylvie.shop.content.infrastructure.CmsAnnouncementTable
import com.sylvie.shop.content.infrastructure.CmsArticleCategoryTable
import com.sylvie.shop.content.infrastructure.CmsArticleTable
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.selectAll

// 前台内容查询服务：公告、帮助中心。
class ContentPortalService {

    // ==================== 公告 ====================

    suspend fun listAnnouncements(limit: Int?): List<AnnouncementDto> = dbQuery {
        val now = TimeUtils.now()
        val safeLimit = safeAnnouncementLimit(limit)
        CmsAnnouncementTable.selectAll()
            .where { activeAnnouncementCondition(now) }
            .orderBy(
                CmsAnnouncementTable.isTop to SortOrder.DESC,
                CmsAnnouncementTable.createdAt to SortOrder.DESC,
                CmsAnnouncementTable.id to SortOrder.DESC,
            )
            .limit(safeLimit)
            .map { it.toAnnouncementDto() }
    }

    suspend fun getAnnouncement(id: Long): AnnouncementDto = dbQuery {
        val now = TimeUtils.now()
        CmsAnnouncementTable.selectAll()
            .where { activeAnnouncementCondition(now) and (CmsAnnouncementTable.id eq id) }
            .limit(1)
            .firstOrNull()
            ?.toAnnouncementDto()
            ?: bizError(ErrorCodes.NOT_FOUND, "公告不存在")
    }

    // ==================== 帮助中心 ====================

    suspend fun listHelpCategories(): List<ArticleCategoryDto> = dbQuery {
        val categories = CmsArticleCategoryTable.selectAll()
            .where {
                (CmsArticleCategoryTable.status eq 1.toShort()) and CmsArticleCategoryTable.notDeleted()
            }
            .orderBy(CmsArticleCategoryTable.sort to SortOrder.ASC, CmsArticleCategoryTable.id to SortOrder.ASC)
            .toList()
        val counts = CmsArticleTable.selectAll()
            .where { (CmsArticleTable.status eq 1.toShort()) and CmsArticleTable.notDeleted() }
            .groupingBy { it[CmsArticleTable.categoryId] }
            .eachCount()
        categories.map { row -> row.toArticleCategoryDto(counts[row[CmsArticleCategoryTable.id]] ?: 0) }
    }

    suspend fun listHelpArticles(
        categoryId: Long?,
        keyword: String?,
        query: PageQuery,
    ): PageResult<ArticleListDto> = dbQuery {
        fun condition(): Op<Boolean> {
            var cond: Op<Boolean> = CmsArticleTable.notDeleted() and (CmsArticleTable.status eq 1.toShort())
            if (categoryId != null) cond = cond and (CmsArticleTable.categoryId eq categoryId)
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
            row.toArticleListDto(names[row[CmsArticleTable.categoryId]] ?: "")
        }
        PageResult.of(list, total, query)
    }

    suspend fun getHelpArticle(id: Long): ArticleDetailDto = dbTx {
        val rows = CmsArticleTable.updateAudited({
            (CmsArticleTable.id eq id) and
                (CmsArticleTable.status eq 1.toShort()) and
                CmsArticleTable.notDeleted()
        }) {
            it[CmsArticleTable.viewCount] = CmsArticleTable.viewCount + 1
        }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "文章不存在")
        val row = CmsArticleTable.selectAll()
            .where { (CmsArticleTable.id eq id) and CmsArticleTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "文章不存在")
        row.toArticleDetailDto(categoryNameOf(row[CmsArticleTable.categoryId]))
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
}
