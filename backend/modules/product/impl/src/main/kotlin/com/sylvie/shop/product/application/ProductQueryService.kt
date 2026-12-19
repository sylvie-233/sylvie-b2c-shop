package com.sylvie.shop.product.application

import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.spi.ActivityOfferPort
import com.sylvie.shop.product.api.CategoryNode
import com.sylvie.shop.product.api.PricingRules
import com.sylvie.shop.product.api.ProductCard
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.ProductSnapshot
import com.sylvie.shop.product.api.ReviewBrief
import com.sylvie.shop.product.api.ReviewSummary
import com.sylvie.shop.product.api.SkuActivityOffer
import com.sylvie.shop.product.api.SkuSnapshot
import com.sylvie.shop.product.api.spi.SkuStockPort
import com.sylvie.shop.product.infrastructure.PmsAttributeTable
import com.sylvie.shop.product.infrastructure.PmsBrandTable
import com.sylvie.shop.product.infrastructure.PmsCategoryTable
import com.sylvie.shop.product.infrastructure.PmsProductAttributeTable
import com.sylvie.shop.product.infrastructure.PmsProductDetailTable
import com.sylvie.shop.product.infrastructure.PmsProductSkuTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import com.sylvie.shop.product.infrastructure.PmsReviewTable
import com.sylvie.shop.product.infrastructure.PmsSearchLogTable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDateTime

internal data class CategoryRecord(
    val id: Long,
    val parentId: Long,
    val name: String,
    val level: Int,
    val sort: Int,
    val iconUrl: String,
    val isShow: Boolean,
)

internal data class ProductRecord(
    val id: Long,
    val productNo: String,
    val name: String,
    val subtitle: String,
    val categoryId: Long,
    val brandId: Long,
    val unit: String,
    val weight: BigDecimal,
    val mainImage: String,
    val videoUrl: String,
    val serviceTags: List<String>,
    val priceMin: BigDecimal,
    val priceMax: BigDecimal,
    val marketPrice: BigDecimal,
    val stockTotal: Int,
    val salesCount: Int,
    val status: Int,
    val auditStatus: Int,
    val isNew: Boolean,
    val isHot: Boolean,
    val isRecommend: Boolean,
    val sort: Int,
    val specTemplateId: Long,
    val specs: List<SpecDimensionDto>,
    val createdAt: LocalDateTime,
    val updatedAt: LocalDateTime,
)

internal data class SkuRecord(
    val id: Long,
    val productId: Long,
    val skuCode: String,
    val name: String,
    val specValues: Map<String, String>,
    val price: BigDecimal,
    val marketPrice: BigDecimal,
    val memberPrice: BigDecimal,
    val costPrice: BigDecimal,
    val weight: BigDecimal,
    val barcode: String,
    val imageUrl: String,
    val perUserLimit: Int,
    val status: Int,
    val sort: Int,
    val salesCount: Int,
    val createdAt: LocalDateTime,
)

internal data class ReviewRecord(
    val id: Long,
    val orderId: Long,
    val orderNo: String,
    val orderItemId: Long,
    val productId: Long,
    val skuId: Long,
    val userId: Long,
    val userNickname: String,
    val userAvatar: String,
    val rating: Int,
    val content: String,
    val images: List<String>,
    val isAnonymous: Boolean,
    val isShow: Boolean,
    val auditStatus: Int,
    val hideReason: String,
    val merchantReply: String,
    val repliedAt: LocalDateTime?,
    val likeCount: Int,
    val appendContent: String,
    val appendImages: List<String>,
    val appendAt: LocalDateTime?,
    val createdAt: LocalDateTime,
)

internal fun mapCategoryRow(row: ResultRow): CategoryRecord = CategoryRecord(
    id = row[PmsCategoryTable.id],
    parentId = row[PmsCategoryTable.parentId],
    name = row[PmsCategoryTable.name],
    level = row[PmsCategoryTable.level].toInt(),
    sort = row[PmsCategoryTable.sort],
    iconUrl = row[PmsCategoryTable.iconUrl],
    isShow = row[PmsCategoryTable.isShow] == 1.toShort(),
)

internal fun mapProductRow(row: ResultRow): ProductRecord = ProductRecord(
    id = row[PmsProductTable.id],
    productNo = row[PmsProductTable.productNo],
    name = row[PmsProductTable.name],
    subtitle = row[PmsProductTable.subtitle],
    categoryId = row[PmsProductTable.categoryId],
    brandId = row[PmsProductTable.brandId],
    unit = row[PmsProductTable.unit],
    weight = row[PmsProductTable.weight],
    mainImage = row[PmsProductTable.mainImage],
    videoUrl = row[PmsProductTable.videoUrl],
    serviceTags = decodeStringList(row[PmsProductTable.serviceTagsJson]),
    priceMin = row[PmsProductTable.priceMin],
    priceMax = row[PmsProductTable.priceMax],
    marketPrice = row[PmsProductTable.marketPrice],
    stockTotal = row[PmsProductTable.stockTotal],
    salesCount = row[PmsProductTable.salesCount],
    status = row[PmsProductTable.status].toInt(),
    auditStatus = row[PmsProductTable.auditStatus].toInt(),
    isNew = row[PmsProductTable.isNew] == 1.toShort(),
    isHot = row[PmsProductTable.isHot] == 1.toShort(),
    isRecommend = row[PmsProductTable.isRecommend] == 1.toShort(),
    sort = row[PmsProductTable.sort],
    specTemplateId = row[PmsProductTable.specTemplateId],
    specs = decodeSpecs(row[PmsProductTable.specsJson]),
    createdAt = row[PmsProductTable.createdAt],
    updatedAt = row[PmsProductTable.updatedAt],
)

