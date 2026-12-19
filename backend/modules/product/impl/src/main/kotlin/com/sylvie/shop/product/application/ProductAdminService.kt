package com.sylvie.shop.product.application

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.BizNoGenerator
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
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.softDeleteWhere
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.web.FileResult
import com.sylvie.shop.product.api.spi.ProductOrderUsagePort
import com.sylvie.shop.product.api.spi.SkuStockPort
import com.sylvie.shop.product.infrastructure.PmsAttributeTable
import com.sylvie.shop.product.infrastructure.PmsBrandTable
import com.sylvie.shop.product.infrastructure.PmsCategoryTable
import com.sylvie.shop.product.infrastructure.PmsProductAttributeTable
import com.sylvie.shop.product.infrastructure.PmsProductDetailTable
import com.sylvie.shop.product.infrastructure.PmsProductSkuTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory
import java.math.BigDecimal
import java.time.format.DateTimeFormatter

private data class ValidatedSkuInput(
    val existingId: Long?,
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
    val initialStock: Int,
)

private data class ValidatedAttribute(
    val attributeId: Long,
    val attributeName: String,
    val value: String,
)

private data class ValidatedProductInput(
    val name: String,
    val subtitle: String,
    val categoryId: Long,
    val brandId: Long,
    val unit: String,
    val weight: BigDecimal,
    val mainImage: String,
    val videoUrl: String,
    val serviceTags: List<String>,
    val detailHtml: String,
    val detailImages: List<String>,
    val isNew: Boolean,
    val isHot: Boolean,
    val isRecommend: Boolean,
    val sort: Int,
    val status: Int,
    val specTemplateId: Long,
    val specs: List<SpecDimensionDto>,
    val skus: List<ValidatedSkuInput>,
    val attributes: List<ValidatedAttribute>,
)

private data class NewSkuStock(
    val skuId: Long,
    val initialStock: Int,
)

private data class PersistResult(
    val productId: Long,
    val newSkus: List<NewSkuStock>,
)

private data class RawImportRow(
    val index: Int,
    val cols: List<String>,
)

private data class DetailBundle(
    val product: ProductRecord,
    val categoryName: String,
    val brandName: String,
    val detailHtml: String,
    val detailImages: List<String>,
    val skus: List<SkuRecord>,
    val attributes: List<ProductAttrItemDto>,
)

