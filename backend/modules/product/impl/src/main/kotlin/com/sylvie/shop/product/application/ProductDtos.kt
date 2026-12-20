package com.sylvie.shop.product.application

import kotlinx.serialization.Serializable

// ==================== 前台通用 DTO ====================

@Serializable
data class CategoryNodeDto(
    val id: Long,
    val name: String,
    val parentId: Long,
    val level: Int,
    val iconUrl: String = "",
    val children: List<CategoryNodeDto> = emptyList(),
)

@Serializable
data class SpecDimensionDto(
    val name: String = "",
    val values: List<String> = emptyList(),
)

@Serializable
data class ProductCardDto(
    val id: Long,
    val name: String,
    val subtitle: String = "",
    val mainImage: String = "",
    val priceMin: String,
    val priceMax: String,
    val marketPrice: String,
    val salesCount: Int = 0,
    val stockTotal: Int = 0,
    val tags: List<String> = emptyList(),
    val soldOut: Boolean = false,
    val isNew: Boolean = false,
    val isHot: Boolean = false,
)

@Serializable
data class SkuDto(
    val id: Long,
    val skuCode: String,
    val name: String,
    val specValues: Map<String, String> = emptyMap(),
    val price: String,
    val marketPrice: String,
    val memberPrice: String,
    val activityPrice: String? = null,
    val activityId: Long? = null,
    val activityName: String? = null,
    val activityType: Int? = null,
    val activityEndAt: String? = null,
    val effectivePrice: String,
    val stockAvailable: Int = 0,
    val stockStatus: Int = 0,
    val imageUrl: String = "",
    val perUserLimit: Int = 0,
    val activityLimitPerUser: Int = 0,
    val status: Int = 1,
)

@Serializable
data class ProductAttrItemDto(
    val id: Long,
    val name: String,
    val value: String,
)

@Serializable
data class ReviewSummaryDto(
    val reviewCount: Int = 0,
    val goodRate: String = "0.00",
    val ratingCounts: Map<String, Int> = emptyMap(),
    val withImageCount: Int = 0,
)

@Serializable
data class ProductDetailDto(
    val id: Long,
    val name: String,
    val subtitle: String = "",
    val productNo: String = "",
    val categoryId: Long,
    val categoryName: String = "",
    val brandId: Long,
    val brandName: String = "",
    val mainImage: String = "",
    val images: List<String> = emptyList(),
    val videoUrl: String = "",
    val priceMin: String,
    val priceMax: String,
    val marketPrice: String,
    val memberPriceMin: String = "0.00",
    val serviceTags: List<String> = emptyList(),
    val specs: List<SpecDimensionDto> = emptyList(),
    val skus: List<SkuDto> = emptyList(),
    val attributes: List<ProductAttrItemDto> = emptyList(),
    val detailHtml: String = "",
    val detailImages: List<String> = emptyList(),
    val tags: List<String> = emptyList(),
    val isNew: Boolean = false,
    val isHot: Boolean = false,
    val soldOut: Boolean = false,
    val reviewSummary: ReviewSummaryDto = ReviewSummaryDto(),
    val status: Int = 0,
)

@Serializable
data class ReviewDto(
    val id: Long,
    val productId: Long,
    val skuId: Long,
    val skuName: String = "",
    val userNickname: String = "",
    val userAvatar: String = "",
    val rating: Int = 5,
    val content: String = "",
    val images: List<String> = emptyList(),
    val isAnonymous: Boolean = false,
    val appendContent: String = "",
    val appendImages: List<String> = emptyList(),
    val appendAt: String? = null,
    val merchantReply: String = "",
    val repliedAt: String? = null,
    val likeCount: Int = 0,
    val liked: Boolean = false,
    /** 是否为当前登录用户本人发布的评价（未登录恒为 false），用于控制「追评」入口。 */
    val mine: Boolean = false,
    val createdAt: String = "",
)

@Serializable
data class ReviewListResponseDto(
    val summary: ReviewSummaryDto,
    val page: com.sylvie.shop.platform.common.PageResult<ReviewDto>,
)

@Serializable
data class LikeResponseDto(
    val liked: Boolean,
    val likeCount: Int,
)

@Serializable
data class ReviewAppendRequest(
    val content: String = "",
    val images: List<String> = emptyList(),
)

@Serializable
data class AnswerDto(
    val id: Long,
    val userNickname: String = "",
    val content: String = "",
    val isMerchant: Boolean = false,
    val createdAt: String = "",
)

@Serializable
data class QuestionDto(
    val id: Long,
    val productId: Long,
    val userNickname: String = "",
    val content: String = "",
    val isAnonymous: Boolean = false,
    val answerCount: Int = 0,
    val createdAt: String = "",
    val answers: List<AnswerDto> = emptyList(),
)

@Serializable
data class QuestionCreateRequest(
    val productId: Long = 0,
    val content: String = "",
    val isAnonymous: Boolean = false,
)

