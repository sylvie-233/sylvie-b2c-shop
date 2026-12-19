package com.sylvie.shop.product.web

import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminDelete
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.product.application.AttributeSaveRequest
import com.sylvie.shop.product.application.AuditReviewRequest
import com.sylvie.shop.product.application.AnswerAuditRequest
import com.sylvie.shop.product.application.BatchPublishRequest
import com.sylvie.shop.product.application.BrandSaveRequest
import com.sylvie.shop.product.application.CatalogAdminService
import com.sylvie.shop.product.application.CategorySaveRequest
import com.sylvie.shop.product.application.CategorySortRequest
import com.sylvie.shop.product.application.CategoryUpdateRequest
import com.sylvie.shop.product.application.HideReviewRequest
import com.sylvie.shop.product.application.HotKeywordAdminService
import com.sylvie.shop.product.application.HotKeywordSaveRequest
import com.sylvie.shop.product.application.ImportRequest
import com.sylvie.shop.product.application.ProductAdminService
import com.sylvie.shop.product.application.ProductSaveRequest
import com.sylvie.shop.product.application.PublishRequest
import com.sylvie.shop.product.application.QuestionAuditRequest
import com.sylvie.shop.product.application.QuestionStatusRequest
import com.sylvie.shop.product.application.ReplyReviewRequest
import com.sylvie.shop.product.application.ReviewAdminService
import com.sylvie.shop.product.application.SensitiveWordImportRequest
import com.sylvie.shop.product.application.SensitiveWordSaveRequest
import com.sylvie.shop.product.application.SpecTemplateSaveRequest
import io.ktor.server.routing.Route

