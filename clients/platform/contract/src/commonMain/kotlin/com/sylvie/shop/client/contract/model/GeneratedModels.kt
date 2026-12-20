// AUTO-GENERATED FROM contracts/openapi.yaml — DO NOT EDIT.
// 由 `clients/gradlew generateClientContract` 生成；接口变更请修改契约后重新生成，禁止手工编辑本文件。
package com.sylvie.shop.client.contract.model

import kotlinx.serialization.Serializable

@Serializable
data class ActivityDto(
    val id: Long,
    val activityNo: String,
    val name: String,
    val type: Int,
    val startAt: String,
    val endAt: String,
    val description: String,
    val coverUrl: String,
    val ruleJson: String,
    val limitPerUser: Int,
    val scopeType: Int,
    val items: List<ActivityItemDto>,
)

@Serializable
data class ActivityItemDto(
    val id: Long,
    val activityId: Long,
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val imageUrl: String,
    val originalPrice: String,
    val activityPrice: String,
    val activityStock: Int,
    val soldCount: Int,
    val stockAvailable: Int,
    val limitPerUser: Int,
    val skuStatus: Int,
)

@Serializable
data class ActivityTrackRequest(
    val action: String,
)

@Serializable
data class AddCartItemRequest(
    val skuId: Long? = null,
    val quantity: Int? = null,
)

@Serializable
data class AddressDto(
    val id: Long,
    val receiverName: String,
    val receiverPhone: String,
    val province: String,
    val city: String,
    val district: String,
    val detailAddress: String,
    val postalCode: String,
    val tag: String,
    val isDefault: Boolean,
)

@Serializable
data class AddressSaveRequest(
    val receiverName: String? = null,
    val receiverPhone: String? = null,
    val province: String? = null,
    val city: String? = null,
    val district: String? = null,
    val detailAddress: String? = null,
    val postalCode: String? = null,
    val tag: String? = null,
    val isDefault: Boolean? = null,
)

@Serializable
data class AfterSaleDetailDto(
    val id: Long,
    val afterSaleNo: String,
    val orderId: Long,
    val orderNo: String,
    val orderItemId: Long,
    val userId: Long,
    val type: Int,
    val reasonCode: String,
    val reasonText: String,
    val description: String,
    val images: List<String>,
    val quantity: Int,
    val applyAmount: String,
    val approvedAmount: String,
    val refundNo: String,
    val refundAmount: String,
    val returnCompanyName: String,
    val returnTrackingNo: String,
    val returnShippedAt: String? = null,
    val status: Int,
    val rejectReason: String,
    val auditedBy: Long,
    val auditedAt: String? = null,
    val receivedAt: String? = null,
    val exchangeCompanyName: String,
    val exchangeTrackingNo: String,
    val exchangeDeliveredAt: String? = null,
    val finishedAt: String? = null,
    val closeReason: String,
    val appealStatus: Int,
    val appealText: String,
    val appealAt: String? = null,
    val createdAt: String,
    val updatedAt: String,
    val remainingHours: Double,
    val overdue: Boolean,
    val order: AfterSaleOrderBriefDto,
    val item: AfterSaleItemBriefDto,
    val logs: List<AfterSaleLogDto>,
)

@Serializable
data class AfterSaleItemBriefDto(
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val imageUrl: String,
    val price: String,
    val quantity: Int,
    val payAmount: String,
)

@Serializable
data class AfterSaleListItemDto(
    val afterSaleNo: String,
    val orderNo: String,
    val orderItemId: Long,
    val type: Int,
    val status: Int,
    val reasonText: String,
    val quantity: Int,
    val applyAmount: String,
    val approvedAmount: String,
    val refundAmount: String,
    val productName: String,
    val skuName: String,
    val imageUrl: String,
    val createdAt: String,
    val updatedAt: String,
    val appealStatus: Int,
)

@Serializable
data class AfterSaleLogDto(
    val fromStatus: Int,
    val toStatus: Int,
    val action: String,
    val operatorType: Int,
    val operatorName: String,
    val remark: String,
    val createdAt: String,
)

@Serializable
data class AfterSaleOrderBriefDto(
    val orderNo: String,
    val orderStatus: Int,
    val payAmount: String,
)

