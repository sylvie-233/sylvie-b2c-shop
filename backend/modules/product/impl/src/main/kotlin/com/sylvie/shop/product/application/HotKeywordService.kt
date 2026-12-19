package com.sylvie.shop.product.application

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.infrastructure.PmsHotKeywordTable
import com.sylvie.shop.product.infrastructure.PmsSearchLogTable
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll

@Serializable
data class HotKeywordDto(
    val id: Long = 0,
    val keyword: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val remark: String = "",
    val searchCount7d: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class HotKeywordSaveRequest(
    val keyword: String = "",
    val sort: Int = 0,
    val status: Int = 1,
    val remark: String = "",
)

/** 计算实时热搜词：后台启用的配置词优先，其后补近 7 天搜索量 Top 词，最后兜底默认词。 */
suspend fun computeHotKeywords(): List<String> = dbQuery {
    val manual = PmsHotKeywordTable.selectAll()
        .where { (PmsHotKeywordTable.status eq 1.toShort()) and PmsHotKeywordTable.notDeleted() }
        .orderBy(PmsHotKeywordTable.sort to SortOrder.ASC, PmsHotKeywordTable.id to SortOrder.ASC)
        .limit(10)
        .map { it[PmsHotKeywordTable.keyword].trim() }
        .filter { it.isNotEmpty() }
    val since = TimeUtils.now().minusDays(7)
    val top = PmsSearchLogTable.selectAll()
        .where { (PmsSearchLogTable.createdAt greaterEq since) and PmsSearchLogTable.notDeleted() }
        .map { it[PmsSearchLogTable.keyword].trim() }
        .filter { it.isNotEmpty() }
        .groupingBy { it }
        .eachCount()
        .entries
        .sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
        .map { it.key }
        .take(10)
    val merged = LinkedHashSet<String>()
    manual.forEach { merged.add(it) }
    top.forEach { merged.add(it) }
    HotKeywords.DEFAULT.forEach { if (merged.size < 10) merged.add(it) }
    merged.take(10).toList()
}

class HotKeywordAdminService(
    private val cache: CacheClient? = null,
) {
    private fun searchCounts7d(): Map<String, Int> = dbTxBlocking {
        val since = TimeUtils.now().minusDays(7)
        PmsSearchLogTable.selectAll()
            .where { (PmsSearchLogTable.createdAt greaterEq since) and PmsSearchLogTable.notDeleted() }
            .map { it[PmsSearchLogTable.keyword] }
            .groupingBy { it }
            .eachCount()
    }

    suspend fun list(keyword: String?, query: PageQuery): PageResult<HotKeywordDto> {
        val counts = searchCounts7d()
        return dbQuery {
            var cond: Op<Boolean> = PmsHotKeywordTable.notDeleted()
            keyword?.trim()?.takeIf { it.isNotEmpty() }?.let { cond = cond and (PmsHotKeywordTable.keyword like "%$it%") }
            val total = PmsHotKeywordTable.selectAll().where { cond }.count()
            val rows = PmsHotKeywordTable.selectAll().where { cond }
                .orderBy(PmsHotKeywordTable.sort to SortOrder.ASC, PmsHotKeywordTable.id to SortOrder.ASC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { row ->
                    HotKeywordDto(
                        id = row[PmsHotKeywordTable.id],
                        keyword = row[PmsHotKeywordTable.keyword],
                        sort = row[PmsHotKeywordTable.sort],
                        status = row[PmsHotKeywordTable.status].toInt(),
                        remark = row[PmsHotKeywordTable.remark],
                        searchCount7d = counts[row[PmsHotKeywordTable.keyword]] ?: 0,
                        createdAt = TimeUtils.formatIso(row[PmsHotKeywordTable.createdAt]) ?: "",
                    )
                }
            PageResult.of(rows, total, query)
        }
    }

    suspend fun create(req: HotKeywordSaveRequest): HotKeywordDto {
        val keyword = validate(req)
        val id = dbTx {
            if (existsKeyword(keyword, null)) bizError(ErrorCodes.CONFLICT, "热词已存在")
            PmsHotKeywordTable.insertAudited {
                it[PmsHotKeywordTable.keyword] = keyword
                it[sort] = req.sort
                it[status] = req.status.toShort()
                it[remark] = req.remark.trim().take(255)
            } get PmsHotKeywordTable.id
        }
        evict()
        return dbQuery {
            PmsHotKeywordTable.selectAll()
                .where { PmsHotKeywordTable.id eq id }
                .limit(1)
                .first()
                .let { row ->
                    HotKeywordDto(
                        id = row[PmsHotKeywordTable.id],
                        keyword = row[PmsHotKeywordTable.keyword],
                        sort = row[PmsHotKeywordTable.sort],
                        status = row[PmsHotKeywordTable.status].toInt(),
                        remark = row[PmsHotKeywordTable.remark],
                        searchCount7d = searchCounts7d()[keyword] ?: 0,
                        createdAt = TimeUtils.formatIso(row[PmsHotKeywordTable.createdAt]) ?: "",
                    )
                }
        }
    }

    suspend fun update(id: Long, req: HotKeywordSaveRequest): HotKeywordDto {
        val keyword = validate(req)
        dbTx {
            if (existsKeyword(keyword, id)) bizError(ErrorCodes.CONFLICT, "热词已存在")
            val rows = PmsHotKeywordTable.updateAudited({ (PmsHotKeywordTable.id eq id) and PmsHotKeywordTable.notDeleted() }) {
                it[PmsHotKeywordTable.keyword] = keyword
                it[sort] = req.sort
                it[status] = req.status.toShort()
                it[remark] = req.remark.trim().take(255)
            }
            if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "热词不存在")
        }
        evict()
        val counts = searchCounts7d()
        return dbQuery {
            PmsHotKeywordTable.selectAll()
                .where { (PmsHotKeywordTable.id eq id) and PmsHotKeywordTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.let { row ->
                    HotKeywordDto(
                        id = row[PmsHotKeywordTable.id],
                        keyword = row[PmsHotKeywordTable.keyword],
                        sort = row[PmsHotKeywordTable.sort],
                        status = row[PmsHotKeywordTable.status].toInt(),
                        remark = row[PmsHotKeywordTable.remark],
                        searchCount7d = counts[row[PmsHotKeywordTable.keyword]] ?: 0,
                        createdAt = TimeUtils.formatIso(row[PmsHotKeywordTable.createdAt]) ?: "",
                    )
                } ?: bizError(ErrorCodes.NOT_FOUND, "热词不存在")
        }
    }

    suspend fun delete(id: Long) {
        val rows = dbTx { PmsHotKeywordTable.softDeleteById(id) }
        if (rows == 0) bizError(ErrorCodes.NOT_FOUND, "热词不存在")
        evict()
    }

    private fun validate(req: HotKeywordSaveRequest): String {
        val keyword = req.keyword.trim()
        if (keyword.isEmpty()) paramError("热词不能为空", "keyword")
        if (keyword.length > 32) paramError("热词长度不能超过 32", "keyword")
        if (req.sort < 0) paramError("排序值不能为负数", "sort")
        if (req.status !in 0..1) paramError("状态取值只能为 0 或 1", "status")
        return keyword
    }

    private fun existsKeyword(keyword: String, excludeId: Long?): Boolean = dbTxBlocking {
        var cond: Op<Boolean> = (PmsHotKeywordTable.keyword eq keyword) and PmsHotKeywordTable.notDeleted()
        if (excludeId != null) cond = cond and (PmsHotKeywordTable.id neq excludeId)
        PmsHotKeywordTable.selectAll().where { cond }.count() > 0
    }

    private fun evict() {
        runCatching { cache?.delete(CacheKeys.hotKeywords()) }
    }
}