@Serializable
data class AnswerCreateRequest(
    val content: String = "",
)

@Serializable
data class IdResponseDto(
    val id: Long,
)

// ==================== 后台商品 DTO ====================

@Serializable
data class AdminProductItemDto(
    val id: Long,
    val productNo: String = "",
    val name: String,
    val subtitle: String = "",
    val mainImage: String = "",
    val categoryId: Long,
    val categoryName: String = "",
    val brandId: Long,
    val brandName: String = "",
    val priceMin: String,
    val priceMax: String,
    val stockTotal: Int = 0,
    val salesCount: Int = 0,
    val status: Int = 0,
    val isNew: Boolean = false,
    val isHot: Boolean = false,
    val isRecommend: Boolean = false,
    val skuCount: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class AdminSkuDto(
    val id: Long,
    val skuCode: String,
    val name: String,
    val specValues: Map<String, String> = emptyMap(),
    val price: String,
    val marketPrice: String,
    val memberPrice: String,
    val costPrice: String,
    val weight: String = "0.000",
    val barcode: String = "",
    val imageUrl: String = "",
    val perUserLimit: Int = 0,
    val status: Int = 1,
    val sort: Int = 0,
    val stockAvailable: Int = 0,
    val initialStock: Int = 0,
)

@Serializable
data class AdminProductDetailDto(
    val id: Long,
    val productNo: String = "",
    val name: String,
    val subtitle: String = "",
    val categoryId: Long,
    val categoryName: String = "",
    val brandId: Long,
    val brandName: String = "",
    val unit: String = "件",
    val weight: String = "0.000",
    val mainImage: String = "",
    val videoUrl: String = "",
    val serviceTags: List<String> = emptyList(),
    val priceMin: String,
    val priceMax: String,
    val marketPrice: String,
    val stockTotal: Int = 0,
    val salesCount: Int = 0,
    val status: Int = 0,
    val auditStatus: Int = 0,
    val isNew: Boolean = false,
    val isHot: Boolean = false,
    val isRecommend: Boolean = false,
    val sort: Int = 0,
    val specTemplateId: Long = 0,
    val specs: List<SpecDimensionDto> = emptyList(),
    val detailHtml: String = "",
    val detailImages: List<String> = emptyList(),
    val attributes: List<ProductAttrItemDto> = emptyList(),
    val skus: List<AdminSkuDto> = emptyList(),
    val createdAt: String = "",
    val updatedAt: String? = null,
)

@Serializable
data class AttrValueInput(
    val attributeId: Long = 0,
    val value: String = "",
)

@Serializable
data class SkuSaveInput(
    val id: Long? = null,
    val skuCode: String = "",
    val name: String = "",
    val specValues: Map<String, String> = emptyMap(),
    val price: String = "0",
    val marketPrice: String = "0",
    val memberPrice: String = "0",
    val costPrice: String = "0",
    val weight: String = "0",
    val barcode: String = "",
    val imageUrl: String = "",
    val perUserLimit: Int = 0,
    val status: Int = 1,
    val sort: Int = 0,
    val initialStock: Int = 0,
)

@Serializable
data class ProductSaveRequest(
    val name: String = "",
    val subtitle: String = "",
    val categoryId: Long = 0,
    val brandId: Long = 0,
    val unit: String = "件",
    val weight: String = "0",
    val mainImage: String = "",
    val videoUrl: String = "",
    val serviceTags: List<String> = emptyList(),
    val detailHtml: String = "",
    val detailImages: List<String> = emptyList(),
    val isNew: Boolean = false,
    val isHot: Boolean = false,
    val isRecommend: Boolean = false,
    val sort: Int = 0,
    val status: Int = 0,
    val specTemplateId: Long = 0,
    val specs: List<SpecDimensionDto> = emptyList(),
    val skus: List<SkuSaveInput> = emptyList(),
    val attributes: List<AttrValueInput> = emptyList(),
)

@Serializable
data class PublishRequest(
    val publish: Boolean = false,
)

@Serializable
data class BatchPublishRequest(
    val ids: List<Long> = emptyList(),
    val publish: Boolean = false,
)

@Serializable
data class BatchPublishError(
    val id: Long,
    val message: String,
)

@Serializable
data class BatchPublishResult(
    val successCount: Int = 0,
    val failCount: Int = 0,
    val errors: List<BatchPublishError> = emptyList(),
)

@Serializable
data class ImportRequest(
    val content: String = "",
)

@Serializable
data class ImportError(
    val row: Int,
    val skuCode: String = "",
    val message: String = "",
)

@Serializable
data class ImportResult(
    val totalRows: Int = 0,
    val successRows: Int = 0,
    val failRows: Int = 0,
    val errors: List<ImportError> = emptyList(),
)

// ==================== 后台类目 / 品牌 / 属性 / 规格模板 DTO ====================

@Serializable
data class AdminCategoryNodeDto(
    val id: Long,
    val name: String,
    val parentId: Long,
    val level: Int,
    val iconUrl: String = "",
    val sort: Int = 0,
    val isShow: Boolean = true,
    val children: List<AdminCategoryNodeDto> = emptyList(),
)

@Serializable
data class CategorySaveRequest(
    val parentId: Long = 0,
    val name: String = "",
    val sort: Int = 0,
    val iconUrl: String = "",
    val isShow: Boolean = true,
)

@Serializable
data class CategoryUpdateRequest(
    val name: String = "",
    val sort: Int = 0,
    val iconUrl: String = "",
    val isShow: Boolean = true,
)

@Serializable
data class CategorySortItem(
    val id: Long = 0,
    val sort: Int = 0,
)

@Serializable
data class CategorySortRequest(
    val items: List<CategorySortItem> = emptyList(),
)

@Serializable
data class BrandDto(
    val id: Long,
    val name: String,
    val logoUrl: String = "",
    val description: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class BrandSaveRequest(
    val name: String = "",
    val logoUrl: String = "",
    val description: String = "",
    val sort: Int = 0,
    val status: Int = 0,
)

@Serializable
data class AttributeValueDto(
    val id: Long,
    val value: String,
    val sort: Int = 0,
)

@Serializable
data class CategoryAttributeDto(
    val id: Long,
    val categoryId: Long,
    val name: String,
    val inputType: Int = 0,
    val isFilter: Boolean = true,
    val isParam: Boolean = true,
    val sort: Int = 0,
    val status: Int = 0,
    val values: List<AttributeValueDto> = emptyList(),
)

@Serializable
data class AttributeSaveRequest(
    val categoryId: Long = 0,
    val name: String = "",
    val inputType: Int = 0,
    val isFilter: Boolean = true,
    val isParam: Boolean = true,
    val sort: Int = 0,
    val status: Int = 0,
    val values: List<String> = emptyList(),
)

@Serializable
data class SpecTemplateDto(
    val id: Long,
    val name: String,
    val dimensions: List<SpecDimensionDto> = emptyList(),
    val sort: Int = 0,
    val status: Int = 0,
)

@Serializable
data class SpecTemplateSaveRequest(
    val name: String = "",
    val dimensions: List<SpecDimensionDto> = emptyList(),
    val sort: Int = 0,
    val status: Int = 0,
)

// ==================== 后台评价 / 问答 / 敏感词 DTO ====================

@Serializable
data class AdminReviewDto(
    val id: Long,
    val orderNo: String = "",
    val productId: Long,
    val productName: String = "",
    val skuName: String = "",
    val userNickname: String = "",
    val rating: Int = 5,
    val content: String = "",
    val images: List<String> = emptyList(),
    val isAnonymous: Boolean = false,
    val isShow: Boolean = true,
    val auditStatus: Int = 0,
    val hideReason: String = "",
    val merchantReply: String = "",
    val repliedAt: String? = null,
    val likeCount: Int = 0,
    val appendContent: String = "",
    val appendImages: List<String> = emptyList(),
    val appendAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class HideReviewRequest(
    val hidden: Boolean = false,
    val reason: String = "",
)

@Serializable
data class AuditReviewRequest(
    val auditStatus: Int = 0,
    val reason: String = "",
)

@Serializable
data class ReplyReviewRequest(
    val content: String = "",
)

@Serializable
data class AdminAnswerDto(
    val id: Long,
    val questionId: Long = 0,
    val userId: Long = 0,
    val userNickname: String = "",
    val content: String = "",
    val isMerchant: Boolean = false,
    val auditStatus: Int = 0,
    val status: Int = 1,
    val createdAt: String = "",
)

@Serializable
data class AdminQuestionDto(
    val id: Long,
    val productId: Long,
    val productName: String = "",
    val userNickname: String = "",
    val content: String = "",
    val isAnonymous: Boolean = false,
    val auditStatus: Int = 0,
    val status: Int = 0,
    val answerCount: Int = 0,
    val createdAt: String = "",
    val answers: List<AdminAnswerDto> = emptyList(),
)

@Serializable
data class QuestionAuditRequest(
    val auditStatus: Int = 0,
)

@Serializable
data class QuestionStatusRequest(
    val status: Int = 0,
)

@Serializable
data class AnswerAuditRequest(
    val auditStatus: Int = 0,
    val status: Int? = null,
)

@Serializable
data class SensitiveWordDto(
    val id: Long,
    val word: String,
    val status: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class SensitiveWordSaveRequest(
    val word: String = "",
    val status: Int = 0,
)

@Serializable
data class SensitiveWordImportRequest(
    val words: List<String> = emptyList(),
)

@Serializable
data class SensitiveWordImportResult(
    val importedCount: Int = 0,
    val skippedCount: Int = 0,
)