@Serializable
data class AnnouncementDto(
    val id: Long,
    val title: String,
    val content: String,
    val isTop: Boolean,
    val startAt: String? = null,
    val endAt: String? = null,
    val status: Int,
    val createdAt: String,
)

@Serializable
data class AnswerCreateRequest(
    val content: String? = null,
)

@Serializable
data class AnswerDto(
    val id: Long,
    val userNickname: String,
    val content: String,
    val isMerchant: Boolean,
    val createdAt: String,
)

@Serializable
data class ApiError(
    val code: Int,
    val message: String,
    val traceId: String,
    val details: List<FieldError>? = null,
)

@Serializable
data class AppealAfterSaleRequest(
    val reason: String? = null,
)

@Serializable
data class ApplyAfterSaleRequest(
    val orderNo: String? = null,
    val orderItemId: Long? = null,
    val type: Int? = null,
    val reasonCode: String? = null,
    val reasonText: String? = null,
    val description: String? = null,
    val images: List<String>? = null,
    val quantity: Int? = null,
    val applyAmount: String? = null,
)

@Serializable
data class ArrivalSubscribeDto(
    val id: Long,
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val skuCode: String,
    val imageUrl: String,
    val status: Int,
    val statusText: String,
    val notifiedAt: String? = null,
    val createdAt: String,
)

@Serializable
data class ArrivalSubscribeRequest(
    val skuId: Long? = null,
)

@Serializable
data class ArrivalSubscribeResultDto(
    val subscribed: Boolean,
    val message: String,
)

@Serializable
data class ArticleCategoryDto(
    val id: Long,
    val name: String,
    val sort: Int,
    val status: Int,
    val articleCount: Int,
)

@Serializable
data class ArticleDetailDto(
    val id: Long,
    val categoryId: Long,
    val categoryName: String,
    val title: String,
    val content: String,
    val coverUrl: String,
    val viewCount: Int,
    val publishedAt: String? = null,
)

@Serializable
data class ArticleListDto(
    val id: Long,
    val categoryId: Long,
    val categoryName: String,
    val title: String,
    val summary: String,
    val coverUrl: String,
    val viewCount: Int,
    val publishedAt: String? = null,
)

@Serializable
data class AttributeValueDto(
    val id: Long,
    val value: String,
    val sort: Int,
)

@Serializable
data class BrandDto(
    val id: Long,
    val name: String,
    val logoUrl: String,
    val description: String,
    val sort: Int,
    val status: Int,
    val createdAt: String,
)

@Serializable
data class CallbackResponse(
    val received: Boolean,
)

@Serializable
data class CancelAfterSaleRequest(
    val reason: String? = null,
)

@Serializable
data class CancelOrderRequest(
    val reason: String? = null,
)

@Serializable
data class CartCountDto(
    val count: Int,
    val itemCount: Int,
)

@Serializable
data class CartItemDto(
    val id: Long,
    val skuId: Long,
    val productId: Long,
    val productName: String,
    val subtitle: String,
    val skuName: String,
    val specValues: Map<String, String>,
    val imageUrl: String,
    val price: String,
    val originalPrice: String,
    val marketPrice: String,
    val memberPrice: String,
    val activityPrice: String? = null,
    val effectivePrice: String,
    val quantity: Int,
    val selected: Boolean,
    val subtotal: String,
    val stockAvailable: Int,
    val maxQuantity: Int,
    val valid: Boolean,
    val invalidReason: String,
)

@Serializable
data class CartSummaryDto(
    val totalQuantity: Int,
    val selectedCount: Int,
    val selectedGoodsAmount: String,
    val freeShippingThreshold: String,
    val gapToFreeShipping: String,
    val allSelected: Boolean,
    val validCount: Int,
    val invalidCount: Int,
)

@Serializable
data class CartView(
    val items: List<CartItemDto>,
    val summary: CartSummaryDto,
)

@Serializable
data class CategoryAttributeDto(
    val id: Long,
    val categoryId: Long,
    val name: String,
    val inputType: Int,
    val isFilter: Boolean,
    val isParam: Boolean,
    val sort: Int,
    val status: Int,
    val values: List<AttributeValueDto>,
)

@Serializable
data class CategoryNodeDto(
    val id: Long,
    val name: String,
    val parentId: Long,
    val level: Int,
    val iconUrl: String,
    val children: List<CategoryNodeDto>,
)