internal fun mapSkuRow(row: ResultRow): SkuRecord = SkuRecord(
    id = row[PmsProductSkuTable.id],
    productId = row[PmsProductSkuTable.productId],
    skuCode = row[PmsProductSkuTable.skuCode],
    name = row[PmsProductSkuTable.name],
    specValues = decodeSpecValues(row[PmsProductSkuTable.specValuesJson]),
    price = row[PmsProductSkuTable.price],
    marketPrice = row[PmsProductSkuTable.marketPrice],
    memberPrice = row[PmsProductSkuTable.memberPrice],
    costPrice = row[PmsProductSkuTable.costPrice],
    weight = row[PmsProductSkuTable.weight],
    barcode = row[PmsProductSkuTable.barcode],
    imageUrl = row[PmsProductSkuTable.imageUrl],
    perUserLimit = row[PmsProductSkuTable.perUserLimit],
    status = row[PmsProductSkuTable.status].toInt(),
    sort = row[PmsProductSkuTable.sort],
    salesCount = row[PmsProductSkuTable.salesCount],
    createdAt = row[PmsProductSkuTable.createdAt],
)

internal fun mapReviewRow(row: ResultRow): ReviewRecord = ReviewRecord(
    id = row[PmsReviewTable.id],
    orderId = row[PmsReviewTable.orderId],
    orderNo = row[PmsReviewTable.orderNo],
    orderItemId = row[PmsReviewTable.orderItemId],
    productId = row[PmsReviewTable.productId],
    skuId = row[PmsReviewTable.skuId],
    userId = row[PmsReviewTable.userId],
    userNickname = row[PmsReviewTable.userNickname],
    userAvatar = row[PmsReviewTable.userAvatar],
    rating = row[PmsReviewTable.rating].toInt(),
    content = row[PmsReviewTable.content],
    images = decodeStringList(row[PmsReviewTable.imagesJson]),
    isAnonymous = row[PmsReviewTable.isAnonymous] == 1.toShort(),
    isShow = row[PmsReviewTable.isShow] == 1.toShort(),
    auditStatus = row[PmsReviewTable.auditStatus].toInt(),
    hideReason = row[PmsReviewTable.hideReason],
    merchantReply = row[PmsReviewTable.merchantReply],
    repliedAt = row[PmsReviewTable.repliedAt],
    likeCount = row[PmsReviewTable.likeCount],
    appendContent = row[PmsReviewTable.appendContent],
    appendImages = decodeStringList(row[PmsReviewTable.appendImagesJson]),
    appendAt = row[PmsReviewTable.appendAt],
    createdAt = row[PmsReviewTable.createdAt],
)

internal fun collectCategoryIds(categories: List<CategoryRecord>, rootId: Long): Set<Long> {
    val byParent = categories.groupBy { it.parentId }
    val result = LinkedHashSet<Long>()
    val queue = ArrayDeque<Long>()
    queue.add(rootId)
    while (queue.isNotEmpty()) {
        val current = queue.removeFirst()
        if (result.add(current)) {
            byParent[current]?.forEach { child -> queue.add(child.id) }
        }
    }
    return result
}

internal fun buildCategoryTreeRows(nodes: List<CategoryRecord>): List<CategoryNodeDto> {
    val byParent = nodes.groupBy { it.parentId }
    fun build(parentId: Long): List<CategoryNodeDto> =
        byParent[parentId].orEmpty()
            .sortedWith(compareBy({ it.sort }, { it.id }))
            .map { node ->
                CategoryNodeDto(
                    id = node.id,
                    name = node.name,
                    parentId = node.parentId,
                    level = node.level,
                    iconUrl = node.iconUrl,
                    children = build(node.id),
                )
            }
    return build(0L)
}

private data class CardView(
    val product: ProductRecord,
    val skuRecords: List<SkuRecord>,
    val tags: List<String>,
    val priceMin: BigDecimal,
    val priceMax: BigDecimal,
    val stockTotal: Int,
)