class AdminProductApiModule(
    private val productAdminService: ProductAdminService,
    private val catalogAdminService: CatalogAdminService,
    private val reviewAdminService: ReviewAdminService,
    private val hotKeywordService: HotKeywordAdminService,
) : ApiModule {
    override val basePath: String = "/api/admin"

    override fun Route.register() {
        registerProducts()
        registerCategories()
        registerBrands()
        registerAttributes()
        registerSpecTemplates()
        registerReviews()
        registerQuestions()
        registerSensitiveWords()
        registerHotKeywords()
    }

    private fun Route.registerProducts() {
        adminGet("/products", "product:list") {
            productAdminService.listProducts(
                keyword = query("keyword"),
                categoryId = queryLong("categoryId"),
                brandId = queryLong("brandId"),
                status = queryInt("status"),
                minStock = queryInt("minStock"),
                maxStock = queryInt("maxStock"),
                query = queryPage(),
            )
        }
        adminGet("/products/import-template", "product:import") {
            productAdminService.importTemplateCsv()
        }
        adminGet("/products/export", "product:list", "商品管理") {
            productAdminService.exportProducts()
        }
        adminPost("/products/import", "product:import", "商品管理", "批量导入商品") {
            val result = productAdminService.importProducts(body<ImportRequest>())
            opSummary = "批量导入商品 共 ${result.totalRows} 行，成功 ${result.successRows} 行，失败 ${result.failRows} 行"
            result
        }
        adminPost("/products/batch-publish", "product:publish", "商品管理", "批量上下架") {
            val req = body<BatchPublishRequest>()
            val result = productAdminService.batchPublish(req)
            opSummary = "批量${if (req.publish) "上架" else "下架"}：成功 ${result.successCount}，失败 ${result.failCount}"
            result
        }
        adminGet("/products/{id}", "product:list") {
            productAdminService.getProduct(longParam("id"))
        }
        adminPost("/products", "product:create", "商品管理", "新增商品") {
            val created = productAdminService.createProduct(body<ProductSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增商品 ${created.name}（${created.productNo}）"
            created
        }
        adminPut("/products/{id}", "product:update", "商品管理", "编辑商品") {
            val id = longParam("id")
            val updated = productAdminService.updateProduct(id, body<ProductSaveRequest>())
            opObjectId = id.toString()
            opSummary = "编辑商品 ${updated.name}（${updated.productNo}）"
            updated
        }
        adminDelete("/products/{id}", "product:delete", "商品管理", "删除商品") {
            val id = longParam("id")
            productAdminService.deleteProduct(id)
            opObjectId = id.toString()
            opSummary = "删除商品 #$id"
            null
        }
        adminPost("/products/{id}/publish", "product:publish", "商品管理", "商品上下架") {
            val id = longParam("id")
            val req = body<PublishRequest>()
            val updated = productAdminService.publishProduct(id, req.publish)
            opObjectId = id.toString()
            opSummary = "商品「${updated.name}」${if (req.publish) "上架" else "下架"}"
            updated
        }
        adminPost("/products/{id}/copy", "product:update", "商品管理", "复制商品") {
            val id = longParam("id")
            val copied = productAdminService.copyProduct(id)
            opObjectId = copied.id.toString()
            opSummary = "复制商品 #$id -> #${copied.id} ${copied.name}"
            copied
        }
    }

    private fun Route.registerCategories() {
        adminGet("/categories/tree", "category:view") {
            catalogAdminService.adminCategoryTree()
        }
        adminPut("/categories/sort", "category:manage", "类目管理", "类目排序") {
            catalogAdminService.sortCategories(body<CategorySortRequest>())
            null
        }
        adminPost("/categories", "category:manage", "类目管理", "新增类目") {
            val created = catalogAdminService.createCategory(body<CategorySaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增类目 ${created.name}"
            created
        }
        adminPut("/categories/{id}", "category:manage", "类目管理", "修改类目") {
            val id = longParam("id")
            val updated = catalogAdminService.updateCategory(id, body<CategoryUpdateRequest>())
            opObjectId = id.toString()
            opSummary = "修改类目 ${updated.name}"
            updated
        }
        adminDelete("/categories/{id}", "category:manage", "类目管理", "删除类目") {
            val id = longParam("id")
            catalogAdminService.deleteCategory(id)
            opObjectId = id.toString()
            opSummary = "删除类目 #$id"
            null
        }
    }

    private fun Route.registerBrands() {
        adminGet("/brands", "brand:view") {
            catalogAdminService.listBrands(query("keyword"), queryInt("status"), queryPage())
        }
        adminPost("/brands", "brand:manage", "品牌管理", "新增品牌") {
            val created = catalogAdminService.createBrand(body<BrandSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增品牌 ${created.name}"
            created
        }
        adminPut("/brands/{id}", "brand:manage", "品牌管理", "修改品牌") {
            val id = longParam("id")
            val updated = catalogAdminService.updateBrand(id, body<BrandSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改品牌 ${updated.name}"
            updated
        }
        adminDelete("/brands/{id}", "brand:manage", "品牌管理", "删除品牌") {
            val id = longParam("id")
            catalogAdminService.deleteBrand(id)
            opObjectId = id.toString()
            opSummary = "删除品牌 #$id"
            null
        }
    }

    private fun Route.registerAttributes() {
        adminGet("/attributes", "attribute:view") {
            val categoryId = queryLong("categoryId") ?: paramError("categoryId 不能为空", "categoryId")
            catalogAdminService.listAttributes(categoryId)
        }
        adminPost("/attributes", "attribute:manage", "属性管理", "新增属性") {
            val created = catalogAdminService.createAttribute(body<AttributeSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增属性 ${created.name}"
            created
        }
        adminPut("/attributes/{id}", "attribute:manage", "属性管理", "修改属性") {
            val id = longParam("id")
            val updated = catalogAdminService.updateAttribute(id, body<AttributeSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改属性 ${updated.name}"
            updated
        }
        adminDelete("/attributes/{id}", "attribute:manage", "属性管理", "删除属性") {
            val id = longParam("id")
            catalogAdminService.deleteAttribute(id)
            opObjectId = id.toString()
            opSummary = "删除属性 #$id"
            null
        }
    }

    private fun Route.registerSpecTemplates() {
        adminGet("/spec-templates", "spec:manage") {
            catalogAdminService.listSpecTemplates()
        }
        adminPost("/spec-templates", "spec:manage", "规格模板", "新增规格模板") {
            val created = catalogAdminService.createSpecTemplate(body<SpecTemplateSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增规格模板 ${created.name}"
            created
        }
        adminPut("/spec-templates/{id}", "spec:manage", "规格模板", "修改规格模板") {
            val id = longParam("id")
            val updated = catalogAdminService.updateSpecTemplate(id, body<SpecTemplateSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改规格模板 ${updated.name}"
            updated
        }
        adminDelete("/spec-templates/{id}", "spec:manage", "规格模板", "删除规格模板") {
            val id = longParam("id")
            catalogAdminService.deleteSpecTemplate(id)
            opObjectId = id.toString()
            opSummary = "删除规格模板 #$id"
            null
        }
    }

    private fun Route.registerReviews() {
        adminGet("/reviews", "review:view") {
            reviewAdminService.listReviews(
                productId = queryLong("productId"),
                rating = queryInt("rating"),
                hasImage = queryBool("hasImage"),
                isShow = queryBinaryInt("isShow"),
                auditStatus = queryInt("auditStatus"),
                keyword = query("keyword"),
                query = queryPage(),
            )
        }
        adminPut("/reviews/{id}/hide", "review:manage", "评价管理", "隐藏评价") {
            val id = longParam("id")
            val req = body<HideReviewRequest>()
            val updated = reviewAdminService.hideReview(id, req)
            opObjectId = id.toString()
            opSummary = if (req.hidden) "隐藏评价 #$id，原因：${req.reason}" else "恢复展示评价 #$id"
            updated
        }
        adminPut("/reviews/{id}/audit", "review:manage", "评价管理", "审核评价") {
            val id = longParam("id")
            val req = body<AuditReviewRequest>()
            val updated = reviewAdminService.auditReview(id, req)
            opObjectId = id.toString()
            opSummary = "审核评价 #$id：${if (req.auditStatus == 0) "通过" else "驳回"}"
            updated
        }
        adminPost("/reviews/{id}/reply", "review:manage", "评价管理", "回复评价") {
            val id = longParam("id")
            val req = body<ReplyReviewRequest>()
            val updated = reviewAdminService.replyReview(id, req)
            opObjectId = id.toString()
            opSummary = "回复评价 #$id"
            updated
        }
    }

    private fun Route.registerQuestions() {
        adminGet("/questions", "review:view") {
            reviewAdminService.listQuestions(
                productId = queryLong("productId"),
                auditStatus = queryInt("auditStatus"),
                status = queryInt("status"),
                query = queryPage(),
            )
        }
        adminPut("/questions/{id}/audit", "review:manage", "评价管理", "审核问答") {
            val id = longParam("id")
            val req = body<QuestionAuditRequest>()
            val updated = reviewAdminService.auditQuestion(id, req)
            opObjectId = id.toString()
            opSummary = "审核问答 #$id：${if (req.auditStatus == 0) "通过" else "驳回"}"
            updated
        }
        adminPut("/questions/{id}/status", "review:manage", "评价管理", "显示/隐藏问答") {
            val id = longParam("id")
            val req = body<QuestionStatusRequest>()
            val updated = reviewAdminService.updateQuestionStatus(id, req)
            opObjectId = id.toString()
            opSummary = "问答 #$id ${if (req.status == 1) "显示" else "隐藏"}"
            updated
        }
        adminDelete("/questions/{id}", "review:manage", "评价管理", "删除问答") {
            val id = longParam("id")
            reviewAdminService.deleteQuestion(id)
            opObjectId = id.toString()
            opSummary = "删除问答 #$id"
            null
        }
        adminPut("/answers/{id}/audit", "review:manage", "评价管理", "审核回答") {
            val id = longParam("id")
            val req = body<AnswerAuditRequest>()
            val updated = reviewAdminService.auditAnswer(id, req)
            opObjectId = id.toString()
            opSummary = "审核回答 #$id：${if (req.auditStatus == 0) "通过" else "驳回"}"
            updated
        }
    }

    private fun Route.registerSensitiveWords() {
        adminGet("/sensitive-words", "review:view") {
            reviewAdminService.listSensitiveWords(query("keyword"), queryPage())
        }
        adminGet("/sensitive-words/export", "review:view", "评价管理") {
            reviewAdminService.exportSensitiveWords()
        }
        adminPost("/sensitive-words/import", "review:manage", "评价管理", "导入敏感词") {
            val result = reviewAdminService.importSensitiveWords(body<SensitiveWordImportRequest>())
            opSummary = "导入敏感词：成功 ${result.importedCount}，跳过 ${result.skippedCount}"
            result
        }
        adminPost("/sensitive-words", "review:manage", "评价管理", "新增敏感词") {
            val created = reviewAdminService.createSensitiveWord(body<SensitiveWordSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增敏感词 ${created.word}"
            created
        }
        adminDelete("/sensitive-words/{id}", "review:manage", "评价管理", "删除敏感词") {
            val id = longParam("id")
            reviewAdminService.deleteSensitiveWord(id)
            opObjectId = id.toString()
            opSummary = "删除敏感词 #$id"
            null
        }
    }

    private fun Route.registerHotKeywords() {
        adminGet("/hot-keywords", "product:hot_keyword", "商品管理") {
            hotKeywordService.list(query("keyword"), queryPage())
        }
        adminPost("/hot-keywords", "product:hot_keyword", "商品管理", "新增热搜词") {
            val created = hotKeywordService.create(body<HotKeywordSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "新增热搜词 ${created.keyword}"
            created
        }
        adminPut("/hot-keywords/{id}", "product:hot_keyword", "商品管理", "修改热搜词") {
            val id = longParam("id")
            val updated = hotKeywordService.update(id, body<HotKeywordSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改热搜词 ${updated.keyword}"
            updated
        }
        adminDelete("/hot-keywords/{id}", "product:hot_keyword", "商品管理", "删除热搜词") {
            val id = longParam("id")
            hotKeywordService.delete(id)
            opObjectId = id.toString()
            opSummary = "删除热搜词 #$id"
            null
        }
    }
}