@Serializable
data class ChangeMobileRequest(
    val oldCode: String? = null,
    val newMobile: String? = null,
    val newCode: String? = null,
)

@Serializable
data class ChangePasswordRequest(
    val oldPassword: String? = null,
    val newPassword: String? = null,
)

@Serializable
data class ClearCartRequest(
    val onlyInvalid: Boolean? = null,
)

@Serializable
data class CouponAvailableDto(
    val id: Long,
    val couponNo: String,
    val name: String,
    val type: Int,
    val amount: String,
    val discountRate: String,
    val maxDiscountAmount: String,
    val minAmount: String,
    val scopeType: Int,
    val scopeText: String,
    val validType: Int,
    val startAt: String? = null,
    val endAt: String? = null,
    val validDays: Int,
    val receiveStartAt: String? = null,
    val receiveEndAt: String? = null,
    val totalCount: Int,
    val receivedCount: Int,
    val perUserLimit: Int,
    val description: String,
    val claimedCount: Int,
    val canClaim: Boolean,
)

@Serializable
data class CouponOption(
    val recordId: Long,
    val couponName: String,
    val couponType: Int,
    val scopeType: Int? = null,
    val amount: String,
    val discountRate: String,
    val minAmount: String,
    val validEndAt: String? = null,
    val discountAmount: String,
    val applicable: Boolean,
    val reason: String,
)

@Serializable
data class CouponRecordDto(
    val id: Long,
    val recordNo: String,
    val couponId: Long,
    val couponName: String,
    val couponType: Int,
    val amount: String,
    val discountRate: String,
    val maxDiscountAmount: String,
    val minAmount: String,
    val scopeType: Int,
    val scopeIds: List<Long>,
    val scopeText: String,
    val status: Int,
    val validStartAt: String,
    val validEndAt: String,
    val usedAt: String? = null,
    val orderNo: String,
    val createdAt: String,
)

@Serializable
data class CreateOrderRequest(
    val addressId: Long? = null,
    val cartItemIds: List<Long>? = null,
    val items: List<OrderItemInput>? = null,
    val couponRecordId: Long? = null,
    val usePoints: Boolean? = null,
    val pointsToUse: Int? = null,
    val remark: String? = null,
    val invoice: InvoiceInput? = null,
    val source: Int? = null,
)

@Serializable
data class CreateOrderResponse(
    val orderNo: String,
    val payAmount: String,
    val payDeadline: String? = null,
    val createdAt: String,
    val idempotent: Boolean,
)

@Serializable
data class CreatePaymentRequest(
    val orderNo: String? = null,
    val channel: Int? = null,
    val tradeType: Int? = null,
)

@Serializable
data class CreateReviewRequest(
    val orderItemId: Long? = null,
    val rating: Int? = null,
    val content: String? = null,
    val images: List<String>? = null,
    val isAnonymous: Boolean? = null,
)

@Serializable
data class CreateReviewResponse(
    val id: Long,
    val message: String,
)

@Serializable
data class CscConfigDto(
    val onlineServiceUrl: String,
    val serviceHours: String,
    val servicePhone: String,
)

@Serializable
data class DeliveryDto(
    val id: Long,
    val companyCode: String,
    val companyName: String,
    val trackingNo: String,
    val deliveredAt: String? = null,
    val remark: String,
    val modifyReason: String,
    val modifiedAt: String? = null,
)

@Serializable
data class DictItemPublicDto(
    val label: String,
    val value: String,
)

@Serializable
data class FavoriteDto(
    val id: Long,
    val productId: Long,
    val createdAt: String,
)

@Serializable
data class FavoriteResult(
    val favorited: Boolean,
)

@Serializable
data class FieldError(
    val `field`: String,
    val message: String,
)

@Serializable
data class FloorRenderDto(
    val id: Long,
    val name: String,
    val type: Int,
    val sort: Int,
    val title: String,
    val subtitle: String,
    val banners: List<HomeBannerDto>,
    val navItems: List<NavItemDto>,
    val products: List<ProductCardDto>,
    val topic: TopicRefDto? = null,
    val announcements: List<HomeAnnouncementDto>,
)

@Serializable
data class FootprintDto(
    val productId: Long,
    val viewedAt: String,
)

@Serializable
data class FootprintRequest(
    val productId: Long? = null,
)