class ProductAdminService(
    private val skuStockPort: SkuStockPort,
    private val productOrderUsagePort: ProductOrderUsagePort,
    private val bizNoGenerator: BizNoGenerator,
) {
    private val log = LoggerFactory.getLogger(ProductAdminService::class.java)

    // ==================== 商品列表 / 详情 ====================

    suspend fun listProducts(
        keyword: String?,
        categoryId: Long?,
        brandId: Long?,
        status: Int?,
        minStock: Int?,
        maxStock: Int?,
        query: PageQuery,
    ): PageResult<AdminProductItemDto> {
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        if (kw != null && kw.length > 50) paramError("关键词长度不能超过 50", "keyword")
        if (minStock != null && minStock < 0) paramError("最低库存不能小于 0", "minStock")
        if (maxStock != null && maxStock < 0) paramError("最高库存不能小于 0", "maxStock")
        if (minStock != null && maxStock != null && minStock > maxStock) paramError("最低库存不能大于最高库存", "minStock")

        val loaded = dbQuery {
            val categories = PmsCategoryTable.selectAll()
                .where { PmsCategoryTable.notDeleted() }
                .map { mapCategoryRow(it) }
            val categoryNameMap = categories.associate { it.id to it.name }.toMutableMap()
            val categoryIds = categoryId?.let { collectCategoryIds(categories, it) }
            val brands = PmsBrandTable.selectAll()
                .where { PmsBrandTable.notDeleted() }
                .map { it[PmsBrandTable.id] to it[PmsBrandTable.name] }
            val brandNameMap = brands.toMap().toMutableMap()

            fun baseCond(): Op<Boolean> {
                var cond: Op<Boolean> = PmsProductTable.notDeleted()
                if (kw != null) {
                    val likePattern = "%$kw%"
                    var kwCond: Op<Boolean> = (PmsProductTable.name like likePattern) or
                        (PmsProductTable.subtitle like likePattern) or
                        (PmsProductTable.productNo like likePattern)
                    val matchedCatIds = categories.filter { it.name.contains(kw, ignoreCase = true) }.map { it.id }
                    if (matchedCatIds.isNotEmpty()) kwCond = kwCond or (PmsProductTable.categoryId inList matchedCatIds)
                    val matchedBrandIds = brands.filter { (_, name) -> name.contains(kw, ignoreCase = true) }.map { it.first }
                    if (matchedBrandIds.isNotEmpty()) kwCond = kwCond or (PmsProductTable.brandId inList matchedBrandIds)
                    cond = cond and kwCond
                }
                if (categoryIds != null) {
                    if (categoryIds.isEmpty()) {
                        cond = cond and (PmsProductTable.id eq -1L)
                    } else {
                        cond = cond and (PmsProductTable.categoryId inList categoryIds.toList())
                    }
                }
                if (brandId != null) cond = cond and (PmsProductTable.brandId eq brandId)
                if (status != null) cond = cond and (PmsProductTable.status eq status.toShort())
                return cond
            }

            val products = PmsProductTable.selectAll()
                .where { baseCond() }
                .orderBy(PmsProductTable.createdAt to SortOrder.DESC, PmsProductTable.id to SortOrder.DESC)
                .map { mapProductRow(it) }
            val skusByProduct: Map<Long, List<SkuRecord>> = if (products.isEmpty()) emptyMap() else {
                PmsProductSkuTable.selectAll()
                    .where {
                        (PmsProductSkuTable.productId inList products.map { it.id }) and
                            PmsProductSkuTable.notDeleted() and
                            PmsProductSkuTable.deletedAt.isNull()
                    }
                    .map { mapSkuRow(it) }
                    .groupBy { it.productId }
            }
            val missingBrandIds = products.map { it.brandId }.distinct().filter { it !in brandNameMap }
            if (missingBrandIds.isNotEmpty()) {
                PmsBrandTable.selectAll()
                    .where { PmsBrandTable.id inList missingBrandIds }
                    .forEach { row -> brandNameMap[row[PmsBrandTable.id]] = row[PmsBrandTable.name] }
            }
            val missingCatIds = products.map { it.categoryId }.distinct().filter { it !in categoryNameMap }
            if (missingCatIds.isNotEmpty()) {
                PmsCategoryTable.selectAll()
                    .where { PmsCategoryTable.id inList missingCatIds }
                    .forEach { row -> categoryNameMap[row[PmsCategoryTable.id]] = row[PmsCategoryTable.name] }
            }
            LoadedProductList(products, skusByProduct, categoryNameMap, brandNameMap)
        }

        val allSkuIds = loaded.skusByProduct.values.flatMap { list -> list.map { it.id } }
        val stockMap: Map<Long, Int> = if (allSkuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(allSkuIds)
        val items = loaded.products.map { product ->
            val skus = loaded.skusByProduct[product.id].orEmpty()
            val stockTotal = skus.sumOf { (stockMap[it.id] ?: 0).coerceAtLeast(0) }
            AdminProductItemDto(
                id = product.id,
                productNo = product.productNo,
                name = product.name,
                subtitle = product.subtitle,
                mainImage = product.mainImage,
                categoryId = product.categoryId,
                categoryName = loaded.categoryNameMap[product.categoryId].orEmpty(),
                brandId = product.brandId,
                brandName = loaded.brandNameMap[product.brandId].orEmpty(),
                priceMin = formatAmount(product.priceMin),
                priceMax = formatAmount(product.priceMax),
                stockTotal = stockTotal,
                salesCount = product.salesCount,
                status = product.status,
                isNew = product.isNew,
                isHot = product.isHot,
                isRecommend = product.isRecommend,
                skuCount = skus.size,
                createdAt = TimeUtils.formatIso(product.createdAt) ?: "",
            )
        }
        val filtered = items.filter { item ->
            (minStock == null || item.stockTotal >= minStock) && (maxStock == null || item.stockTotal <= maxStock)
        }
        val total = filtered.size.toLong()
        val from = query.offset.coerceAtMost(total).toInt()
        val to = (from + query.safeSize).coerceAtMost(filtered.size)
        val slice = if (from >= filtered.size) emptyList() else filtered.subList(from, to)
        return PageResult.of(slice, total, query)
    }

    private data class LoadedProductList(
        val products: List<ProductRecord>,
        val skusByProduct: Map<Long, List<SkuRecord>>,
        val categoryNameMap: Map<Long, String>,
        val brandNameMap: Map<Long, String>,
    )

    suspend fun getProduct(id: Long): AdminProductDetailDto {
        val bundle = dbQuery { loadDetailBundle(id) }
        return toAdminDetail(bundle)
    }

    private fun loadDetailBundle(id: Long): DetailBundle {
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
        val attrRows = PmsProductAttributeTable.selectAll()
            .where { (PmsProductAttributeTable.productId eq id) and PmsProductAttributeTable.notDeleted() }
            .orderBy(PmsProductAttributeTable.id to SortOrder.ASC)
            .map {
                Triple(
                    it[PmsProductAttributeTable.attributeId],
                    it[PmsProductAttributeTable.attributeName],
                    it[PmsProductAttributeTable.attributeValue],
                )
            }
        val deletedAttrIds = if (attrRows.isEmpty()) emptySet() else PmsAttributeTable.selectAll()
            .where { PmsAttributeTable.id inList attrRows.map { it.first }.distinct() }
            .filter { it[PmsAttributeTable.isDeleted] == 1.toShort() }
            .map { it[PmsAttributeTable.id] }
            .toSet()
        val attributes = attrRows.filter { it.first !in deletedAttrIds }
            .map { ProductAttrItemDto(id = it.first, name = it.second, value = it.third) }
        return DetailBundle(product, categoryName, brandName, detailHtml, detailImages, skus, attributes)
    }

    private fun toAdminDetail(bundle: DetailBundle): AdminProductDetailDto {
        val skuIds = bundle.skus.map { it.id }
        val stock: Map<Long, Int> = if (skuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(skuIds)
        val skus = bundle.skus.map { sku ->
            val available = (stock[sku.id] ?: 0).coerceAtLeast(0)
            AdminSkuDto(
                id = sku.id,
                skuCode = sku.skuCode,
                name = sku.name,
                specValues = sku.specValues,
                price = formatAmount(sku.price),
                marketPrice = formatAmount(sku.marketPrice),
                memberPrice = formatAmount(sku.memberPrice),
                costPrice = formatAmount(sku.costPrice),
                weight = formatWeight(sku.weight),
                barcode = sku.barcode,
                imageUrl = sku.imageUrl,
                perUserLimit = sku.perUserLimit,
                status = sku.status,
                sort = sku.sort,
                stockAvailable = available,
                initialStock = available,
            )
        }
        val totalStock = bundle.skus.sumOf { (stock[it.id] ?: 0).coerceAtLeast(0) }
        return AdminProductDetailDto(
            id = bundle.product.id,
            productNo = bundle.product.productNo,
            name = bundle.product.name,
            subtitle = bundle.product.subtitle,
            categoryId = bundle.product.categoryId,
            categoryName = bundle.categoryName,
            brandId = bundle.product.brandId,
            brandName = bundle.brandName,
            unit = bundle.product.unit,
            weight = formatWeight(bundle.product.weight),
            mainImage = bundle.product.mainImage,
            videoUrl = bundle.product.videoUrl,
            serviceTags = bundle.product.serviceTags,
            priceMin = formatAmount(bundle.product.priceMin),
            priceMax = formatAmount(bundle.product.priceMax),
            marketPrice = formatAmount(bundle.product.marketPrice),
            stockTotal = totalStock,
            salesCount = bundle.product.salesCount,
            status = bundle.product.status,
            auditStatus = bundle.product.auditStatus,
            isNew = bundle.product.isNew,
            isHot = bundle.product.isHot,
            isRecommend = bundle.product.isRecommend,
            sort = bundle.product.sort,
            specTemplateId = bundle.product.specTemplateId,
            specs = bundle.product.specs,
            detailHtml = bundle.detailHtml,
            detailImages = bundle.detailImages,
            attributes = bundle.attributes,
            skus = skus,
            createdAt = TimeUtils.formatIso(bundle.product.createdAt) ?: "",
            updatedAt = TimeUtils.formatIso(bundle.product.updatedAt),
        )
    }

    // ==================== 新增 / 编辑 / 删除 ====================

    suspend fun createProduct(req: ProductSaveRequest): AdminProductDetailDto {
        val persisted = dbTx {
            val validated = validateProductInput(req, emptyList())
            ensureSkuCodesUnique(validated.skus)
            val prices = aggregatePrices(validated.skus)
            val stockTotal = validated.skus.sumOf { it.initialStock }
            val productNo = "SP" + bizNoGenerator.next("")
            val productId = PmsProductTable.insertAudited {
                it[PmsProductTable.productNo] = productNo.take(32)
                it[PmsProductTable.name] = validated.name
                it[PmsProductTable.subtitle] = validated.subtitle
                it[PmsProductTable.categoryId] = validated.categoryId
                it[PmsProductTable.brandId] = validated.brandId
                it[PmsProductTable.unit] = validated.unit
                it[PmsProductTable.weight] = validated.weight
                it[PmsProductTable.mainImage] = validated.mainImage
                it[PmsProductTable.videoUrl] = validated.videoUrl
                it[PmsProductTable.serviceTagsJson] = ProductJson.encode(validated.serviceTags)
                it[PmsProductTable.priceMin] = prices.first
                it[PmsProductTable.priceMax] = prices.second
                it[PmsProductTable.marketPrice] = prices.third
                it[PmsProductTable.stockTotal] = stockTotal
                it[PmsProductTable.salesCount] = 0
                it[PmsProductTable.status] = validated.status.toShort()
                it[PmsProductTable.auditStatus] = 0.toShort()
                it[PmsProductTable.isNew] = (if (validated.isNew) 1 else 0).toShort()
                it[PmsProductTable.isHot] = (if (validated.isHot) 1 else 0).toShort()
                it[PmsProductTable.isRecommend] = (if (validated.isRecommend) 1 else 0).toShort()
                it[PmsProductTable.sort] = validated.sort
                it[PmsProductTable.specTemplateId] = validated.specTemplateId
                it[PmsProductTable.specsJson] = validated.specs.takeIf { it.isNotEmpty() }?.let { s -> ProductJson.encode(s) }
            } get PmsProductTable.id
            insertDetail(productId, validated)
            val newSkus = insertSkus(productId, validated.skus)
            insertAttributes(productId, validated.attributes)
            PersistResult(productId, newSkus)
        }
        initializeStocks(persisted)
        refreshStockTotal(persisted.productId)
        return getProduct(persisted.productId)
    }

    suspend fun updateProduct(id: Long, req: ProductSaveRequest): AdminProductDetailDto {
        val persisted = dbTx {
            PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            val existingSkus = PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.productId eq id) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .orderBy(PmsProductSkuTable.sort to SortOrder.ASC, PmsProductSkuTable.id to SortOrder.ASC)
                .map { mapSkuRow(it) }
            val validated = validateProductInput(req, existingSkus)
            val existingIds = existingSkus.map { it.id }.toSet()
            val requestedIds = validated.skus.mapNotNull { it.existingId }.toSet()
            val omittedIds = existingIds - requestedIds
            omittedIds.forEach { omittedId ->
                PmsProductSkuTable.updateAudited({
                    (PmsProductSkuTable.id eq omittedId) and PmsProductSkuTable.notDeleted()
                }) {
                    it[PmsProductSkuTable.isDeleted] = 1.toShort()
                    it[PmsProductSkuTable.deletedAt] = TimeUtils.now()
                }
            }
            ensureSkuCodesUnique(validated.skus)
            val prices = aggregatePrices(validated.skus)
            PmsProductTable.updateAudited({
                (PmsProductTable.id eq id) and PmsProductTable.notDeleted()
            }) {
                it[PmsProductTable.name] = validated.name
                it[PmsProductTable.subtitle] = validated.subtitle
                it[PmsProductTable.categoryId] = validated.categoryId
                it[PmsProductTable.brandId] = validated.brandId
                it[PmsProductTable.unit] = validated.unit
                it[PmsProductTable.weight] = validated.weight
                it[PmsProductTable.mainImage] = validated.mainImage
                it[PmsProductTable.videoUrl] = validated.videoUrl
                it[PmsProductTable.serviceTagsJson] = ProductJson.encode(validated.serviceTags)
                it[PmsProductTable.priceMin] = prices.first
                it[PmsProductTable.priceMax] = prices.second
                it[PmsProductTable.marketPrice] = prices.third
                it[PmsProductTable.status] = validated.status.toShort()
                it[PmsProductTable.isNew] = (if (validated.isNew) 1 else 0).toShort()
                it[PmsProductTable.isHot] = (if (validated.isHot) 1 else 0).toShort()
                it[PmsProductTable.isRecommend] = (if (validated.isRecommend) 1 else 0).toShort()
                it[PmsProductTable.sort] = validated.sort
                it[PmsProductTable.specTemplateId] = validated.specTemplateId
                it[PmsProductTable.specsJson] = validated.specs.takeIf { it.isNotEmpty() }?.let { s -> ProductJson.encode(s) }
            }
            val newSkus = mutableListOf<NewSkuStock>()
            validated.skus.forEach { sku ->
                val existingId = sku.existingId
                if (existingId != null) {
                    PmsProductSkuTable.updateAudited({
                        (PmsProductSkuTable.id eq existingId) and PmsProductSkuTable.notDeleted()
                    }) {
                        it[PmsProductSkuTable.skuCode] = sku.skuCode
                        it[PmsProductSkuTable.name] = sku.name
                        it[PmsProductSkuTable.specValuesJson] = ProductJson.encode(sku.specValues)
                        it[PmsProductSkuTable.price] = sku.price
                        it[PmsProductSkuTable.marketPrice] = sku.marketPrice
                        it[PmsProductSkuTable.memberPrice] = sku.memberPrice
                        it[PmsProductSkuTable.costPrice] = sku.costPrice
                        it[PmsProductSkuTable.weight] = sku.weight
                        it[PmsProductSkuTable.barcode] = sku.barcode
                        it[PmsProductSkuTable.imageUrl] = sku.imageUrl
                        it[PmsProductSkuTable.perUserLimit] = sku.perUserLimit
                        it[PmsProductSkuTable.status] = sku.status.toShort()
                        it[PmsProductSkuTable.sort] = sku.sort
                    }
                } else {
                    val skuId = insertSkuRow(id, sku)
                    newSkus.add(NewSkuStock(skuId, sku.initialStock))
                }
            }
            val detailRow = PmsProductDetailTable.selectAll()
                .where { (PmsProductDetailTable.productId eq id) and PmsProductDetailTable.notDeleted() }
                .limit(1)
                .firstOrNull()
            if (detailRow != null) {
                PmsProductDetailTable.updateAudited({
                    (PmsProductDetailTable.productId eq id) and PmsProductDetailTable.notDeleted()
                }) {
                    it[PmsProductDetailTable.detailHtml] = validated.detailHtml.ifBlank { null }
                    it[PmsProductDetailTable.imagesJson] = ProductJson.encode(validated.detailImages)
                }
            } else {
                insertDetail(id, validated)
            }
            PmsProductAttributeTable.softDeleteWhere {
                (PmsProductAttributeTable.productId eq id) and PmsProductAttributeTable.notDeleted()
            }
            insertAttributes(id, validated.attributes)
            PersistResult(id, newSkus)
        }
        initializeStocks(persisted)
        refreshStockTotal(id)
        return getProduct(id)
    }

    suspend fun deleteProduct(id: Long) {
        val skuIds = dbQuery {
            val exists = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.productId eq id) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .map { it[PmsProductSkuTable.id] }
        }
        val used = productOrderUsagePort.hasOrders(id) || skuIds.any { productOrderUsagePort.hasOrdersForSku(it) }
        if (used) bizError(ErrorCodes.PRODUCT_HAS_ORDER, "商品已有订单关联，只能下架不能删除")
        dbTx {
            val exists = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            PmsProductTable.softDeleteById(id)
            val now = TimeUtils.now()
            PmsProductSkuTable.updateAudited({
                (PmsProductSkuTable.productId eq id) and
                    PmsProductSkuTable.notDeleted() and
                    PmsProductSkuTable.deletedAt.isNull()
            }) {
                it[PmsProductSkuTable.isDeleted] = 1.toShort()
                it[PmsProductSkuTable.deletedAt] = now
            }
            PmsProductDetailTable.softDeleteWhere {
                (PmsProductDetailTable.productId eq id) and PmsProductDetailTable.notDeleted()
            }
            PmsProductAttributeTable.softDeleteWhere {
                (PmsProductAttributeTable.productId eq id) and PmsProductAttributeTable.notDeleted()
            }
        }
    }

    // ==================== 上下架 / 批量 / 复制 ====================

    suspend fun publishProduct(id: Long, publish: Boolean): AdminProductItemDto {
        val loaded = dbQuery {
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
                .map { mapSkuRow(it) }
            product to skus
        }
        val product = loaded.first
        val skus = loaded.second
        if (publish) {
            if (product.mainImage.isBlank()) {
                bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "商品主图不能为空，无法上架")
            }
            val enabled = skus.filter { it.status == 1 }
            if (enabled.isEmpty()) {
                bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "上架商品需至少一个启用的 SKU")
            }
            if (enabled.any { it.price.signum() <= 0 }) {
                bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "上架商品 SKU 售价必须大于 0")
            }
            val stock: Map<Long, Int> = if (skus.isEmpty()) emptyMap() else skuStockPort.availableStock(skus.map { it.id })
            if (stock.values.any { it < 0 }) {
                bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "商品库存不能为负")
            }
        }
        dbTx {
            val rows = PmsProductTable.updateAudited({
                (PmsProductTable.id eq id) and PmsProductTable.notDeleted()
            }) {
                it[PmsProductTable.status] = (if (publish) 1 else 0).toShort()
            }
            if (rows == 0) bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
        }
        refreshStockTotal(id)
        return getAdminProductItem(id)
    }

    private suspend fun getAdminProductItem(id: Long): AdminProductItemDto {
        val loaded = dbQuery {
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
            val skus = PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.productId eq id) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .map { it[PmsProductSkuTable.id] }
            ItemLoad(product, categoryName, brandName, skus)
        }
        val stock: Map<Long, Int> = if (loaded.skuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(loaded.skuIds)
        return AdminProductItemDto(
            id = loaded.product.id,
            productNo = loaded.product.productNo,
            name = loaded.product.name,
            subtitle = loaded.product.subtitle,
            mainImage = loaded.product.mainImage,
            categoryId = loaded.product.categoryId,
            categoryName = loaded.categoryName,
            brandId = loaded.product.brandId,
            brandName = loaded.brandName,
            priceMin = formatAmount(loaded.product.priceMin),
            priceMax = formatAmount(loaded.product.priceMax),
            stockTotal = loaded.skuIds.sumOf { (stock[it] ?: 0).coerceAtLeast(0) },
            salesCount = loaded.product.salesCount,
            status = loaded.product.status,
            isNew = loaded.product.isNew,
            isHot = loaded.product.isHot,
            isRecommend = loaded.product.isRecommend,
            skuCount = loaded.skuIds.size,
            createdAt = TimeUtils.formatIso(loaded.product.createdAt) ?: "",
        )
    }

    private data class ItemLoad(
        val product: ProductRecord,
        val categoryName: String,
        val brandName: String,
        val skuIds: List<Long>,
    )

    suspend fun batchPublish(req: BatchPublishRequest): BatchPublishResult {
        if (req.ids.size > 100) paramError("一次最多操作 100 个商品", "ids")
        val ids = req.ids.distinct()
        val errors = mutableListOf<BatchPublishError>()
        var success = 0
        ids.forEach { id ->
            try {
                publishProduct(id, req.publish)
                success++
            } catch (e: BizException) {
                errors.add(BatchPublishError(id, e.message))
            } catch (e: Exception) {
                errors.add(BatchPublishError(id, "操作失败: ${e.message ?: "未知错误"}"))
            }
        }
        return BatchPublishResult(successCount = success, failCount = errors.size, errors = errors)
    }

    suspend fun copyProduct(id: Long): AdminProductDetailDto {
        val source = dbQuery {
            val product = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq id) and PmsProductTable.notDeleted() }
                .limit(1)
                .firstOrNull()
                ?.let { mapProductRow(it) }
                ?: bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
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
            val attrs = PmsProductAttributeTable.selectAll()
                .where { (PmsProductAttributeTable.productId eq id) and PmsProductAttributeTable.notDeleted() }
                .orderBy(PmsProductAttributeTable.id to SortOrder.ASC)
                .map {
                    Triple(
                        it[PmsProductAttributeTable.attributeId],
                        it[PmsProductAttributeTable.attributeName],
                        it[PmsProductAttributeTable.attributeValue],
                    )
                }
            CopySource(product, detailHtml, detailImages, skus, attrs)
        }
        val persisted = dbTx {
            val suffix = "（副本）"
            val copyName = if (source.product.name.length + suffix.length <= 128) {
                source.product.name + suffix
            } else {
                source.product.name.take(128 - suffix.length) + suffix
            }
            val productNo = ("SP" + bizNoGenerator.next("")).take(32)
            val newProductId = PmsProductTable.insertAudited {
                it[PmsProductTable.productNo] = productNo
                it[PmsProductTable.name] = copyName
                it[PmsProductTable.subtitle] = source.product.subtitle
                it[PmsProductTable.categoryId] = source.product.categoryId
                it[PmsProductTable.brandId] = source.product.brandId
                it[PmsProductTable.unit] = source.product.unit
                it[PmsProductTable.weight] = source.product.weight
                it[PmsProductTable.mainImage] = source.product.mainImage
                it[PmsProductTable.videoUrl] = source.product.videoUrl
                it[PmsProductTable.serviceTagsJson] = ProductJson.encode(source.product.serviceTags)
                it[PmsProductTable.priceMin] = source.product.priceMin
                it[PmsProductTable.priceMax] = source.product.priceMax
                it[PmsProductTable.marketPrice] = source.product.marketPrice
                it[PmsProductTable.stockTotal] = 0
                it[PmsProductTable.salesCount] = 0
                it[PmsProductTable.status] = 0.toShort()
                it[PmsProductTable.auditStatus] = 0.toShort()
                it[PmsProductTable.isNew] = (if (source.product.isNew) 1 else 0).toShort()
                it[PmsProductTable.isHot] = (if (source.product.isHot) 1 else 0).toShort()
                it[PmsProductTable.isRecommend] = (if (source.product.isRecommend) 1 else 0).toShort()
                it[PmsProductTable.sort] = source.product.sort
                it[PmsProductTable.specTemplateId] = source.product.specTemplateId
                it[PmsProductTable.specsJson] = source.product.specs.takeIf { it.isNotEmpty() }?.let { s -> ProductJson.encode(s) }
            } get PmsProductTable.id
            PmsProductDetailTable.insertAudited {
                it[PmsProductDetailTable.productId] = newProductId
                it[PmsProductDetailTable.detailHtml] = source.detailHtml.ifBlank { null }
                it[PmsProductDetailTable.imagesJson] = ProductJson.encode(source.detailImages)
                it[PmsProductDetailTable.paramsJson] = null
            }
            val newSkus = mutableListOf<NewSkuStock>()
            source.skus.forEach { sku ->
                val newCode = generateCopySkuCode(sku.skuCode)
                val skuId = PmsProductSkuTable.insertAudited {
                    it[PmsProductSkuTable.productId] = newProductId
                    it[PmsProductSkuTable.skuCode] = newCode
                    it[PmsProductSkuTable.name] = sku.name
                    it[PmsProductSkuTable.specValuesJson] = ProductJson.encode(sku.specValues)
                    it[PmsProductSkuTable.price] = sku.price
                    it[PmsProductSkuTable.marketPrice] = sku.marketPrice
                    it[PmsProductSkuTable.memberPrice] = sku.memberPrice
                    it[PmsProductSkuTable.costPrice] = sku.costPrice
                    it[PmsProductSkuTable.weight] = sku.weight
                    it[PmsProductSkuTable.barcode] = sku.barcode
                    it[PmsProductSkuTable.imageUrl] = sku.imageUrl
                    it[PmsProductSkuTable.perUserLimit] = sku.perUserLimit
                    it[PmsProductSkuTable.status] = sku.status.toShort()
                    it[PmsProductSkuTable.sort] = sku.sort
                    it[PmsProductSkuTable.salesCount] = 0
                    it[PmsProductSkuTable.deletedAt] = null
                } get PmsProductSkuTable.id
                newSkus.add(NewSkuStock(skuId, 0))
            }
            source.attrs.forEach { attr ->
                PmsProductAttributeTable.insertAudited {
                    it[PmsProductAttributeTable.productId] = newProductId
                    it[PmsProductAttributeTable.attributeId] = attr.first
                    it[PmsProductAttributeTable.attributeName] = attr.second
                    it[PmsProductAttributeTable.attributeValue] = attr.third
                }
            }
            PersistResult(newProductId, newSkus)
        }
        initializeStocks(persisted)
        refreshStockTotal(persisted.productId)
        return getProduct(persisted.productId)
    }

    private data class CopySource(
        val product: ProductRecord,
        val detailHtml: String,
        val detailImages: List<String>,
        val skus: List<SkuRecord>,
        val attrs: List<Triple<Long, String, String>>,
    )

    private fun generateCopySkuCode(base: String): String {
        var seq = 1
        while (true) {
            val candidate = slugSkuCode(base, "-COPY$seq")
            val exists = PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.skuCode eq candidate) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .count() > 0
            if (!exists) return candidate
            seq++
            if (seq > 99999) {
                val fallback = slugSkuCode(base, "-C${System.currentTimeMillis() % 1000000}")
                if (PmsProductSkuTable.selectAll().where { PmsProductSkuTable.skuCode eq fallback }.count() == 0L) {
                    return fallback
                }
                seq = 1
            }
        }
    }

    // ==================== 导入 ====================

    fun importTemplateCsv(): FileResult {
        val header = listOf(
            "商品标识", "商品名称", "副标题", "类目ID", "品牌ID", "主图",
            "SKU编码", "规格值", "售价", "划线价", "成本价", "重量", "初始库存",
        )
        val sample = listOf(
            "SP-DEMO-001", "示例商品 旗舰版", "示例副标题", "9", "1",
            "/media/products/phone-black.svg", "SKU-DEMO-001", "颜色:黑色|容量:256GB",
            "1999.00", "2299.00", "1500.00", "0.5", "100",
        )
        return FileResult(
            fileName = "商品导入模板.csv",
            contentType = "text/csv; charset=utf-8",
            bytes = csvBytes(header, listOf(sample)),
        )
    }

    suspend fun exportProducts(): FileResult {
        val products = dbQuery {
            PmsProductTable.selectAll()
                .where { PmsProductTable.notDeleted() }
                .orderBy(PmsProductTable.id to SortOrder.ASC)
                .toList()
        }
        val skus = dbQuery {
            PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.notDeleted() and PmsProductSkuTable.deletedAt.isNull() }
                .orderBy(PmsProductSkuTable.productId to SortOrder.ASC, PmsProductSkuTable.id to SortOrder.ASC)
                .toList()
        }
        val skuIds = skus.map { it[PmsProductSkuTable.id] }
        val stockMap = runCatching { skuStockPort.availableStock(skuIds) }.getOrDefault(emptyMap())
        val skusByProduct = skus.groupBy { it[PmsProductSkuTable.productId] }
        val header = listOf(
            "商品ID", "商品编号", "商品名称", "副标题", "类目ID", "品牌ID", "商品状态",
            "SKU编码", "SKU名称", "规格值", "售价", "划线价", "会员价", "成本价", "重量", "条码", "可用库存", "SKU销量",
        )
        val rows = mutableListOf<List<String>>()
        products.forEach { p ->
            val pid = p[PmsProductTable.id]
            val prefix = listOf(
                pid.toString(),
                p[PmsProductTable.productNo],
                p[PmsProductTable.name],
                p[PmsProductTable.subtitle],
                p[PmsProductTable.categoryId].toString(),
                p[PmsProductTable.brandId].toString(),
                if (p[PmsProductTable.status] == 1.toShort()) "上架" else "下架",
            )
            val productSkus = skusByProduct[pid].orEmpty()
            if (productSkus.isEmpty()) {
                rows.add(prefix + List(11) { "" })
            } else {
                productSkus.forEach { sku ->
                    rows.add(
                        prefix + listOf(
                            sku[PmsProductSkuTable.skuCode],
                            sku[PmsProductSkuTable.name],
                            sku[PmsProductSkuTable.specValuesJson],
                            formatAmount(sku[PmsProductSkuTable.price]),
                            formatAmount(sku[PmsProductSkuTable.marketPrice]),
                            formatAmount(sku[PmsProductSkuTable.memberPrice]),
                            formatAmount(sku[PmsProductSkuTable.costPrice]),
                            sku[PmsProductSkuTable.weight].toPlainString(),
                            sku[PmsProductSkuTable.barcode],
                            (stockMap[sku[PmsProductSkuTable.id]] ?: 0).toString(),
                            sku[PmsProductSkuTable.salesCount].toString(),
                        ),
                    )
                }
            }
        }
        val fileName = "products_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(fileName = fileName, contentType = "text/csv; charset=utf-8", bytes = csvBytes(header, rows))
    }

    suspend fun importProducts(req: ImportRequest): ImportResult {
        val parsed = parseCsv(req.content)
        val dataRows = if (parsed.isNotEmpty() && parsed.first().firstOrNull()?.trim() == "商品标识") {
            parsed.drop(1)
        } else {
            parsed
        }
        if (dataRows.isEmpty()) bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "导入内容不能为空")
        if (dataRows.size > 2000) bizError(ErrorCodes.IMPORT_VALIDATION_FAILED, "单次最多导入 2000 行数据")

        val refs = dbQuery {
            val categoryLevels = PmsCategoryTable.selectAll()
                .where { PmsCategoryTable.notDeleted() }
                .map { it[PmsCategoryTable.id] to it[PmsCategoryTable.level].toInt() }
                .toMap()
            val brandIds = PmsBrandTable.selectAll()
                .where { PmsBrandTable.notDeleted() }
                .map { it[PmsBrandTable.id] }
                .toSet()
            val existingCodes = PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.notDeleted() and PmsProductSkuTable.deletedAt.isNull() }
                .map { it[PmsProductSkuTable.skuCode].lowercase() }
                .toMutableSet()
            ImportRefs(categoryLevels, brandIds, existingCodes)
        }

        val errors = mutableListOf<ImportError>()
        var successRows = 0
        val groups = LinkedHashMap<String, MutableList<RawImportRow>>()

        dataRows.forEachIndexed { idx, cols ->
            val identifier = cols.getOrNull(0)?.trim().orEmpty()
            if (identifier.isEmpty()) {
                errors.add(ImportError(row = idx + 1, skuCode = cols.getOrNull(6)?.trim().orEmpty(), message = "商品标识不能为空"))
            } else {
                groups.getOrPut(identifier) { mutableListOf() }.add(RawImportRow(idx, cols))
            }
        }

        val usedCodes = refs.existingCodes
        for ((_, rows) in groups) {
            val first = rows.first().cols
            val name = first.getOrNull(1)?.trim().orEmpty()
            val subtitle = first.getOrNull(2)?.trim().orEmpty()
            val categoryId = first.getOrNull(3)?.trim()?.toLongOrNull()
            val brandId = first.getOrNull(4)?.trim()?.toLongOrNull()
            val mainImage = first.getOrNull(5)?.trim().orEmpty()
            val productError: String? = run {
                if (name.isEmpty()) return@run "商品名称不能为空"
                if (name.length > 128) return@run "商品名称长度不能超过 128"
                if (mainImage.isEmpty()) return@run "主图不能为空"
                if (categoryId == null || categoryId <= 0L) return@run "类目不存在"
                val cid: Long = categoryId
                if (cid !in refs.categoryLevels) return@run "类目不存在"
                if (refs.categoryLevels[cid] != 3) return@run "类目必须为三级类目"
                if (brandId == null || brandId <= 0L) return@run "品牌不存在"
                val bid: Long = brandId
                if (bid !in refs.brandIds) return@run "品牌不存在"
                null
            }
            if (productError != null) {
                rows.forEach { raw ->
                    errors.add(ImportError(row = raw.index + 1, skuCode = raw.cols.getOrNull(6)?.trim().orEmpty(), message = productError))
                }
                continue
            }
            val pendingCodes = LinkedHashSet<String>()
            val validSkus = mutableListOf<SkuSaveInput>()
            val validRows = mutableListOf<RawImportRow>()
            rows.forEach rowLoop@ { raw ->
                val cols = raw.cols
                val skuCode = cols.getOrNull(6)?.trim().orEmpty()
                val rowNo = raw.index + 1
                fun fail(message: String) {
                    errors.add(ImportError(row = rowNo, skuCode = skuCode, message = message))
                }
                if (skuCode.isEmpty()) {
                    fail("SKU编码不能为空")
                    return@rowLoop
                }
                if (skuCode.length > 64) {
                    fail("SKU编码长度不能超过 64")
                    return@rowLoop
                }
                if (skuCode.lowercase() in usedCodes || skuCode.lowercase() in pendingCodes) {
                    fail("SKU编码已存在: $skuCode")
                    return@rowLoop
                }
                val missingCol = (7..12).any { cols.getOrNull(it) == null }
                if (missingCol) {
                    fail("列数不足，需要 13 列")
                    return@rowLoop
                }
                val parsed = runCatching {
                    val price = parseAmount(cols.getOrNull(8), "售价", allowZero = false, required = true)
                    val marketPrice = parseAmount(cols.getOrNull(9), "划线价")
                    val costPrice = parseAmount(cols.getOrNull(10), "成本价")
                    val weight = parseWeight(cols.getOrNull(11), "重量")
                    val initialStockText = cols.getOrNull(12)?.trim().orEmpty()
                    val initialStock = if (initialStockText.isEmpty()) 0 else {
                        initialStockText.toIntOrNull() ?: paramError("初始库存格式不正确", "初始库存")
                    }
                    if (initialStock < 0) paramError("初始库存不能小于 0", "初始库存")
                    val specValues = parseSpecText(cols.getOrNull(7).orEmpty())
                    val specJson = ProductJson.encode(specValues)
                    if (specJson.length > 512) paramError("规格值过长", "规格值")
                    val skuName = specValues.values.joinToString(" ").trim().ifEmpty { skuCode }.take(128)
                    SkuSaveInput(
                        skuCode = skuCode,
                        name = skuName,
                        specValues = specValues,
                        price = formatAmount(price),
                        marketPrice = formatAmount(marketPrice),
                        memberPrice = "0.00",
                        costPrice = formatAmount(costPrice),
                        weight = formatWeight(weight),
                        barcode = "",
                        imageUrl = "",
                        perUserLimit = 0,
                        status = 1,
                        sort = 0,
                        initialStock = initialStock,
                    )
                }.getOrElse { e ->
                    fail(e.message ?: "数据格式不正确")
                    return@rowLoop
                }
                pendingCodes.add(skuCode.lowercase())
                validSkus.add(parsed)
                validRows.add(raw)
            }
            if (validSkus.isEmpty()) continue
            val createReq = ProductSaveRequest(
                name = name,
                subtitle = subtitle,
                categoryId = categoryId!!,
                brandId = brandId!!,
                unit = "件",
                weight = validSkus.first().weight,
                mainImage = mainImage,
                videoUrl = "",
                serviceTags = emptyList(),
                detailHtml = "",
                detailImages = emptyList(),
                isNew = false,
                isHot = false,
                isRecommend = false,
                sort = 0,
                status = 0,
                specTemplateId = 0,
                specs = deriveSpecsFromSkus(validSkus),
                skus = validSkus,
                attributes = emptyList(),
            )
            try {
                createProduct(createReq)
                successRows += validSkus.size
                usedCodes.addAll(pendingCodes)
            } catch (e: BizException) {
                validRows.zip(validSkus).forEach { (raw, sku) ->
                    errors.add(ImportError(row = raw.index + 1, skuCode = sku.skuCode, message = e.message))
                }
            } catch (e: Exception) {
                validRows.zip(validSkus).forEach { (raw, sku) ->
                    errors.add(ImportError(row = raw.index + 1, skuCode = sku.skuCode, message = "导入失败: ${e.message ?: "未知错误"}"))
                }
            }
        }
        errors.sortBy { it.row }
        val totalRows = dataRows.size
        val failRows = totalRows - successRows
        return ImportResult(
            totalRows = totalRows,
            successRows = successRows,
            failRows = failRows.coerceAtLeast(0),
            errors = errors,
        )
    }

    private data class ImportRefs(
        val categoryLevels: Map<Long, Int>,
        val brandIds: Set<Long>,
        val existingCodes: MutableSet<String>,
    )

    private fun parseSpecText(raw: String): Map<String, String> {
        val text = raw.trim()
        if (text.isEmpty()) return emptyMap()
        val result = LinkedHashMap<String, String>()
        text.split("|").forEach { segment ->
            val part = segment.trim()
            if (part.isEmpty()) return@forEach
            val idx = part.indexOf(':')
            if (idx <= 0 || idx == part.length - 1) paramError("规格值格式不正确，应为 颜色:黑色|容量:256GB", "规格值")
            val key = part.substring(0, idx).trim()
            val value = part.substring(idx + 1).trim()
            if (key.isEmpty() || value.isEmpty()) paramError("规格值格式不正确，应为 颜色:黑色|容量:256GB", "规格值")
            result[key] = value
        }
        return result
    }

    // ==================== 内部持久化与校验 ====================

    private fun validateProductInput(req: ProductSaveRequest, existingSkus: List<SkuRecord>): ValidatedProductInput {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 128, "name")
        val subtitle = req.subtitle.trim()
        if (subtitle.length > 255) paramError("副标题长度不能超过 255", "subtitle")
        val mainImage = req.mainImage.trim()
        if (mainImage.isEmpty()) paramError("主图不能为空", "mainImage")
        if (mainImage.length > 512) paramError("主图地址长度不能超过 512", "mainImage")
        val videoUrl = req.videoUrl.trim()
        if (videoUrl.length > 512) paramError("视频地址长度不能超过 512", "videoUrl")

        val category = PmsCategoryTable.selectAll()
            .where { (PmsCategoryTable.id eq req.categoryId) and PmsCategoryTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.CATEGORY_NOT_FOUND, "类目不存在")
        if (category[PmsCategoryTable.level].toInt() != 3) {
            bizError(ErrorCodes.CATEGORY_LEVEL_EXCEEDED, "商品只能选择三级类目")
        }
        val brandExists = PmsBrandTable.selectAll()
            .where { (PmsBrandTable.id eq req.brandId) and PmsBrandTable.notDeleted() }
            .count() > 0
        if (!brandExists) bizError(ErrorCodes.BRAND_NOT_FOUND, "品牌不存在")

        val unit = req.unit.trim().ifEmpty { "件" }.take(16)
        val weight = parseWeight(req.weight, "weight")
        if (req.sort < 0) paramError("排序不能小于 0", "sort")
        Validators.requireIn(req.status, listOf(0, 1), "status")
        if (req.specTemplateId < 0) paramError("规格模板 ID 不合法", "specTemplateId")

        val serviceTags = req.serviceTags.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val serviceTagsJson = ProductJson.encode(serviceTags)
        if (serviceTagsJson.length > 1024) paramError("服务标签总长度不能超过 1024", "serviceTags")
        val detailImages = req.detailImages.map { it.trim() }.filter { it.isNotEmpty() }
        if (detailImages.any { it.length > 512 }) paramError("详情图片地址长度不能超过 512", "detailImages")
        val detailHtml = req.detailHtml

        if (req.skus.isEmpty()) paramError("至少需要一个 SKU", "skus")
        val existingById = existingSkus.associateBy { it.id }
        val seenRequestIds = HashSet<Long>()
        val seenCodes = HashSet<String>()
        val skus = req.skus.mapIndexed { index, input ->
            val existingId = input.id?.takeIf { it > 0L }
            if (existingId != null) {
                if (!existingById.containsKey(existingId)) {
                    bizError(ErrorCodes.SKU_NOT_FOUND, "SKU 不存在或不属于该商品")
                }
                if (!seenRequestIds.add(existingId)) paramError("SKU ID 重复", "skus[$index].id")
            }
            val skuCode = input.skuCode.trim()
            if (skuCode.isEmpty()) paramError("SKU 编码不能为空", "skus[$index].skuCode")
            if (skuCode.length > 64) paramError("SKU 编码长度不能超过 64", "skus[$index].skuCode")
            if (!seenCodes.add(skuCode.lowercase())) bizError(ErrorCodes.SKU_CODE_EXISTS, "SKU 编码重复: $skuCode")
            val price = parseAmount(input.price, "skus[$index].price", allowZero = false, required = true)
            val marketPrice = parseAmount(input.marketPrice, "skus[$index].marketPrice")
            val memberPrice = parseAmount(input.memberPrice, "skus[$index].memberPrice")
            val costPrice = parseAmount(input.costPrice, "skus[$index].costPrice")
            val skuWeight = parseWeight(input.weight, "skus[$index].weight")
            if (input.perUserLimit < 0) paramError("限购数量不能小于 0", "skus[$index].perUserLimit")
            if (input.sort < 0) paramError("SKU 排序不能小于 0", "skus[$index].sort")
            Validators.requireIn(input.status, listOf(0, 1), "skus[$index].status")
            if (input.initialStock < 0) paramError("初始库存不能小于 0", "skus[$index].initialStock")
            val barcode = input.barcode.trim()
            if (barcode.length > 64) paramError("条码长度不能超过 64", "skus[$index].barcode")
            val imageUrl = input.imageUrl.trim()
            if (imageUrl.length > 512) paramError("SKU 图片地址长度不能超过 512", "skus[$index].imageUrl")
            val specValues = LinkedHashMap<String, String>()
            input.specValues.forEach { (k, v) ->
                val key = k.trim()
                val value = v.trim()
                if (key.isNotEmpty() && value.isNotEmpty()) specValues[key] = value
            }
            val specJson = ProductJson.encode(specValues)
            if (specJson.length > 512) paramError("SKU 规格值过长", "skus[$index].specValues")
            val skuName = input.name.trim().ifEmpty { specValues.values.joinToString(" ").trim() }
                .ifEmpty { skuCode }.take(128)
            ValidatedSkuInput(
                existingId = existingId,
                skuCode = skuCode,
                name = skuName,
                specValues = specValues,
                price = price,
                marketPrice = marketPrice,
                memberPrice = memberPrice,
                costPrice = costPrice,
                weight = skuWeight,
                barcode = barcode,
                imageUrl = imageUrl,
                perUserLimit = input.perUserLimit,
                status = input.status,
                sort = input.sort,
                initialStock = input.initialStock,
            )
        }

        if (req.status == 1) {
            val enabled = skus.filter { it.status == 1 }
            if (enabled.isEmpty()) bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "上架商品需至少一个启用的 SKU")
            if (enabled.any { it.price.signum() <= 0 }) {
                bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "上架商品 SKU 售价必须大于 0")
            }
            if (enabled.any { it.initialStock < 0 }) bizError(ErrorCodes.PRODUCT_PUBLISH_INVALID, "商品库存不能为负")
        }

        val specs = if (req.specs.isNotEmpty()) normalizeSpecDimensions(req.specs) else deriveSpecsFromSkus(skus.map { s ->
            SkuSaveInput(
                skuCode = s.skuCode,
                name = s.name,
                specValues = s.specValues,
            )
        })
        if (specs.isNotEmpty()) normalizeSpecDimensions(specs)

        val attributes = mutableListOf<ValidatedAttribute>()
        val seenAttrs = HashSet<Pair<Long, String>>()
        val attrIds = req.attributes.map { it.attributeId }.distinct()
        val attrNames: Map<Long, String> = if (attrIds.isEmpty()) emptyMap() else PmsAttributeTable.selectAll()
            .where { (PmsAttributeTable.id inList attrIds) and PmsAttributeTable.notDeleted() }
            .map { it[PmsAttributeTable.id] to it[PmsAttributeTable.name] }
            .toMap()
        req.attributes.forEachIndexed { index, attr ->
            if (attr.attributeId <= 0L) paramError("属性 ID 不合法", "attributes[$index].attributeId")
            val value = attr.value.trim()
            if (value.isEmpty()) paramError("属性值不能为空", "attributes[$index].value")
            if (value.length > 255) paramError("属性值长度不能超过 255", "attributes[$index].value")
            val attrName = attrNames[attr.attributeId]
                ?: bizError(ErrorCodes.ATTRIBUTE_NOT_FOUND, "属性不存在: ${attr.attributeId}")
            if (seenAttrs.add(attr.attributeId to value)) {
                attributes.add(ValidatedAttribute(attr.attributeId, attrName, value))
            }
        }

        return ValidatedProductInput(
            name = name,
            subtitle = subtitle,
            categoryId = req.categoryId,
            brandId = req.brandId,
            unit = unit,
            weight = weight,
            mainImage = mainImage,
            videoUrl = videoUrl,
            serviceTags = serviceTags,
            detailHtml = detailHtml,
            detailImages = detailImages,
            isNew = req.isNew,
            isHot = req.isHot,
            isRecommend = req.isRecommend,
            sort = req.sort,
            status = req.status,
            specTemplateId = req.specTemplateId,
            specs = specs,
            skus = skus,
            attributes = attributes,
        )
    }

    private fun ensureSkuCodesUnique(skus: List<ValidatedSkuInput>) {
        skus.forEach { sku ->
            val existingId = sku.existingId
            var cond: Op<Boolean> = (PmsProductSkuTable.skuCode eq sku.skuCode) and
                PmsProductSkuTable.notDeleted() and
                PmsProductSkuTable.deletedAt.isNull()
            if (existingId != null) cond = cond and (PmsProductSkuTable.id neq existingId)
            val dup = PmsProductSkuTable.selectAll().where { cond }.count() > 0
            if (dup) bizError(ErrorCodes.SKU_CODE_EXISTS, "SKU 编码已存在: ${sku.skuCode}")
        }
    }

    private fun aggregatePrices(skus: List<ValidatedSkuInput>): Triple<BigDecimal, BigDecimal, BigDecimal> {
        val source = skus.filter { it.status == 1 }.ifEmpty { skus }
        val minPrice = source.minOfOrNull { it.price } ?: BigDecimal.ZERO
        val maxPrice = source.maxOfOrNull { it.price } ?: BigDecimal.ZERO
        val marketPrice = source.map { it.marketPrice }.filter { it.signum() > 0 }.maxOrNull() ?: BigDecimal.ZERO
        return Triple(
            minPrice.setScale(2, java.math.RoundingMode.HALF_UP),
            maxPrice.setScale(2, java.math.RoundingMode.HALF_UP),
            marketPrice.setScale(2, java.math.RoundingMode.HALF_UP),
        )
    }

    private fun insertDetail(productId: Long, validated: ValidatedProductInput) {
        PmsProductDetailTable.insertAudited {
            it[PmsProductDetailTable.productId] = productId
            it[PmsProductDetailTable.detailHtml] = validated.detailHtml.ifBlank { null }
            it[PmsProductDetailTable.imagesJson] = ProductJson.encode(validated.detailImages)
            it[PmsProductDetailTable.paramsJson] = null
        }
    }

    private fun insertSkus(productId: Long, skus: List<ValidatedSkuInput>): List<NewSkuStock> =
        skus.map { sku ->
            val skuId = insertSkuRow(productId, sku)
            NewSkuStock(skuId, sku.initialStock)
        }

    private fun insertSkuRow(productId: Long, sku: ValidatedSkuInput): Long =
        PmsProductSkuTable.insertAudited {
            it[PmsProductSkuTable.productId] = productId
            it[PmsProductSkuTable.skuCode] = sku.skuCode
            it[PmsProductSkuTable.name] = sku.name
            it[PmsProductSkuTable.specValuesJson] = ProductJson.encode(sku.specValues)
            it[PmsProductSkuTable.price] = sku.price
            it[PmsProductSkuTable.marketPrice] = sku.marketPrice
            it[PmsProductSkuTable.memberPrice] = sku.memberPrice
            it[PmsProductSkuTable.costPrice] = sku.costPrice
            it[PmsProductSkuTable.weight] = sku.weight
            it[PmsProductSkuTable.barcode] = sku.barcode
            it[PmsProductSkuTable.imageUrl] = sku.imageUrl
            it[PmsProductSkuTable.perUserLimit] = sku.perUserLimit
            it[PmsProductSkuTable.status] = sku.status.toShort()
            it[PmsProductSkuTable.sort] = sku.sort
            it[PmsProductSkuTable.salesCount] = 0
            it[PmsProductSkuTable.deletedAt] = null
        } get PmsProductSkuTable.id

    private fun insertAttributes(productId: Long, attributes: List<ValidatedAttribute>) {
        attributes.forEach { attr ->
            PmsProductAttributeTable.insertAudited {
                it[PmsProductAttributeTable.productId] = productId
                it[PmsProductAttributeTable.attributeId] = attr.attributeId
                it[PmsProductAttributeTable.attributeName] = attr.attributeName.take(64)
                it[PmsProductAttributeTable.attributeValue] = attr.value.take(255)
            }
        }
    }

    private fun initializeStocks(persisted: PersistResult) {
        persisted.newSkus.forEach { item ->
            runCatching {
                skuStockPort.initStock(item.skuId, persisted.productId, item.initialStock)
            }.onFailure { e ->
                log.warn("初始化 SKU 库存失败 skuId={} productId={}: {}", item.skuId, persisted.productId, e.message)
            }
        }
    }

    private suspend fun refreshStockTotal(productId: Long) {
        val skuIds = dbQuery {
            PmsProductSkuTable.selectAll()
                .where {
                    (PmsProductSkuTable.productId eq productId) and
                        PmsProductSkuTable.notDeleted() and
                        PmsProductSkuTable.deletedAt.isNull()
                }
                .map { it[PmsProductSkuTable.id] }
        }
        val stock: Map<Long, Int> = if (skuIds.isEmpty()) emptyMap() else skuStockPort.availableStock(skuIds)
        val total = skuIds.sumOf { (stock[it] ?: 0).coerceAtLeast(0) }
        dbTx {
            PmsProductTable.updateAudited({
                (PmsProductTable.id eq productId) and PmsProductTable.notDeleted()
            }) {
                it[PmsProductTable.stockTotal] = total
            }
        }
    }
}
