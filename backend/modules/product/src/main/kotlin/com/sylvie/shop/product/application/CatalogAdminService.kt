package com.sylvie.shop.product.application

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
import com.sylvie.shop.product.infrastructure.PmsAttributeTable
import com.sylvie.shop.product.infrastructure.PmsAttributeValueTable
import com.sylvie.shop.product.infrastructure.PmsBrandTable
import com.sylvie.shop.product.infrastructure.PmsCategoryTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import com.sylvie.shop.product.infrastructure.PmsSpecTemplateTable
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.selectAll

class CatalogAdminService {

    // ==================== 类目 ====================

    suspend fun adminCategoryTree(): List<AdminCategoryNodeDto> {
        val rows = dbQuery {
            PmsCategoryTable.selectAll()
                .where { PmsCategoryTable.notDeleted() }
                .map { mapCategoryRow(it) }
        }
        return buildAdminTree(rows)
    }

    private fun buildAdminTree(nodes: List<CategoryRecord>): List<AdminCategoryNodeDto> {
        val byParent = nodes.groupBy { it.parentId }
        fun build(parentId: Long): List<AdminCategoryNodeDto> =
            byParent[parentId].orEmpty()
                .sortedWith(compareBy({ it.sort }, { it.id }))
                .map { node ->
                    AdminCategoryNodeDto(
                        id = node.id,
                        name = node.name,
                        parentId = node.parentId,
                        level = node.level,
                        iconUrl = node.iconUrl,
                        sort = node.sort,
                        isShow = node.isShow,
                        children = build(node.id),
                    )
                }
        return build(0L)
    }