@Serializable
data class HomeAnnouncementDto(
    val id: Long,
    val title: String,
    val content: String,
    val isTop: Boolean,
    val startAt: String? = null,
    val endAt: String? = null,
)

@Serializable
data class HomeBannerDto(
    val id: Long,
    val title: String,
    val imageUrl: String,
    val linkType: Int,
    val linkValue: String,
    val position: Int,
    val sort: Int,
)

@Serializable
data class HomeFloorsResponse(
    val floors: List<FloorRenderDto>,
    val announcements: List<HomeAnnouncementDto>,
)

@Serializable
data class IdResponseDto(
    val id: Long,
)

@Serializable
data class InvoiceApplyRequest(
    val type: Int? = null,
    val title: String? = null,
    val taxNo: String? = null,
    val email: String? = null,
)

@Serializable
data class InvoiceDto(
    val id: Long,
    val invoiceNo: String,
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val type: Int,
    val title: String,
    val taxNo: String,
    val email: String,
    val amount: String,
    val content: String,
    val status: Int,
    val invoicedAt: String? = null,
    val redFlushedAt: String? = null,
    val remark: String,
    val createdAt: String,
)

@Serializable
data class InvoiceInput(
    val type: Int? = null,
    val title: String? = null,
    val taxNo: String? = null,
    val email: String? = null,
)

@Serializable
data class LikeResponseDto(
    val liked: Boolean,
    val likeCount: Int,
)

@Serializable
data class LoginResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: String,
    val member: MemberProfileDto,
)

@Serializable
data class LogisticsResponse(
    val delivered: Boolean,
    val companyCode: String,
    val companyName: String,
    val trackingNo: String,
    val deliveredAt: String? = null,
    val state: String,
    val traces: List<LogisticsTraceDto>,
)

@Serializable
data class LogisticsTraceDto(
    val time: String,
    val description: String,
    val location: String,
)

@Serializable
data class LogoutRequest(
    val refreshToken: String? = null,
)

@Serializable
data class MemberLoginRequest(
    val mobile: String? = null,
    val code: String? = null,
    val password: String? = null,
    val scene: String? = null,
)

@Serializable
data class MemberProfileDto(
    val id: Long,
    val mobile: String,
    val maskedMobile: String,
    val nickname: String,
    val avatarUrl: String,
    val gender: Int,
    val status: Int,
    val level: Int,
    val pointsBalance: Int,
    val registerSource: Int,
    val createdAt: String,
)

@Serializable
data class MemberRegisterRequest(
    val mobile: String? = null,
    val code: String? = null,
    val password: String? = null,
    val nickname: String? = null,
)

@Serializable
data class MergeCartItem(
    val skuId: Long? = null,
    val quantity: Int? = null,
)

@Serializable
data class MergeCartRequest(
    val items: List<MergeCartItem>? = null,
)

@Serializable
data class MergeCartResult(
    val mergedCount: Int,
    val skipped: List<MergeSkippedDto>,
    val cart: CartView,
)

@Serializable
data class MergeSkippedDto(
    val skuId: Long,
    val reason: String,
)

@Serializable
data class NavItemDto(
    val title: String,
    val icon: String,
    val linkType: Int,
    val linkValue: String,
)

@Serializable
data class NotificationDto(
    val id: Long,
    val type: Int,
    val title: String,
    val content: String,
    val bizType: String,
    val bizNo: String,
    val isRead: Boolean,
    val readAt: String? = null,
    val createdAt: String,
)

@Serializable
data class OrderActionDto(
    val canCancel: Boolean,
    val canConfirm: Boolean,
    val canExtend: Boolean,
    val canAfterSale: Boolean,
    val canRebuy: Boolean,
)

@Serializable
data class OrderCountsResponse(
    val status: Map<String, Long>,
    val afterSale: Long,
)

@Serializable
data class OrderDetailDto(
    val orderNo: String,
    val orderStatus: Int,
    val payStatus: Int,
    val deliveryStatus: Int,
    val goodsAmount: String,
    val freightAmount: String,
    val couponAmount: String,
    val pointAmount: String,
    val discountAmount: String,
    val payAmount: String,
    val refundedAmount: String,
    val pointsUsed: Int,
    val payMethod: Int,
    val source: Int,
    val payDeadline: String? = null,
    val createdAt: String,
    val paidAt: String? = null,
    val deliveredAt: String? = null,
    val receivedAt: String? = null,
    val finishedAt: String? = null,
    val cancelledAt: String? = null,
    val cancelReason: String,
    val autoConfirmAt: String? = null,
    val extendCount: Int,
    val `receiver`: ReceiverDto,
    val buyerRemark: String,
    val invoiceType: Int,
    val items: List<OrderItemDetailDto>,
    val statusLogs: List<OrderStatusLogDto>,
    val deliveries: List<DeliveryDto>,
    val payment: PaymentSnapshotDto? = null,
    val invoice: InvoiceDto? = null,
)

