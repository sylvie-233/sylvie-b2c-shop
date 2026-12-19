package com.sylvie.shop.content.application

import com.sylvie.shop.content.api.AnnouncementView
import com.sylvie.shop.content.api.BannerView
import com.sylvie.shop.content.api.ContentQuery
import com.sylvie.shop.content.api.FloorView
import com.sylvie.shop.content.api.TopicView
import com.sylvie.shop.content.infrastructure.CmsAnnouncementTable
import com.sylvie.shop.content.infrastructure.CmsBannerTable
import com.sylvie.shop.content.infrastructure.CmsFloorTable
import com.sylvie.shop.content.infrastructure.CmsTopicTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.selectAll

// 内容模块对外查询端口实现（app 层首页楼层 / 专题聚合使用）。
class ContentQueryImpl : ContentQuery {

    override fun listActiveFloors(): List<FloorView> = dbTxBlocking {
        val now = TimeUtils.now()
        CmsFloorTable.selectAll()
            .where {
                (CmsFloorTable.status eq 1.toShort()) and
                    CmsFloorTable.notDeleted() and
                    (CmsFloorTable.startAt.isNull() or (CmsFloorTable.startAt lessEq now)) and
                    (CmsFloorTable.endAt.isNull() or (CmsFloorTable.endAt greaterEq now))
            }
            .orderBy(CmsFloorTable.sort to SortOrder.ASC, CmsFloorTable.id to SortOrder.ASC)
            .map { row ->
                FloorView(
                    id = row[CmsFloorTable.id],
                    name = row[CmsFloorTable.name],
                    type = row[CmsFloorTable.type].toInt(),
                    sort = row[CmsFloorTable.sort],
                    configJson = row[CmsFloorTable.configJson] ?: "",
                    startAt = row[CmsFloorTable.startAt],
                    endAt = row[CmsFloorTable.endAt],
                )
            }
    }

    override fun listActiveBanners(position: Int): List<BannerView> = dbTxBlocking {
        val now = TimeUtils.now()
        CmsBannerTable.selectAll()
            .where {
                (CmsBannerTable.status eq 1.toShort()) and
                    CmsBannerTable.notDeleted() and
                    (CmsBannerTable.position eq position.toShort()) and
                    (CmsBannerTable.startAt.isNull() or (CmsBannerTable.startAt lessEq now)) and
                    (CmsBannerTable.endAt.isNull() or (CmsBannerTable.endAt greaterEq now))
            }
            .orderBy(CmsBannerTable.sort to SortOrder.ASC, CmsBannerTable.id to SortOrder.ASC)
            .map { row ->
                BannerView(
                    id = row[CmsBannerTable.id],
                    title = row[CmsBannerTable.title],
                    imageUrl = row[CmsBannerTable.imageUrl],
                    linkType = row[CmsBannerTable.linkType].toInt(),
                    linkValue = row[CmsBannerTable.linkValue],
                    position = row[CmsBannerTable.position].toInt(),
                    sort = row[CmsBannerTable.sort],
                )
            }
    }

    override fun getTopicByCode(code: String): TopicView? = dbTxBlocking {
        val topicCode = code.trim()
        if (topicCode.isEmpty()) return@dbTxBlocking null
        CmsTopicTable.selectAll()
            .where {
                (CmsTopicTable.code eq topicCode) and
                    (CmsTopicTable.status eq 1.toShort()) and
                    CmsTopicTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
            ?.let { row ->
                TopicView(
                    id = row[CmsTopicTable.id],
                    code = row[CmsTopicTable.code],
                    title = row[CmsTopicTable.title],
                    coverUrl = row[CmsTopicTable.coverUrl],
                    configJson = row[CmsTopicTable.configJson] ?: "",
                    shareTitle = row[CmsTopicTable.shareTitle],
                    shareDesc = row[CmsTopicTable.shareDesc],
                )
            }
    }

    override fun listActiveAnnouncements(limit: Int): List<AnnouncementView> {
        if (limit <= 0) return emptyList()
        val safeLimit = limit.coerceAtMost(100)
        return dbTxBlocking {
            val now = TimeUtils.now()
            CmsAnnouncementTable.selectAll()
                .where { activeAnnouncementCondition(now) }
                .orderBy(
                    CmsAnnouncementTable.isTop to SortOrder.DESC,
                    CmsAnnouncementTable.createdAt to SortOrder.DESC,
                    CmsAnnouncementTable.id to SortOrder.DESC,
                )
                .limit(safeLimit)
                .map { row ->
                    AnnouncementView(
                        id = row[CmsAnnouncementTable.id],
                        title = row[CmsAnnouncementTable.title],
                        content = row[CmsAnnouncementTable.content] ?: "",
                        isTop = row[CmsAnnouncementTable.isTop] == 1.toShort(),
                        startAt = row[CmsAnnouncementTable.startAt],
                        endAt = row[CmsAnnouncementTable.endAt],
                    )
                }
        }
    }

    override fun getAnnouncement(id: Long): AnnouncementView? = dbTxBlocking {
        val now = TimeUtils.now()
        CmsAnnouncementTable.selectAll()
            .where { activeAnnouncementCondition(now) and (CmsAnnouncementTable.id eq id) }
            .limit(1)
            .firstOrNull()
            ?.let { row ->
                AnnouncementView(
                    id = row[CmsAnnouncementTable.id],
                    title = row[CmsAnnouncementTable.title],
                    content = row[CmsAnnouncementTable.content] ?: "",
                    isTop = row[CmsAnnouncementTable.isTop] == 1.toShort(),
                    startAt = row[CmsAnnouncementTable.startAt],
                    endAt = row[CmsAnnouncementTable.endAt],
                )
            }
    }
}