    suspend fun createCategory(req: CategorySaveRequest): AdminCategoryNodeDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        val sort = req.sort
        if (sort < 0) paramError("排序不能小于 0", "sort")
        val iconUrl = req.iconUrl.trim().take(512)
        val id = dbTx {
            val level: Int
            val parentId: Long
            if (req.parentId <= 0L) {
                parentId = 0L
                level = 1
            } else {
                val parent = PmsCategoryTable.selectAll()
                    .where { (PmsCategoryTable.id eq req.parentId) and PmsCategoryTable.notDeleted() }
                    .limit(1)
                    .firstOrNull() ?: bizError(ErrorCodes.CATEGORY_NOT_FOUND, "父类目不存在")
                val parentLevel = parent[PmsCategoryTable.level].toInt()
                if (parentLevel >= 3) bizError(ErrorCodes.CATEGORY_LEVEL_EXCEEDED, "类目最多支持 3 级")
                parentId = req.parentId
                level = parentLevel + 1
            }
            PmsCategoryTable.insertAudited {
                it[PmsCategoryTable.parentId] = parentId
                it[PmsCategoryTable.name] = name
                it[PmsCategoryTable.level] = level.toShort()
                it[PmsCategoryTable.sort] = sort
                it[PmsCategoryTable.iconUrl] = iconUrl
                it[PmsCategoryTable.isShow] = (if (req.isShow) 1 else 0).toShort()
            } get PmsCategoryTable.id
        }
        return loadAdminCategoryNode(id)
    }

    suspend fun updateCategory(id: Long, req: CategoryUpdateRequest): AdminCategoryNodeDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        if (req.sort < 0) paramError("排序不能小于 0", "sort")
        val iconUrl = req.iconUrl.trim().take(512)
        dbTx {
            val exists = PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.id eq id) and PmsCategoryTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.CATEGORY_NOT_FOUND, "类目不存在")
            PmsCategoryTable.updateAudited({ (PmsCategoryTable.id eq id) and PmsCategoryTable.notDeleted() }) {
                it[PmsCategoryTable.name] = name
                it[PmsCategoryTable.sort] = req.sort
                it[PmsCategoryTable.iconUrl] = iconUrl
                it[PmsCategoryTable.isShow] = (if (req.isShow) 1 else 0).toShort()
            }
        }
        return loadAdminCategoryNode(id)
    }

    suspend fun deleteCategory(id: Long) {
        dbTx {
            val exists = PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.id eq id) and PmsCategoryTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.CATEGORY_NOT_FOUND, "类目不存在")
            val children = PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.parentId eq id) and PmsCategoryTable.notDeleted() }
                .count()
            if (children > 0) bizError(ErrorCodes.CATEGORY_HAS_CHILDREN, "请先删除子类目")
            val products = PmsProductTable.selectAll()
                .where { (PmsProductTable.categoryId eq id) and PmsProductTable.notDeleted() }
                .count()
            if (products > 0) bizError(ErrorCodes.CATEGORY_HAS_PRODUCTS, "类目下存在商品，无法删除")
            PmsCategoryTable.softDeleteById(id)
        }
    }

    suspend fun sortCategories(req: CategorySortRequest) {
        if (req.items.isEmpty()) return
        req.items.forEach { item ->
            if (item.id <= 0) paramError("类目 ID 不合法", "items")
            if (item.sort < 0) paramError("排序不能小于 0", "items")
        }
        dbTx {
            req.items.forEach { item ->
                PmsCategoryTable.updateAudited({
                    (PmsCategoryTable.id eq item.id) and PmsCategoryTable.notDeleted()
                }) {
                    it[PmsCategoryTable.sort] = item.sort
                }
            }
        }
    }

    private suspend fun loadAdminCategoryNode(id: Long): AdminCategoryNodeDto = dbQuery {
        val row = PmsCategoryTable.selectAll()
            .where { (PmsCategoryTable.id eq id) and PmsCategoryTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.CATEGORY_NOT_FOUND, "类目不存在")
        val node = mapCategoryRow(row)
        val children = PmsCategoryTable.selectAll()
            .where { (PmsCategoryTable.parentId eq id) and PmsCategoryTable.notDeleted() }
            .orderBy(PmsCategoryTable.sort to SortOrder.ASC, PmsCategoryTable.id to SortOrder.ASC)
            .map { mapCategoryRow(it) }
        AdminCategoryNodeDto(
            id = node.id,
            name = node.name,
            parentId = node.parentId,
            level = node.level,
            iconUrl = node.iconUrl,
            sort = node.sort,
            isShow = node.isShow,
            children = children.map {
                AdminCategoryNodeDto(
                    id = it.id,
                    name = it.name,
                    parentId = it.parentId,
                    level = it.level,
                    iconUrl = it.iconUrl,
                    sort = it.sort,
                    isShow = it.isShow,
                )
            },
        )
    }

    // ==================== 品牌 ====================

    suspend fun listBrands(keyword: String?, status: Int?, query: PageQuery): PageResult<BrandDto> = dbQuery {
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        fun cond(): org.jetbrains.exposed.v1.core.Op<Boolean> {
            var c = PmsBrandTable.notDeleted()
            if (kw != null) c = c and (PmsBrandTable.name like "%$kw%")
            if (status != null) c = c and (PmsBrandTable.status eq status.toShort())
            return c
        }
        val total = PmsBrandTable.selectAll().where { cond() }.count()
        val rows = PmsBrandTable.selectAll().where { cond() }
            .orderBy(PmsBrandTable.sort to SortOrder.ASC, PmsBrandTable.id to SortOrder.ASC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { toBrandDto(it) }
        PageResult.of(rows, total, query)
    }

    suspend fun createBrand(req: BrandSaveRequest): BrandDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        validateBrandFields(req)
        val id = dbTx {
            val dup = PmsBrandTable.selectAll().where { PmsBrandTable.name eq name }.count() > 0
            if (dup) bizError(ErrorCodes.BRAND_NAME_EXISTS, "品牌名称已存在")
            PmsBrandTable.insertAudited {
                it[PmsBrandTable.name] = name
                it[PmsBrandTable.logoUrl] = req.logoUrl.trim().take(512)
                it[PmsBrandTable.description] = req.description.trim().take(512)
                it[PmsBrandTable.sort] = req.sort
                it[PmsBrandTable.status] = req.status.toShort()
            } get PmsBrandTable.id
        }
        return loadBrand(id)
    }

    suspend fun updateBrand(id: Long, req: BrandSaveRequest): BrandDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        validateBrandFields(req)
        dbTx {
            val exists = PmsBrandTable.selectAll()
                .where { (PmsBrandTable.id eq id) and PmsBrandTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.BRAND_NOT_FOUND, "品牌不存在")
            val dup = PmsBrandTable.selectAll()
                .where { (PmsBrandTable.name eq name) and (PmsBrandTable.id neq id) }
                .count() > 0
            if (dup) bizError(ErrorCodes.BRAND_NAME_EXISTS, "品牌名称已存在")
            PmsBrandTable.updateAudited({ (PmsBrandTable.id eq id) and PmsBrandTable.notDeleted() }) {
                it[PmsBrandTable.name] = name
                it[PmsBrandTable.logoUrl] = req.logoUrl.trim().take(512)
                it[PmsBrandTable.description] = req.description.trim().take(512)
                it[PmsBrandTable.sort] = req.sort
                it[PmsBrandTable.status] = req.status.toShort()
            }
        }
        return loadBrand(id)
    }

    suspend fun deleteBrand(id: Long) {
        dbTx {
            val exists = PmsBrandTable.selectAll()
                .where { (PmsBrandTable.id eq id) and PmsBrandTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.BRAND_NOT_FOUND, "品牌不存在")
            val products = PmsProductTable.selectAll()
                .where { (PmsProductTable.brandId eq id) and PmsProductTable.notDeleted() }
                .count()
            if (products > 0) bizError(ErrorCodes.CONFLICT, "品牌下存在商品，无法删除")
            PmsBrandTable.softDeleteById(id)
        }
    }

    private fun validateBrandFields(req: BrandSaveRequest) {
        Validators.requireIn(req.status, listOf(0, 1), "status")
        if (req.sort < 0) paramError("排序不能小于 0", "sort")
        if (req.logoUrl.trim().length > 512) paramError("logoUrl 长度不能超过 512", "logoUrl")
        if (req.description.trim().length > 512) paramError("description 长度不能超过 512", "description")
    }

    private suspend fun loadBrand(id: Long): BrandDto = dbQuery {
        val row = PmsBrandTable.selectAll()
            .where { (PmsBrandTable.id eq id) and PmsBrandTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.BRAND_NOT_FOUND, "品牌不存在")
        toBrandDto(row)
    }

    private fun toBrandDto(row: org.jetbrains.exposed.v1.core.ResultRow): BrandDto = BrandDto(
        id = row[PmsBrandTable.id],
        name = row[PmsBrandTable.name],
        logoUrl = row[PmsBrandTable.logoUrl],
        description = row[PmsBrandTable.description],
        sort = row[PmsBrandTable.sort],
        status = row[PmsBrandTable.status].toInt(),
        createdAt = TimeUtils.formatIso(row[PmsBrandTable.createdAt]) ?: "",
    )

    // ==================== 前台公开查询 ====================

    /** 前台品牌筛选选项：仅启用且未删除品牌，按 sort,id 排序。 */
    suspend fun publicBrands(): List<BrandDto> = dbQuery {
        PmsBrandTable.selectAll()
            .where { (PmsBrandTable.status eq 0.toShort()) and PmsBrandTable.notDeleted() }
            .orderBy(PmsBrandTable.sort to SortOrder.ASC, PmsBrandTable.id to SortOrder.ASC)
            .map { toBrandDto(it) }
    }

    /** 前台类目筛选属性：仅启用且用于筛选的属性及其可选值。 */
    suspend fun publicFilterAttributes(categoryId: Long): List<CategoryAttributeDto> {
        if (categoryId <= 0) paramError("categoryId 不合法", "categoryId")
        return listAttributes(categoryId).filter { it.status == 0 && it.isFilter }
    }

    // ==================== 属性 ====================

    suspend fun listAttributes(categoryId: Long): List<CategoryAttributeDto> = dbQuery {
        if (categoryId <= 0) paramError("categoryId 不能为空", "categoryId")
        val attrs = PmsAttributeTable.selectAll()
            .where { (PmsAttributeTable.categoryId eq categoryId) and PmsAttributeTable.notDeleted() }
            .orderBy(PmsAttributeTable.sort to SortOrder.ASC, PmsAttributeTable.id to SortOrder.ASC)
            .map { mapAttributeRow(it) }
        if (attrs.isEmpty()) return@dbQuery emptyList()
        val attrIds = attrs.map { it.id }
        val values = PmsAttributeValueTable.selectAll()
            .where { (PmsAttributeValueTable.attributeId inList attrIds) and PmsAttributeValueTable.notDeleted() }
            .orderBy(PmsAttributeValueTable.sort to SortOrder.ASC, PmsAttributeValueTable.id to SortOrder.ASC)
            .map { row ->
                row[PmsAttributeValueTable.attributeId] to AttributeValueDto(
                    id = row[PmsAttributeValueTable.id],
                    value = row[PmsAttributeValueTable.value],
                    sort = row[PmsAttributeValueTable.sort],
                )
            }
            .groupBy({ it.first }, { it.second })
        attrs.map { attr ->
            CategoryAttributeDto(
                id = attr.id,
                categoryId = attr.categoryId,
                name = attr.name,
                inputType = attr.inputType,
                isFilter = attr.isFilter,
                isParam = attr.isParam,
                sort = attr.sort,
                status = attr.status,
                values = values[attr.id].orEmpty(),
            )
        }
    }

    private data class AttributeRow(
        val id: Long,
        val categoryId: Long,
        val name: String,
        val inputType: Int,
        val isFilter: Boolean,
        val isParam: Boolean,
        val sort: Int,
        val status: Int,
    )

    private fun mapAttributeRow(row: org.jetbrains.exposed.v1.core.ResultRow): AttributeRow = AttributeRow(
        id = row[PmsAttributeTable.id],
        categoryId = row[PmsAttributeTable.categoryId],
        name = row[PmsAttributeTable.name],
        inputType = row[PmsAttributeTable.inputType].toInt(),
        isFilter = row[PmsAttributeTable.isFilter] == 1.toShort(),
        isParam = row[PmsAttributeTable.isParam] == 1.toShort(),
        sort = row[PmsAttributeTable.sort],
        status = row[PmsAttributeTable.status].toInt(),
    )

    suspend fun createAttribute(req: AttributeSaveRequest): CategoryAttributeDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        validateAttributeFields(req)
        val values = normalizeAttributeValues(req.values)
        val id = dbTx {
            if (req.categoryId <= 0) paramError("categoryId 不能为空", "categoryId")
            val categoryExists = PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.id eq req.categoryId) and PmsCategoryTable.notDeleted() }
                .count() > 0
            if (!categoryExists) bizError(ErrorCodes.CATEGORY_NOT_FOUND, "类目不存在")
            val dup = PmsAttributeTable.selectAll()
                .where {
                    (PmsAttributeTable.categoryId eq req.categoryId) and
                        (PmsAttributeTable.name eq name)
                }
                .count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "属性名称已存在")
            val attrId = PmsAttributeTable.insertAudited {
                it[PmsAttributeTable.categoryId] = req.categoryId
                it[PmsAttributeTable.name] = name
                it[PmsAttributeTable.inputType] = req.inputType.toShort()
                it[PmsAttributeTable.isFilter] = (if (req.isFilter) 1 else 0).toShort()
                it[PmsAttributeTable.isParam] = (if (req.isParam) 1 else 0).toShort()
                it[PmsAttributeTable.sort] = req.sort
                it[PmsAttributeTable.status] = req.status.toShort()
            } get PmsAttributeTable.id
            values.forEachIndexed { index, value ->
                PmsAttributeValueTable.insertAudited {
                    it[PmsAttributeValueTable.attributeId] = attrId
                    it[PmsAttributeValueTable.value] = value
                    it[PmsAttributeValueTable.sort] = index + 1
                }
            }
            attrId
        }
        return loadAttribute(id)
    }

    suspend fun updateAttribute(id: Long, req: AttributeSaveRequest): CategoryAttributeDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        validateAttributeFields(req)
        val values = normalizeAttributeValues(req.values)
        dbTx {
            val existing = PmsAttributeTable.selectAll()
                .where { (PmsAttributeTable.id eq id) and PmsAttributeTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.ATTRIBUTE_NOT_FOUND, "属性不存在")
            val categoryId = if (req.categoryId > 0) req.categoryId else existing[PmsAttributeTable.categoryId]
            val categoryExists = PmsCategoryTable.selectAll()
                .where { (PmsCategoryTable.id eq categoryId) and PmsCategoryTable.notDeleted() }
                .count() > 0
            if (!categoryExists) bizError(ErrorCodes.CATEGORY_NOT_FOUND, "类目不存在")
            val dup = PmsAttributeTable.selectAll()
                .where {
                    (PmsAttributeTable.categoryId eq categoryId) and
                        (PmsAttributeTable.name eq name) and
                        (PmsAttributeTable.id neq id)
                }
                .count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "属性名称已存在")
            PmsAttributeTable.updateAudited({ (PmsAttributeTable.id eq id) and PmsAttributeTable.notDeleted() }) {
                it[PmsAttributeTable.categoryId] = categoryId
                it[PmsAttributeTable.name] = name
                it[PmsAttributeTable.inputType] = req.inputType.toShort()
                it[PmsAttributeTable.isFilter] = (if (req.isFilter) 1 else 0).toShort()
                it[PmsAttributeTable.isParam] = (if (req.isParam) 1 else 0).toShort()
                it[PmsAttributeTable.sort] = req.sort
                it[PmsAttributeTable.status] = req.status.toShort()
            }
            val existingValues = PmsAttributeValueTable.selectAll()
                .where { PmsAttributeValueTable.attributeId eq id }
                .orderBy(PmsAttributeValueTable.sort to SortOrder.ASC, PmsAttributeValueTable.id to SortOrder.ASC)
                .map { row ->
                    Triple(row[PmsAttributeValueTable.id], row[PmsAttributeValueTable.value], row[PmsAttributeValueTable.isDeleted] == 0.toShort())
                }
            val byValue = existingValues.associateBy { it.second }
            val requestedSet = values.toSet()
            values.forEachIndexed { index, value ->
                val existingValue = byValue[value]
                if (existingValue != null) {
                    PmsAttributeValueTable.updateAudited({ PmsAttributeValueTable.id eq existingValue.first }) {
                        it[PmsAttributeValueTable.value] = value
                        it[PmsAttributeValueTable.sort] = index + 1
                        it[PmsAttributeValueTable.isDeleted] = 0.toShort()
                    }
                } else {
                    PmsAttributeValueTable.insertAudited {
                        it[PmsAttributeValueTable.attributeId] = id
                        it[PmsAttributeValueTable.value] = value
                        it[PmsAttributeValueTable.sort] = index + 1
                    }
                }
            }
            existingValues
                .filter { it.third && it.second !in requestedSet }
                .forEach { old ->
                    PmsAttributeValueTable.softDeleteById(old.first)
                }
        }
        return loadAttribute(id)
    }

    suspend fun deleteAttribute(id: Long) {
        dbTx {
            val exists = PmsAttributeTable.selectAll()
                .where { (PmsAttributeTable.id eq id) and PmsAttributeTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.ATTRIBUTE_NOT_FOUND, "属性不存在")
            PmsAttributeTable.softDeleteById(id)
            PmsAttributeValueTable.softDeleteWhere {
                (PmsAttributeValueTable.attributeId eq id) and PmsAttributeValueTable.notDeleted()
            }
        }
    }

    private fun validateAttributeFields(req: AttributeSaveRequest) {
        Validators.requireIn(req.inputType, listOf(0, 1, 2), "inputType")
        Validators.requireIn(req.status, listOf(0, 1), "status")
        if (req.sort < 0) paramError("排序不能小于 0", "sort")
    }

    private fun normalizeAttributeValues(raw: List<String>): List<String> {
        val result = LinkedHashSet<String>()
        raw.forEach { item ->
            val value = item.trim()
            if (value.isEmpty()) return@forEach
            if (value.length > 128) paramError("属性值长度不能超过 128", "values")
            result.add(value)
        }
        return result.toList()
    }

    private suspend fun loadAttribute(id: Long): CategoryAttributeDto = dbQuery {
        val row = PmsAttributeTable.selectAll()
            .where { (PmsAttributeTable.id eq id) and PmsAttributeTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.ATTRIBUTE_NOT_FOUND, "属性不存在")
        val attr = mapAttributeRow(row)
        val values = PmsAttributeValueTable.selectAll()
            .where { (PmsAttributeValueTable.attributeId eq id) and PmsAttributeValueTable.notDeleted() }
            .orderBy(PmsAttributeValueTable.sort to SortOrder.ASC, PmsAttributeValueTable.id to SortOrder.ASC)
            .map { r ->
                AttributeValueDto(
                    id = r[PmsAttributeValueTable.id],
                    value = r[PmsAttributeValueTable.value],
                    sort = r[PmsAttributeValueTable.sort],
                )
            }
        CategoryAttributeDto(
            id = attr.id,
            categoryId = attr.categoryId,
            name = attr.name,
            inputType = attr.inputType,
            isFilter = attr.isFilter,
            isParam = attr.isParam,
            sort = attr.sort,
            status = attr.status,
            values = values,
        )
    }

    // ==================== 规格模板 ====================

    suspend fun listSpecTemplates(): List<SpecTemplateDto> = dbQuery {
        PmsSpecTemplateTable.selectAll()
            .where { PmsSpecTemplateTable.notDeleted() }
            .orderBy(PmsSpecTemplateTable.sort to SortOrder.ASC, PmsSpecTemplateTable.id to SortOrder.ASC)
            .map { toSpecTemplateDto(it) }
    }

    suspend fun createSpecTemplate(req: SpecTemplateSaveRequest): SpecTemplateDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        val dimensions = normalizeTemplateDimensions(req.dimensions)
        validateSpecFields(req)
        val id = dbTx {
            val dup = PmsSpecTemplateTable.selectAll().where { PmsSpecTemplateTable.name eq name }.count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "规格模板名称已存在")
            PmsSpecTemplateTable.insertAudited {
                it[PmsSpecTemplateTable.name] = name
                it[PmsSpecTemplateTable.dimensionsJson] = ProductJson.encode(dimensions)
                it[PmsSpecTemplateTable.sort] = req.sort
                it[PmsSpecTemplateTable.status] = req.status.toShort()
            } get PmsSpecTemplateTable.id
        }
        return loadSpecTemplate(id)
    }

    suspend fun updateSpecTemplate(id: Long, req: SpecTemplateSaveRequest): SpecTemplateDto {
        val name = req.name.trim()
        Validators.requireLength(name, 1, 64, "name")
        val dimensions = normalizeTemplateDimensions(req.dimensions)
        validateSpecFields(req)
        dbTx {
            val exists = PmsSpecTemplateTable.selectAll()
                .where { (PmsSpecTemplateTable.id eq id) and PmsSpecTemplateTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.SPEC_TEMPLATE_NOT_FOUND, "规格模板不存在")
            val dup = PmsSpecTemplateTable.selectAll()
                .where { (PmsSpecTemplateTable.name eq name) and (PmsSpecTemplateTable.id neq id) }
                .count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "规格模板名称已存在")
            PmsSpecTemplateTable.updateAudited({
                (PmsSpecTemplateTable.id eq id) and PmsSpecTemplateTable.notDeleted()
            }) {
                it[PmsSpecTemplateTable.name] = name
                it[PmsSpecTemplateTable.dimensionsJson] = ProductJson.encode(dimensions)
                it[PmsSpecTemplateTable.sort] = req.sort
                it[PmsSpecTemplateTable.status] = req.status.toShort()
            }
        }
        return loadSpecTemplate(id)
    }

    suspend fun deleteSpecTemplate(id: Long) {
        dbTx {
            val exists = PmsSpecTemplateTable.selectAll()
                .where { (PmsSpecTemplateTable.id eq id) and PmsSpecTemplateTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.SPEC_TEMPLATE_NOT_FOUND, "规格模板不存在")
            PmsSpecTemplateTable.softDeleteById(id)
        }
    }

    private fun normalizeTemplateDimensions(dimensions: List<SpecDimensionDto>): List<SpecDimensionDto> {
        if (dimensions.isEmpty()) paramError("规格维度不能为空", "dimensions")
        return normalizeSpecDimensions(dimensions)
    }

    private fun validateSpecFields(req: SpecTemplateSaveRequest) {
        Validators.requireIn(req.status, listOf(0, 1), "status")
        if (req.sort < 0) paramError("排序不能小于 0", "sort")
    }

    private suspend fun loadSpecTemplate(id: Long): SpecTemplateDto = dbQuery {
        val row = PmsSpecTemplateTable.selectAll()
            .where { (PmsSpecTemplateTable.id eq id) and PmsSpecTemplateTable.notDeleted() }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.SPEC_TEMPLATE_NOT_FOUND, "规格模板不存在")
        toSpecTemplateDto(row)
    }

    private fun toSpecTemplateDto(row: org.jetbrains.exposed.v1.core.ResultRow): SpecTemplateDto = SpecTemplateDto(
        id = row[PmsSpecTemplateTable.id],
        name = row[PmsSpecTemplateTable.name],
        dimensions = decodeSpecs(row[PmsSpecTemplateTable.dimensionsJson]),
        sort = row[PmsSpecTemplateTable.sort],
        status = row[PmsSpecTemplateTable.status].toInt(),
    )
}