@Serializable
data class OrderItemDetailDto(
    val id: Long,
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val specValues: Map<String, String>,
    val imageUrl: String,
    val price: String,
    val originalPrice: String,
    val quantity: Int,
    val goodsAmount: String,
    val couponAmount: String,
    val pointAmount: String,
    val payAmount: String,
    val refundedQty: Int,
    val refundedAmount: String,
    val reviewed: Boolean,
    val activityId: Long? = null,
)

@Serializable
data class OrderItemInput(
    val skuId: Long? = null,
    val quantity: Int? = null,
)

@Serializable
data class OrderListGoodsDto(
    val productId: Long,
    val skuId: Long,
    val productName: String,
    val skuName: String,
    val imageUrl: String,
    val price: String,
    val quantity: Int,
)

@Serializable
data class OrderListItemDto(
    val orderNo: String,
    val orderStatus: Int,
    val payStatus: Int,
    val deliveryStatus: Int,
    val payAmount: String,
    val goodsAmount: String,
    val freightAmount: String,
    val createdAt: String,
    val payDeadline: String? = null,
    val paidAt: String? = null,
    val cancelReason: String,
    val items: List<OrderListGoodsDto>,
    val totalQuantity: Int,
    val actions: OrderActionDto,
)

@Serializable
data class OrderStatusLogDto(
    val fromStatus: Int,
    val toStatus: Int,
    val action: String,
    val operatorType: Int,
    val operatorName: String,
    val reason: String,
    val createdAt: String,
)

@Serializable
data class OrderStatusResponse(
    val orderNo: String,
    val orderStatus: Int,
)