class ProductQueryService(
    private val skuStockPort: SkuStockPort,
    private val activityOfferPort: ActivityOfferPort,
) : ProductQuery {

    // ==================== ProductQuery 跨模块实现 ====================

    override fun getSkuSnapshots(skuIds: Collection<Long>): Map<Long, SkuSnapshot> {
        val ids = skuIds.distinct()
        if (ids.isEmpty()) return emptyMap()
        val data = dbTxBlocking { loadSkuAndProductPairs(ids) }
        if (data.isEmpty()) return emptyMap()
        val stock = skuStockPort.availableStock(data.keys)
        val offers = activityOfferPort.bestOffers(data.keys)
        return data.mapValues { (skuId, pair) ->
            val sku = pair.first
            val product = pair.second
            SkuSnapshot(
                skuId = sku.id,
                productId = product.id,
                skuCode = sku.skuCode,
                productName = product.name,
                subtitle = product.subtitle,
                skuName = sku.name,
                specValues = sku.specValues,
                imageUrl = sku.imageUrl.ifBlank { product.mainImage },
                price = sku.price,
                marketPrice = sku.marketPrice,
                memberPrice = sku.memberPrice,
                costPrice = sku.costPrice,
                weight = sku.weight,
                productStatus = product.status,
                skuStatus = sku.status,
                categoryId = product.categoryId,
                brandId = product.brandId,
                unit = product.unit,
                stockAvailable = (stock[skuId] ?: 0).coerceAtLeast(0),
                perUserLimit = sku.perUserLimit,
                activityOffer = offers[skuId],
            )
        }
    }

    override fun getProduct(ids: Collection<Long>): Map<Long, ProductSnapshot> {
        val distinct = ids.distinct()
        if (distinct.isEmpty()) return emptyMap()
        return dbTxBlocking {
            PmsProductTable.selectAll()
                .where { (PmsProductTable.id inList distinct) and PmsProductTable.notDeleted() }
                .map { row ->
                    val p = mapProductRow(row)
                    ProductSnapshot(
                        id = p.id,
                        name = p.name,
                        subtitle = p.subtitle,
                        categoryId = p.categoryId,
                        brandId = p.brandId,
                        mainImage = p.mainImage,
                        status = p.status,
                        salesCount = p.salesCount,
                    )
                }
                .associateBy { it.id }
        }
    }

    override fun getProductCards(ids: Collection<Long>): List<ProductCard> {
        val ordered = ids.distinct()
        if (ordered.isEmpty()) return emptyList()
        val (products, skusByProduct) = dbTxBlocking {
            val rows = PmsProductTable.selectAll()
                .where {
                    (PmsProductTable.id inList ordered) and
                        (PmsProductTable.status eq 1.toShort()) and
                        PmsProductTable.notDeleted()
                }
                .map { mapProductRow(it) }
                .sortedBy { p -> ordered.indexOf(p.id) }
            rows to loadSkusByProduct(rows.map { it.id })
        }
        if (products.isEmpty()) return emptyList()
        return buildCardViews(products, skusByProduct).map { view ->
            ProductCard(
                id = view.product.id,
                name = view.product.name,
                subtitle = view.product.subtitle,
                mainImage = view.product.mainImage,
                priceMin = view.priceMin,
                priceMax = view.priceMax,
                marketPrice = view.product.marketPrice,
                salesCount = view.product.salesCount,
                stockTotal = view.stockTotal,
                tags = view.tags,
            )
        }
    }

    override fun getCategoryTree(): List<CategoryNode> {
        val rows = dbTxBlocking {
            PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.isShow eq 1.toShort()) and PmsCategoryTable.notDeleted() }
                .map { mapCategoryRow(it) }
        }
        return toCategoryNodes(rows)
    }

    private fun toCategoryNodes(rows: List<CategoryRecord>): List<CategoryNode> {
        val byParent = rows.groupBy { it.parentId }
        fun build(parentId: Long): List<CategoryNode> =
            byParent[parentId].orEmpty()
                .sortedWith(compareBy({ it.sort }, { it.id }))
                .map { node ->
                    CategoryNode(
                        id = node.id,
                        name = node.name,
                        parentId = node.parentId,
                        level = node.level,
                        iconUrl = node.iconUrl,
                        children = build(node.id),
                    )
                }
        return build(0L)
    }

    override fun addSales(skuId: Long, quantity: Int) {
        if (quantity <= 0) return
        dbTxBlocking {
            val skuRow = PmsProductSkuTable.selectAll()
                .where { (PmsProductSkuTable.id eq skuId) and PmsProductSkuTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: return@dbTxBlocking
            PmsProductSkuTable.updateAudited({
                (PmsProductSkuTable.id eq skuId) and PmsProductSkuTable.notDeleted()
            }) {
                it[PmsProductSkuTable.salesCount] = PmsProductSkuTable.salesCount + quantity
            }
            val productId = skuRow[PmsProductSkuTable.productId]
            PmsProductTable.updateAudited({
                (PmsProductTable.id eq productId) and PmsProductTable.notDeleted()
            }) {
                it[PmsProductTable.salesCount] = PmsProductTable.salesCount + quantity
            }
        }
    }

    override fun getReviewSummary(productId: Long): ReviewSummary = dbTxBlocking {
        val rows = loadShownReviews(productId)
        val count = rows.size
        val good = rows.count { it.rating >= 4 }
        val goodRate = if (count > 0) {
            BigDecimal(good).multiply(BigDecimal(100)).divide(BigDecimal(count), 2, RoundingMode.HALF_UP)
        } else {
            BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
        }
        val withImages = rows.filter { it.images.isNotEmpty() || it.appendImages.isNotEmpty() }
        val picked = (withImages + rows.filter { r -> withImages.none { it.id == r.id } }).take(3)
        ReviewSummary(
            reviewCount = count,
            goodRate = goodRate,
            topReviews = picked.map { r ->
                ReviewBrief(
                    id = r.id,
                    rating = r.rating,
                    content = r.content,
                    images = r.images,
                    userNickname = displayNickname(r.userNickname, r.isAnonymous),
                    appendContent = r.appendContent.takeIf { it.isNotBlank() },
                    createdAt = r.createdAt,
                )
            },
        )
    }

    override fun getReviewBriefById(reviewId: Long): ReviewBrief? = dbTxBlocking {
        PmsReviewTable.selectAll()
            .where { (PmsReviewTable.id eq reviewId) and PmsReviewTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { mapReviewRow(it) }
            ?.let { r ->
                ReviewBrief(
                    id = r.id,
                    rating = r.rating,
                    content = r.content,
                    images = r.images,
                    userNickname = displayNickname(r.userNickname, r.isAnonymous),
                    appendContent = r.appendContent.takeIf { it.isNotBlank() },
                    createdAt = r.createdAt,
                )
            }
    }

    override fun allSkuSnapshots(): List<SkuSnapshot> {
        val pairs = dbTxBlocking {
            val skus = PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.notDeleted() and PmsProductSkuTable.deletedAt.isNull() }
                .orderBy(PmsProductSkuTable.id to SortOrder.ASC)
                .map { mapSkuRow(it) }
            if (skus.isEmpty()) return@dbTxBlocking emptyList()
            val productIds = skus.map { it.productId }.distinct()
            val products = PmsProductTable.selectAll()
                .where { (PmsProductTable.id inList productIds) and PmsProductTable.notDeleted() }
                .map { mapProductRow(it) }
                .associateBy { it.id }
            skus.mapNotNull { sku -> products[sku.productId]?.let { sku to it } }
        }
        if (pairs.isEmpty()) return emptyList()
        val skuIds = pairs.map { it.first.id }
        val stock = skuStockPort.availableStock(skuIds)
        val offers = activityOfferPort.bestOffers(skuIds)
        return pairs.map { (sku, product) ->
            SkuSnapshot(
                skuId = sku.id,
                productId = product.id,
                skuCode = sku.skuCode,
                productName = product.name,
                subtitle = product.subtitle,
                skuName = sku.name,
                specValues = sku.specValues,
                imageUrl = sku.imageUrl.ifBlank { product.mainImage },
                price = sku.price,
                marketPrice = sku.marketPrice,
                memberPrice = sku.memberPrice,
                costPrice = sku.costPrice,
                weight = sku.weight,
                productStatus = product.status,
                skuStatus = sku.status,
                categoryId = product.categoryId,
                brandId = product.brandId,
                unit = product.unit,
                stockAvailable = (stock[sku.id] ?: 0).coerceAtLeast(0),
                perUserLimit = sku.perUserLimit,
                activityOffer = offers[sku.id],
            )
        }
    }

    // ==================== 前台商品读接口 ====================

    suspend fun publicCategoryTree(): List<CategoryNodeDto> {
        val rows = dbQuery {
            PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.isShow eq 1.toShort()) and PmsCategoryTable.notDeleted() }
                .map { mapCategoryRow(it) }
        }
        return buildCategoryTreeRows(rows)
    }

    suspend fun listProducts(
        keyword: String?,
        categoryId: Long?,
        brandId: Long?,
        minPrice: String?,
        maxPrice: String?,
        sort: String?,
        attrs: String?,
        query: PageQuery,
    ): PageResult<ProductCardDto> {
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        if (kw != null && kw.length > 50) paramError("关键词长度不能超过 50", "keyword")
        if (kw != null && kw.length >= 2) {
            runCatching {
                dbTx {
                    PmsSearchLogTable.insertAudited {
                        it[PmsSearchLogTable.keyword] = kw.take(64)
                        it[PmsSearchLogTable.userId] = 0L
                    }
                }
            }
        }
        val minP = minPrice?.trim()?.takeIf { it.isNotEmpty() }?.let { parseAmount(it, "minPrice") }
        val maxP = maxPrice?.trim()?.takeIf { it.isNotEmpty() }?.let { parseAmount(it, "maxPrice") }
        if (minP != null && maxP != null && minP > maxP) paramError("最低价不能高于最高价", "minPrice")
        val attrFilters = parseAttrFilters(attrs)

        val (products, skusByProduct) = dbQuery {
            val categories = PmsCategoryTable.selectAll()
                .where { PmsCategoryTable.notDeleted() }
                .map { mapCategoryRow(it) }
            val categoryIds = categoryId?.let { collectCategoryIds(categories, it) }
            if (categoryIds != null && categoryIds.isEmpty()) {
                return@dbQuery emptyList<ProductRecord>() to emptyMap<Long, List<SkuRecord>>()
            }
            var allowedByAttrs: Set<Long>? = null
            if (attrFilters.isNotEmpty()) {
                val deletedAttrIds = PmsAttributeTable.selectAll()
                    .where { PmsAttributeTable.id inList attrFilters.keys.toList() }
                    .filter { it[PmsAttributeTable.isDeleted] == 1.toShort() }
                    .map { it[PmsAttributeTable.id] }
                    .toSet()
                if (deletedAttrIds.isNotEmpty()) {
                    return@dbQuery emptyList<ProductRecord>() to emptyMap<Long, List<SkuRecord>>()
                }
                var current: Set<Long>? = null
                for ((attrId, values) in attrFilters) {
                    val ids = PmsProductAttributeTable.selectAll()
                        .where {
                            (PmsProductAttributeTable.attributeId eq attrId) and
                                (PmsProductAttributeTable.attributeValue inList values) and
                                PmsProductAttributeTable.notDeleted()
                        }
                        .map { it[PmsProductAttributeTable.productId] }
                        .toSet()
                    current = current?.intersect(ids) ?: ids
                    if (current.isEmpty()) break
                }
                allowedByAttrs = current ?: emptySet()
                if (allowedByAttrs.isEmpty()) {
                    return@dbQuery emptyList<ProductRecord>() to emptyMap<Long, List<SkuRecord>>()
                }
            }

            var cond: Op<Boolean> = (PmsProductTable.status eq 1.toShort()) and PmsProductTable.notDeleted()
            if (kw != null) {
                val likePattern = "%$kw%"
                var kwCond: Op<Boolean> = (PmsProductTable.name like likePattern) or (PmsProductTable.subtitle like likePattern)
                val matchedCategoryIds = categories.filter { it.name.contains(kw, ignoreCase = true) }.map { it.id }
                if (matchedCategoryIds.isNotEmpty()) {
                    kwCond = kwCond or (PmsProductTable.categoryId inList matchedCategoryIds)
                }
                val matchedBrandIds = PmsBrandTable.selectAll()
                    .where { (PmsBrandTable.name like likePattern) and PmsBrandTable.notDeleted() }
                    .map { it[PmsBrandTable.id] }
                if (matchedBrandIds.isNotEmpty()) {
                    kwCond = kwCond or (PmsProductTable.brandId inList matchedBrandIds)
                }
                cond = cond and kwCond
            }
            if (categoryIds != null) {
                cond = cond and (PmsProductTable.categoryId inList categoryIds.toList())
            }
            if (brandId != null) {
                cond = cond and (PmsProductTable.brandId eq brandId)
            }
            if (minP != null && maxP != null) {
                cond = cond and (PmsProductTable.priceMax greaterEq minP) and (PmsProductTable.priceMin lessEq maxP)
            } else if (minP != null) {
                cond = cond and (PmsProductTable.priceMin greaterEq minP)
            } else if (maxP != null) {
                cond = cond and (PmsProductTable.priceMax lessEq maxP)
            }
            val allowed = allowedByAttrs
            if (allowed != null) {
                cond = cond and (PmsProductTable.id inList allowed.toList())
            }
            val rows = PmsProductTable.selectAll()
                .where { cond }
                .orderBy(PmsProductTable.id to SortOrder.ASC)
                .limit(2000)
                .map { mapProductRow(it) }
            rows to loadSkusByProduct(rows.map { it.id })
        }
        if (products.isEmpty()) return PageResult.empty<ProductCardDto>(query)

        val cards = buildCardViews(products, skusByProduct)
        val sorted = when (sort?.trim()?.lowercase()) {
            "sales" -> cards.sortedWith(compareByDescending<CardView> { it.product.salesCount }.thenBy { it.product.id })
            "priceasc" -> cards.sortedWith(compareBy<CardView> { it.priceMin }.thenBy { it.product.id })
            "pricedesc" -> cards.sortedWith(compareByDescending<CardView> { it.priceMin }.thenBy { it.product.id })
            "newest" -> cards.sortedWith(compareByDescending<CardView> { it.product.createdAt }.thenByDescending { it.product.id })
            else -> sortByDefault(cards)
        }
        val total = sorted.size.toLong()
        val from = query.offset.coerceAtMost(total).toInt()
        val to = (from + query.safeSize).coerceAtMost(sorted.size)
        val slice = if (from >= sorted.size) emptyList() else sorted.subList(from, to).map { toCardDto(it) }
        return PageResult.of(slice, total, query)
    }

    private fun sortByDefault(cards: List<CardView>): List<CardView> {
        val maxSales = cards.maxOf { it.product.salesCount }.coerceAtLeast(1).toDouble()
        val maxStock = cards.maxOf { it.stockTotal }.coerceAtLeast(1).toDouble()
        return cards.sortedWith(
            compareByDescending<CardView> { view ->
                val sales = view.product.salesCount / maxSales
                val fresh = if (view.product.isNew) 1.0 else 0.0
                val stock = view.stockTotal / maxStock
                sales * 0.4 + fresh * 0.3 + stock * 0.3
            }.thenByDescending { it.product.salesCount }.thenBy { it.product.id }
        )
    }

    private fun parseAttrFilters(raw: String?): Map<Long, List<String>> {
        if (raw.isNullOrBlank()) return emptyMap()
        val result = LinkedHashMap<Long, MutableList<String>>()
        raw.split(",").forEach { segment ->
            val part = segment.trim()
            if (part.isEmpty()) return@forEach
            val idx = part.indexOf(':')
            if (idx <= 0) paramError("属性筛选格式不正确", "attrs")
            val attrId = part.substring(0, idx).trim().toLongOrNull()
                ?: paramError("属性筛选格式不正确", "attrs")
            val value = part.substring(idx + 1).trim()
            if (value.isNotEmpty()) {
                result.getOrPut(attrId) { mutableListOf() }.add(value)
            }
        }
        return result
    }

    suspend fun batchProducts(ids: List<Long>): List<ProductCardDto> {
        val ordered = ids.distinct()
        if (ordered.isEmpty()) return emptyList()
        val (products, skusByProduct) = dbQuery {
            val rows = PmsProductTable.selectAll()
                .where {
                    (PmsProductTable.id inList ordered) and
                        (PmsProductTable.status eq 1.toShort()) and
                        PmsProductTable.notDeleted()
                }
                .map { mapProductRow(it) }
                .sortedBy { p -> ordered.indexOf(p.id) }
            rows to loadSkusByProduct(rows.map { it.id })
        }
        if (products.isEmpty()) return emptyList()
        return buildCardViews(products, skusByProduct).map { toCardDto(it) }
    }

    suspend fun recommendProducts(type: String?, limit: Int?): List<ProductCardDto> {
        val kind = type?.trim()?.lowercase()?.takeIf { it.isNotEmpty() } ?: "forYou"
        if (kind !in setOf("new", "hot", "foryou")) paramError("推荐类型不合法", "type")
        val safeLimit = when {
            limit == null || limit <= 0 -> 8
            limit > 50 -> 50
            else -> limit
        }
        val products = dbQuery {
            val rows = PmsProductTable.selectAll()
                .where { (PmsProductTable.status eq 1.toShort()) and PmsProductTable.notDeleted() }
            when (kind) {
                "new" -> rows.orderBy(
                    PmsProductTable.isNew to SortOrder.DESC,
                    PmsProductTable.createdAt to SortOrder.DESC,
                    PmsProductTable.id to SortOrder.DESC,
                )
                "hot" -> rows.orderBy(
                    PmsProductTable.salesCount to SortOrder.DESC,
                    PmsProductTable.id to SortOrder.ASC,
                )
                else -> rows.orderBy(
                    PmsProductTable.isRecommend to SortOrder.DESC,
                    PmsProductTable.salesCount to SortOrder.DESC,
                    PmsProductTable.id to SortOrder.ASC,
                )
            }.limit(safeLimit).map { mapProductRow(it) }
        }
        if (products.isEmpty()) return emptyList()
        val skusByProduct = dbQuery { loadSkusByProduct(products.map { it.id }) }
        return buildCardViews(products, skusByProduct).map { toCardDto(it) }
    }

    suspend fun productDetail(id: Long): ProductDetailDto {
        val bundle = dbQuery {
            val product = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.let { mapProductRow(it) }
                ?: bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            val categoryName = PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.id eq product.categoryId) and PmsCategoryTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.get(PmsCategoryTable.name)
                .orEmpty()
            val brandName = PmsBrandTable.selectAll()
                .where { (PmsBrandTable.id eq product.brandId) and PmsBrandTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.get(PmsBrandTable.name)
                .orEmpty()
            val detailRow = PmsProductDetailTable.selectAll()
                .where { (PmsProductDetailTable.productId eq id) and PmsProductDetailTable.notDeleted() }
                .limit(1)
                .firstOrNull()
            val detailHtml = detailRow?.get(PmsProductDetailTable.detailHtml).orEmpty()
            val detailImages = decodeStringList(detailRow?.get(PmsProductDetailTable.imagesJson))
            val skus = PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.productId eq id) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .orderBy(PmsProductSkuTable.sort to SortOrder.ASC, PmsProductSkuTable.id to SortOrder.ASC)
                .map { mapSkuRow(it) }
            val attributes = loadProductAttributes(id)
            val reviews = loadShownReviews(id)
            ProductDetailBundle(product, categoryName, brandName, detailHtml, detailImages, skus, attributes, reviews)
        }
        val skuIds = bundle.skus.map { it.id }
        val stock: Map<Long, Int> = if (skuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(skuIds)
        val offers: Map<Long, SkuActivityOffer> = if (skuIds.isEmpty()) emptyMap() else activityOfferPort.bestOffers(skuIds)
        val skuDtos = bundle.skus.map { toSkuDto(it, bundle.product.mainImage, stock, offers) }
        val images = (listOf(bundle.product.mainImage) + bundle.detailImages)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
        val tags = productTags(bundle.product, bundle.skus, offers)
        val enabledSkus = bundle.skus.filter { it.status == 1 }
        val soldOut = bundle.skus.sumOf { (stock[it.id] ?: 0).coerceAtLeast(0) } <= 0
        val memberPriceMin = enabledSkus.map { it.memberPrice }.filter { it.signum() > 0 }.minOrNull()
            ?: bundle.skus.map { it.memberPrice }.filter { it.signum() > 0 }.minOrNull()
            ?: BigDecimal.ZERO
        return ProductDetailDto(
            id = bundle.product.id,
            name = bundle.product.name,
            subtitle = bundle.product.subtitle,
            productNo = bundle.product.productNo,
            categoryId = bundle.product.categoryId,
            categoryName = bundle.categoryName,
            brandId = bundle.product.brandId,
            brandName = bundle.brandName,
            mainImage = bundle.product.mainImage,
            images = images,
            videoUrl = bundle.product.videoUrl,
            priceMin = formatAmount(bundle.product.priceMin),
            priceMax = formatAmount(bundle.product.priceMax),
            marketPrice = formatAmount(bundle.product.marketPrice),
            memberPriceMin = formatAmount(memberPriceMin),
            serviceTags = bundle.product.serviceTags,
            specs = bundle.product.specs,
            skus = skuDtos,
            attributes = bundle.attributes,
            detailHtml = bundle.detailHtml,
            detailImages = bundle.detailImages,
            tags = tags,
            isNew = bundle.product.isNew,
            isHot = bundle.product.isHot,
            soldOut = soldOut,
            reviewSummary = toSummaryDto(bundle.reviews),
            status = bundle.product.status,
        )
    }

    suspend fun productSkus(id: Long): List<SkuDto> {
        val bundle = dbQuery {
            val product = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.let { mapProductRow(it) }
                ?: bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            val skus = PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.productId eq id) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .orderBy(PmsProductSkuTable.sort to SortOrder.ASC, PmsProductSkuTable.id to SortOrder.ASC)
                .map { mapSkuRow(it) }
            product to skus
        }
        val skus = bundle.second
        val skuIds = skus.map { it.id }
        val stock: Map<Long, Int> = if (skuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(skuIds)
        val offers: Map<Long, SkuActivityOffer> = if (skuIds.isEmpty()) emptyMap() else activityOfferPort.bestOffers(skuIds)
        return skus.map { toSkuDto(it, bundle.first.mainImage, stock, offers) }
    }

    suspend fun reviewSummaryDto(productId: Long): ReviewSummaryDto = dbQuery {
        toSummaryDto(loadShownReviews(productId))
    }

    internal suspend fun findProductRecord(id: Long): ProductRecord? = dbQuery {
        PmsProductTable.selectAll()
            .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { mapProductRow(it) }
    }

    // ==================== 内部辅助 ====================

    private data class ProductDetailBundle(
        val product: ProductRecord,
        val categoryName: String,
        val brandName: String,
        val detailHtml: String,
        val detailImages: List<String>,
        val skus: List<SkuRecord>,
        val attributes: List<ProductAttrItemDto>,
        val reviews: List<ReviewRecord>,
    )

    private fun loadSkuAndProductPairs(ids: List<Long>): Map<Long, Pair<SkuRecord, ProductRecord>> {
        val skus = PmsProductSkuTable.selectAll()
            .where {
                (PmsProductSkuTable.id inList ids) and
                    PmsProductSkuTable.notDeleted() and
                    PmsProductSkuTable.deletedAt.isNull()
            }
            .map { mapSkuRow(it) }
        if (skus.isEmpty()) return emptyMap()
        val productIds = skus.map { it.productId }.distinct()
        val products = PmsProductTable.selectAll()
            .where { (PmsProductTable.id inList productIds) and PmsProductTable.notDeleted() }
            .map { mapProductRow(it) }
            .associateBy { it.id }
        return skus.mapNotNull { sku -> products[sku.productId]?.let { sku.id to (sku to it) } }.toMap()
    }

    private fun loadSkusByProduct(productIds: List<Long>): Map<Long, List<SkuRecord>> {
        if (productIds.isEmpty()) return emptyMap()
        return PmsProductSkuTable.selectAll()
            .where {
                (PmsProductSkuTable.productId inList productIds) and
                    PmsProductSkuTable.notDeleted() and
                    PmsProductSkuTable.deletedAt.isNull()
            }
            .orderBy(PmsProductSkuTable.sort to SortOrder.ASC, PmsProductSkuTable.id to SortOrder.ASC)
            .map { mapSkuRow(it) }
            .groupBy { it.productId }
    }

    private fun loadProductAttributes(productId: Long): List<ProductAttrItemDto> {
        val rows = PmsProductAttributeTable.selectAll()
            .where { (PmsProductAttributeTable.productId eq productId) and PmsProductAttributeTable.notDeleted() }
            .orderBy(PmsProductAttributeTable.id to SortOrder.ASC)
            .map { it to mapAttrRow(it) }
        if (rows.isEmpty()) return emptyList()
        val attrIds = rows.map { it.second.attributeId }.distinct()
        val deletedAttrIds = PmsAttributeTable.selectAll()
            .where { PmsAttributeTable.id inList attrIds }
            .filter { it[PmsAttributeTable.isDeleted] == 1.toShort() }
            .map { it[PmsAttributeTable.id] }
            .toSet()
        return rows.map { it.second }
            .filter { it.attributeId !in deletedAttrIds }
            .map { ProductAttrItemDto(id = it.attributeId, name = it.attributeName, value = it.attributeValue) }
    }

    private data class AttrTemp(
        val attributeId: Long,
        val attributeName: String,
        val attributeValue: String,
    )

    private fun mapAttrRow(row: ResultRow): AttrTemp = AttrTemp(
        attributeId = row[PmsProductAttributeTable.attributeId],
        attributeName = row[PmsProductAttributeTable.attributeName],
        attributeValue = row[PmsProductAttributeTable.attributeValue],
    )

    private fun loadShownReviews(productId: Long): List<ReviewRecord> =
        PmsReviewTable.selectAll()
            .where {
                (PmsReviewTable.productId eq productId) and
                    (PmsReviewTable.isShow eq 1.toShort()) and
                    (PmsReviewTable.auditStatus eq 0.toShort()) and
                    PmsReviewTable.notDeleted()
            }
            .orderBy(PmsReviewTable.createdAt to SortOrder.DESC, PmsReviewTable.id to SortOrder.DESC)
            .map { mapReviewRow(it) }

    private fun toSummaryDto(rows: List<ReviewRecord>): ReviewSummaryDto {
        val total = rows.size
        val good = rows.count { it.rating >= 4 }
        val goodRate = if (total > 0) {
            BigDecimal(good).multiply(BigDecimal(100)).divide(BigDecimal(total), 2, RoundingMode.HALF_UP).toPlainString()
        } else {
            "0.00"
        }
        val ratingCounts = LinkedHashMap<String, Int>()
        (5 downTo 1).forEach { star -> ratingCounts[star.toString()] = rows.count { it.rating == star } }
        val withImage = rows.count { it.images.isNotEmpty() || it.appendImages.isNotEmpty() }
        return ReviewSummaryDto(
            reviewCount = total,
            goodRate = goodRate,
            ratingCounts = ratingCounts,
            withImageCount = withImage,
        )
    }

    private fun buildCardViews(
        products: List<ProductRecord>,
        skusByProduct: Map<Long, List<SkuRecord>>,
    ): List<CardView> {
        val allSkus = products.flatMap { skusByProduct[it.id].orEmpty() }
        val skuIds = allSkus.map { it.id }
        val stock: Map<Long, Int> = if (skuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(skuIds)
        val offers: Map<Long, SkuActivityOffer> = if (skuIds.isEmpty()) emptyMap() else activityOfferPort.bestOffers(skuIds)
        return products.map { product ->
            val skus = skusByProduct[product.id].orEmpty()
            val enabled = skus.filter { it.status == 1 }
            val stockTotal = skus.sumOf { (stock[it.id] ?: 0).coerceAtLeast(0) }
            val priceSource = if (enabled.isNotEmpty()) enabled else skus
            val priceMin = priceSource.minOfOrNull { it.price } ?: product.priceMin
            val priceMax = priceSource.maxOfOrNull { it.price } ?: product.priceMax
            CardView(
                product = product,
                skuRecords = enabled,
                tags = productTags(product, skus, offers),
                priceMin = priceMin,
                priceMax = priceMax,
                stockTotal = stockTotal,
            )
        }
    }

    private fun productTags(
        product: ProductRecord,
        skus: List<SkuRecord>,
        offers: Map<Long, SkuActivityOffer>,
    ): List<String> {
        val enabledOffers = skus.filter { it.status == 1 }.mapNotNull { offers[it.id] }
        val hasOffer = enabledOffers.isNotEmpty()
        val offerType = enabledOffers.minByOrNull { it.activityPrice }?.activityType
        return buildProductTags(
            isNew = product.isNew,
            isHot = product.isHot,
            hasOffer = hasOffer,
            offerType = offerType,
            serviceTags = product.serviceTags,
        )
    }

    private fun toCardDto(view: CardView): ProductCardDto = ProductCardDto(
        id = view.product.id,
        name = view.product.name,
        subtitle = view.product.subtitle,
        mainImage = view.product.mainImage,
        priceMin = formatAmount(view.priceMin),
        priceMax = formatAmount(view.priceMax),
        marketPrice = formatAmount(view.product.marketPrice),
        salesCount = view.product.salesCount,
        stockTotal = view.stockTotal,
        tags = view.tags,
        soldOut = view.stockTotal <= 0,
        isNew = view.product.isNew,
        isHot = view.product.isHot,
    )

    private fun toSkuDto(
        sku: SkuRecord,
        productMainImage: String,
        stock: Map<Long, Int>,
        offers: Map<Long, SkuActivityOffer>,
    ): SkuDto {
        val offer = offers[sku.id]
        val available = (stock[sku.id] ?: 0).coerceAtLeast(0)
        return SkuDto(
            id = sku.id,
            skuCode = sku.skuCode,
            name = sku.name,
            specValues = sku.specValues,
            price = formatAmount(sku.price),
            marketPrice = formatAmount(sku.marketPrice),
            memberPrice = formatAmount(sku.memberPrice),
            activityPrice = offer?.activityPrice?.let { formatAmount(it) },
            activityId = offer?.activityId,
            activityName = offer?.activityName,
            activityType = offer?.activityType,
            activityEndAt = offer?.endAt?.let { TimeUtils.formatIso(it) },
            effectivePrice = formatAmount(PricingRules.effectiveUnitPrice(sku.price, sku.memberPrice, offer?.activityPrice)),
            stockAvailable = available,
            stockStatus = stockStatusOf(available),
            imageUrl = sku.imageUrl.ifBlank { productMainImage },
            perUserLimit = sku.perUserLimit,
            activityLimitPerUser = offer?.limitPerUser ?: 0,
            status = sku.status,
        )
    }
}
