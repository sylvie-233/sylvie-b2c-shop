package com.sylvie.shop.product.application

import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.product.infrastructure.PmsBrandTable
import com.sylvie.shop.product.infrastructure.PmsCategoryTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

object HotKeywords {
    val DEFAULT: List<String> = listOf("手机", "笔记本", "耳机", "手表", "电视", "秒杀", "新品")
}

class SearchService(
    private val cache: CacheClient?,
) {
    suspend fun hotKeywords(): List<String> {
        val raw = runCatching { cache?.get(CacheKeys.hotKeywords()) }.getOrNull()
        if (!raw.isNullOrBlank()) {
            val parsed = runCatching { ShopJson.decodeFromString<List<String>>(raw) }.getOrNull()
            if (!parsed.isNullOrEmpty()) {
                return parsed.map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(10)
            }
        }
        return HotKeywords.DEFAULT
    }

    suspend fun suggest(keyword: String?): List<String> {
        val kw = keyword?.trim()?.take(50).orEmpty()
        if (kw.length < 2) return emptyList()
        val likePattern = "%$kw%"
        val result = LinkedHashSet<String>()
        dbQuery {
            PmsProductTable.selectAll()
                .where {
                    (PmsProductTable.status eq 1.toShort()) and
                        PmsProductTable.notDeleted() and
                        (PmsProductTable.name like likePattern)
                }
                .orderBy(PmsProductTable.salesCount to SortOrder.DESC, PmsProductTable.id to SortOrder.ASC)
                .limit(8)
                .forEach { row -> result.add(row[PmsProductTable.name]) }
            PmsCategoryTable.selectAll()
                .where {
                    (PmsCategoryTable.isShow eq 1.toShort()) and
                        PmsCategoryTable.notDeleted() and
                        (PmsCategoryTable.name like likePattern)
                }
                .orderBy(PmsCategoryTable.sort to SortOrder.ASC, PmsCategoryTable.id to SortOrder.ASC)
                .limit(8)
                .forEach { row -> result.add(row[PmsCategoryTable.name]) }
        }
        hotKeywords()
            .filter { it.contains(kw, ignoreCase = true) }
            .forEach { result.add(it) }
        return result.take(8).toList()
    }
}

class HotKeywordJob(
    private val cache: CacheClient?,
) : ScheduledJob {
    private val log = LoggerFactory.getLogger(HotKeywordJob::class.java)

    override val name: String = "hot-keyword"
    override val cron: String = "0 0 0/2 * * ?"
    override val description: String = "每 2 小时刷新热搜词 Top 10"

    override suspend fun execute() {
        val keywords = dbQuery { buildHotKeywords() }
        cache?.set(CacheKeys.hotKeywords(), ShopJson.encodeToString(keywords), ttlSeconds = 4 * 3600)
        log.info("热搜词已刷新: {}", keywords.joinToString(","))
    }

    private fun buildHotKeywords(): List<String> {
        val topProducts = PmsProductTable.selectAll()
            .where { (PmsProductTable.status eq 1.toShort()) and PmsProductTable.notDeleted() }
            .orderBy(PmsProductTable.salesCount to SortOrder.DESC, PmsProductTable.id to SortOrder.ASC)
            .limit(100)
            .map { mapProductRow(it) }
        if (topProducts.isEmpty()) return HotKeywords.DEFAULT

        val brandNames = PmsBrandTable.selectAll()
            .where { PmsBrandTable.notDeleted() }
            .map { it[PmsBrandTable.id] to it[PmsBrandTable.name] }
            .toMap()
        val categoryNames = PmsCategoryTable.selectAll()
            .where { PmsCategoryTable.notDeleted() }
            .map { it[PmsCategoryTable.id] to it[PmsCategoryTable.name] }
            .toMap()

        val brandScores = LinkedHashMap<Long, Int>()
        val categoryScores = LinkedHashMap<Long, Int>()
        topProducts.forEach { product ->
            brandScores[product.brandId] = (brandScores[product.brandId] ?: 0) + product.salesCount
            categoryScores[product.categoryId] = (categoryScores[product.categoryId] ?: 0) + product.salesCount
        }

        val keywords = LinkedHashSet<String>()
        brandScores.entries
            .sortedByDescending { it.value }
            .mapNotNull { brandNames[it.key]?.trim() }
            .filter { it.isNotEmpty() }
            .take(5)
            .forEach { keywords.add(it) }
        categoryScores.entries
            .sortedByDescending { it.value }
            .mapNotNull { categoryNames[it.key]?.trim() }
            .filter { it.isNotEmpty() }
            .take(4)
            .forEach { keywords.add(it) }

        val tokenRegex = Regex("[\\s/|,，、]+")
        topProducts.take(12).forEach { product ->
            tokenRegex.split(product.name).forEach { token ->
                val word = token.trim()
                if (word.length in 2..10 && !word.all { it.isDigit() } && word.any { it.isLetter() }) {
                    keywords.add(word)
                }
            }
        }

        HotKeywords.DEFAULT.forEach { words ->
            if (keywords.size < 10) keywords.add(words)
        }
        return keywords.take(10).toList()
    }
}