@Serializable
data class PageAfterSaleListItemDto(
    val list: List<AfterSaleListItemDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageArticleListDto(
    val list: List<ArticleListDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageFavoriteDto(
    val list: List<FavoriteDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageFootprintDto(
    val list: List<FootprintDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageNotificationDto(
    val list: List<NotificationDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageOrderListItemDto(
    val list: List<OrderListItemDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PagePointLogDto(
    val list: List<PointLogDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PagePortalTicketDto(
    val list: List<PortalTicketDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageProductCardDto(
    val list: List<ProductCardDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageQuestionDto(
    val list: List<QuestionDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PageReviewDto(
    val list: List<ReviewDto>,
    val total: Long,
    val page: Int,
    val size: Int,
)

@Serializable
data class PaymentCallbackBody(
    val paymentNo: String,
    val transactionNo: String? = null,
    val amount: String,
    val success: Boolean? = null,
    val sign: String? = null,
)

@Serializable
data class PaymentDto(
    val paymentNo: String,
    val orderNo: String,
    val amount: String,
    val channel: Int,
    val tradeType: Int,
    val status: Int,
    val statusText: String,
    val payUrl: String,
    val provider: String,
    val mock: Boolean,
    val paidAt: String? = null,
    val expireAt: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class PaymentSnapshotDto(
    val id: Long,
    val paymentNo: String,
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val channel: Int,
    val tradeType: Int,
    val amount: String,
    val status: Int,
    val refundedAmount: String,
    val transactionNo: String,
    val payUrl: String,
    val provider: String,
    val paidAt: String? = null,
    val expireAt: String? = null,
    val createdAt: String,
)

@Serializable
data class PointLogDto(
    val id: Long,
    val changeQty: Int,
    val balanceAfter: Int,
    val type: Int,
    val typeText: String,
    val bizNo: String,
    val remark: String,
    val createdAt: String,
)

@Serializable
data class PointsInfo(
    val balance: Int,
    val maxDeductPoints: Int,
    val maxDeductAmount: String,
    val pointsPerYuanDeduct: Int,
    val deductRate: String,
)

@Serializable
data class PointsPageDto(
    val balance: Int,
    val page: PagePointLogDto,
)

@Serializable
data class PortalTicketDetailDto(
    val ticket: PortalTicketDto,
    val logs: List<TicketLogDto>,
)

@Serializable
data class PortalTicketDto(
    val ticketNo: String,
    val type: Int,
    val typeText: String,
    val orderNo: String,
    val description: String,
    val contact: String,
    val images: List<String>,
    val status: Int,
    val statusText: String,
    val createdAt: String,
    val lastReplyAt: String? = null,
    val closedAt: String? = null,
)

@Serializable
data class PresignRequest(
    val fileName: String? = null,
    val contentType: String? = null,
    val bizType: String? = null,
)

@Serializable
data class PresignResponse(
    val uploadUrl: String,
    val fileKey: String,
    val publicUrl: String,
    val expiresInSeconds: Long,
)

@Serializable
data class PreviewItem(
    val lineKey: String,
    val skuId: Long,
    val productId: Long,
    val productName: String,
    val skuName: String,
    val specValues: Map<String, String>,
    val imageUrl: String,
    val unitPrice: String,
    val originalPrice: String,
    val quantity: Int,
    val lineAmount: String,
    val activityId: Long? = null,
    val activityName: String,
    val activityType: Int? = null,
    val stockAvailable: Int,
    val valid: Boolean,
    val invalidReason: String,
)

@Serializable
data class PreviewRequest(
    val cartItemIds: List<Long>? = null,
    val items: List<OrderItemInput>? = null,
    val addressId: Long? = null,
    val couponRecordId: Long? = null,
    val usePoints: Boolean? = null,
    val pointsToUse: Int? = null,
)

@Serializable
data class PreviewResponse(
    val items: List<PreviewItem>,
    val addressId: Long? = null,
    val addresses: List<AddressDto>,
    val needAddress: Boolean,
    val goodsAmount: String,
    val freightAmount: String,
    val couponAmount: String,
    val pointAmount: String,
    val pointsUsed: Int,
    val discountAmount: String,
    val payAmount: String,
    val freeShippingThreshold: String,
    val gapToFreeShipping: String,
    val coupons: List<CouponOption>,
    val selectedCouponRecordId: Long? = null,
    val points: PointsInfo,
    val priceChanged: Boolean,
)

@Serializable
data class ProductAttrItemDto(
    val id: Long,
    val name: String,
    val value: String,
)

@Serializable
data class ProductCardDto(
    val id: Long,
    val name: String,
    val subtitle: String,
    val mainImage: String,
    val priceMin: String,
    val priceMax: String,
    val marketPrice: String,
    val salesCount: Int,
    val stockTotal: Int,
    val tags: List<String>,
    val soldOut: Boolean,
    val isNew: Boolean,
    val isHot: Boolean,
)

@Serializable
data class ProductDetailDto(
    val id: Long,
    val name: String,
    val subtitle: String,
    val productNo: String,
    val categoryId: Long,
    val categoryName: String,
    val brandId: Long,
    val brandName: String,
    val mainImage: String,
    val images: List<String>,
    val videoUrl: String,
    val priceMin: String,
    val priceMax: String,
    val marketPrice: String,
    val memberPriceMin: String,
    val serviceTags: List<String>,
    val specs: List<SpecDimensionDto>,
    val skus: List<SkuDto>,
    val attributes: List<ProductAttrItemDto>,
    val detailHtml: String,
    val detailImages: List<String>,
    val tags: List<String>,
    val isNew: Boolean,
    val isHot: Boolean,
    val soldOut: Boolean,
    val reviewSummary: ReviewSummaryDto,
    val status: Int,
)

@Serializable
data class QuestionCreateRequest(
    val productId: Long? = null,
    val content: String? = null,
    val isAnonymous: Boolean? = null,
)

@Serializable
data class QuestionDto(
    val id: Long,
    val productId: Long,
    val userNickname: String,
    val content: String,
    val isAnonymous: Boolean,
    val answerCount: Int,
    val createdAt: String,
    val answers: List<AnswerDto>,
)

@Serializable
data class RebuyResponse(
    val addedCount: Int,
    val skipped: List<RebuySkipped>,
)

@Serializable
data class RebuySkipped(
    val productName: String,
    val reason: String,
)

@Serializable
data class ReceiverDto(
    val name: String,
    val phone: String,
    val province: String,
    val city: String,
    val district: String,
    val address: String,
    val postalCode: String,
)

@Serializable
data class RefreshTokenRequest(
    val refreshToken: String? = null,
)

@Serializable
data class RemoveCartItemsRequest(
    val ids: List<Long>? = null,
)

@Serializable
data class ReviewAppendRequest(
    val content: String? = null,
    val images: List<String>? = null,
)

@Serializable
data class ReviewDto(
    val id: Long,
    val productId: Long,
    val skuId: Long,
    val skuName: String,
    val userNickname: String,
    val userAvatar: String,
    val rating: Int,
    val content: String,
    val images: List<String>,
    val isAnonymous: Boolean,
    val appendContent: String,
    val appendImages: List<String>,
    val appendAt: String? = null,
    val merchantReply: String,
    val repliedAt: String? = null,
    val likeCount: Int,
    val liked: Boolean,
    val mine: Boolean? = null,
    val createdAt: String,
)

@Serializable
data class ReviewListResponseDto(
    val summary: ReviewSummaryDto,
    val page: PageReviewDto,
)

@Serializable
data class ReviewSummaryDto(
    val reviewCount: Int,
    val goodRate: String,
    val ratingCounts: Map<String, Int>,
    val withImageCount: Int,
)

@Serializable
data class SelectAllRequest(
    val selected: Boolean? = null,
)

@Serializable
data class ShipBackAfterSaleRequest(
    val companyName: String? = null,
    val trackingNo: String? = null,
)

@Serializable
data class SkuDto(
    val id: Long,
    val skuCode: String,
    val name: String,
    val specValues: Map<String, String>,
    val price: String,
    val marketPrice: String,
    val memberPrice: String,
    val activityPrice: String? = null,
    val activityId: Long? = null,
    val activityName: String? = null,
    val activityType: Int? = null,
    val activityEndAt: String? = null,
    val effectivePrice: String,
    val stockAvailable: Int,
    val stockStatus: Int,
    val imageUrl: String,
    val perUserLimit: Int,
    val activityLimitPerUser: Int,
    val status: Int,
)

@Serializable
data class SmsCodeRequest(
    val mobile: String? = null,
    val scene: String? = null,
)

@Serializable
data class SmsCodeResponse(
    val expiresInSeconds: Long,
    val devCode: String? = null,
)

@Serializable
data class SpecDimensionDto(
    val name: String,
    val values: List<String>,
)

@Serializable
data class TicketCreateRequest(
    val type: Int? = null,
    val orderNo: String? = null,
    val description: String? = null,
    val contact: String? = null,
    val images: List<String>? = null,
)

@Serializable
data class TicketLogDto(
    val id: Long,
    val operatorType: Int,
    val operatorName: String,
    val action: Int,
    val actionText: String,
    val content: String,
    val isInternal: Boolean,
    val createdAt: String,
)

@Serializable
data class TicketReplyRequest(
    val content: String? = null,
    val `internal`: Boolean? = null,
    val closeAfter: Boolean? = null,
)

@Serializable
data class TokenRefreshResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: String,
)

@Serializable
data class TopicRefDto(
    val code: String,
    val title: String,
    val subtitle: String,
    val image: String,
)

@Serializable
data class TopicResponse(
    val id: Long,
    val code: String,
    val title: String,
    val coverUrl: String,
    val shareTitle: String,
    val shareDesc: String,
    val floors: List<FloorRenderDto>,
)

@Serializable
data class TrackEventDto(
    val source: Int? = null,
    val path: String? = null,
    val productId: Long? = null,
    val eventType: Int? = null,
    val orderNo: String? = null,
)

@Serializable
data class TrackEventsRequest(
    val visitorId: String? = null,
    val events: List<TrackEventDto>? = null,
)

@Serializable
data class TrackEventsResultDto(
    val accepted: Int,
)

@Serializable
data class TrackResultDto(
    val tracked: Boolean,
)

@Serializable
data class UnreadCountDto(
    val count: Long,
)

@Serializable
data class UpdateCartItemRequest(
    val quantity: Int? = null,
    val selected: Boolean? = null,
)

@Serializable
data class UpdateProfileRequest(
    val nickname: String? = null,
    val avatarUrl: String? = null,
    val gender: Int? = null,
)
