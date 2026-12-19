import type { components } from './api-schema';

/**
 * 接口 DTO 类型全部来自 contracts/openapi.yaml 生成的 schema。
 * 此处只做语义化别名，禁止手写重复 DTO。
 */
export type Api = components['schemas'];

export type MemberProfileDto = Api['MemberProfileDto'];
export type LoginResponse = Api['LoginResponse'];
export type SmsCodeResponse = Api['SmsCodeResponse'];
export type TokenRefreshResponse = Api['TokenRefreshResponse'];

export type HomeFloorsResponse = Api['HomeFloorsResponse'];
export type FloorRenderDto = Api['FloorRenderDto'];
export type HomeBannerDto = Api['HomeBannerDto'];
export type NavItemDto = Api['NavItemDto'];
export type HomeAnnouncementDto = Api['HomeAnnouncementDto'];
export type TopicRefDto = Api['TopicRefDto'];
export type TopicResponse = Api['TopicResponse'];

export type CategoryNodeDto = Api['CategoryNodeDto'];
export type CategoryAttributeDto = Api['CategoryAttributeDto'];
export type AttributeValueDto = Api['AttributeValueDto'];
export type BrandDto = Api['BrandDto'];
export type ProductCardDto = Api['ProductCardDto'];
export type PageProductCardDto = Api['PageProductCardDto'];
export type ProductDetailDto = Api['ProductDetailDto'];
export type SkuDto = Api['SkuDto'];
export type SpecDimensionDto = Api['SpecDimensionDto'];

export type ReviewDto = Api['ReviewDto'];
export type ReviewSummaryDto = Api['ReviewSummaryDto'];
export type ReviewListResponseDto = Api['ReviewListResponseDto'];
export type CreateReviewRequest = Api['CreateReviewRequest'];
export type QuestionDto = Api['QuestionDto'];
export type PageQuestionDto = Api['PageQuestionDto'];

export type CartView = Api['CartView'];
export type CartItemDto = Api['CartItemDto'];
export type CartSummaryDto = Api['CartSummaryDto'];
export type CartCountDto = Api['CartCountDto'];
export type MergeCartResult = Api['MergeCartResult'];

export type PreviewRequest = Api['PreviewRequest'];
export type PreviewResponse = Api['PreviewResponse'];
export type PreviewItem = Api['PreviewItem'];
export type CouponOption = Api['CouponOption'];
export type CreateOrderRequest = Api['CreateOrderRequest'];
export type CreateOrderResponse = Api['CreateOrderResponse'];
export type InvoiceInput = Api['InvoiceInput'];
export type OrderListItemDto = Api['OrderListItemDto'];
export type PageOrderListItemDto = Api['PageOrderListItemDto'];
export type OrderListGoodsDto = Api['OrderListGoodsDto'];
export type OrderDetailDto = Api['OrderDetailDto'];
export type OrderItemDetailDto = Api['OrderItemDetailDto'];
export type OrderCountsResponse = Api['OrderCountsResponse'];
export type OrderActionDto = Api['OrderActionDto'];
export type LogisticsResponse = Api['LogisticsResponse'];
export type RebuyResponse = Api['RebuyResponse'];

export type PaymentDto = Api['PaymentDto'];
export type AfterSaleListItemDto = Api['AfterSaleListItemDto'];
export type AfterSaleDetailDto = Api['AfterSaleDetailDto'];
export type PageAfterSaleListItemDto = Api['PageAfterSaleListItemDto'];
export type AfterSaleLogDto = Api['AfterSaleLogDto'];
export type ApplyAfterSaleRequest = Api['ApplyAfterSaleRequest'];
export type InvoiceDto = Api['InvoiceDto'];

export type AddressDto = Api['AddressDto'];
export type AddressSaveRequest = Api['AddressSaveRequest'];
export type PointsPageDto = Api['PointsPageDto'];
export type PointLogDto = Api['PointLogDto'];
export type FavoriteDto = Api['FavoriteDto'];
export type PageFavoriteDto = Api['PageFavoriteDto'];
export type FootprintDto = Api['FootprintDto'];
export type PageFootprintDto = Api['PageFootprintDto'];
export type NotificationDto = Api['NotificationDto'];
export type PageNotificationDto = Api['PageNotificationDto'];
export type UnreadCountDto = Api['UnreadCountDto'];

export type CouponAvailableDto = Api['CouponAvailableDto'];
export type CouponRecordDto = Api['CouponRecordDto'];
export type ActivityDto = Api['ActivityDto'];
export type ActivityItemDto = Api['ActivityItemDto'];
export type ActivityTrackRequest = Api['ActivityTrackRequest'];

export type AnnouncementDto = Api['AnnouncementDto'];
export type ArticleCategoryDto = Api['ArticleCategoryDto'];
export type ArticleListDto = Api['ArticleListDto'];
export type PageArticleListDto = Api['PageArticleListDto'];
export type ArticleDetailDto = Api['ArticleDetailDto'];
export type CscConfigDto = Api['CscConfigDto'];
export type PortalTicketDto = Api['PortalTicketDto'];
export type PortalTicketDetailDto = Api['PortalTicketDetailDto'];
export type PagePortalTicketDto = Api['PagePortalTicketDto'];
export type TicketLogDto = Api['TicketLogDto'];
export type TicketCreateRequest = Api['TicketCreateRequest'];
export type PresignResponse = Api['PresignResponse'];

export type DictItemPublicDto = Api['DictItemPublicDto'];
export type ArrivalSubscribeResultDto = Api['ArrivalSubscribeResultDto'];
