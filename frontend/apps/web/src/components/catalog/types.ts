import type { ApiSchemas } from '@/lib/api-types';

/**
 * 商品浏览域 DTO 语义别名。
 * 唯一类型来源仍是 @sylvie/api-client 生成的 ApiSchemas，此处只做命名收敛。
 */
export type CategoryNode = ApiSchemas['CategoryNodeDto'];
export type Brand = ApiSchemas['BrandDto'];
export type CategoryAttribute = ApiSchemas['CategoryAttributeDto'];
export type AttributeValue = ApiSchemas['AttributeValueDto'];
export type PageProductCard = ApiSchemas['PageProductCardDto'];

export type ProductDetail = ApiSchemas['ProductDetailDto'];
export type ProductSku = ApiSchemas['SkuDto'];
export type SpecDimension = ApiSchemas['SpecDimensionDto'];

export type ReviewItem = ApiSchemas['ReviewDto'];
export type ReviewSummary = ApiSchemas['ReviewSummaryDto'];
export type ReviewListData = ApiSchemas['ReviewListResponseDto'];
export type LikeResult = ApiSchemas['LikeResponseDto'];

export type QuestionItem = ApiSchemas['QuestionDto'];
export type PageQuestions = ApiSchemas['PageQuestionDto'];

export type FavoriteItem = ApiSchemas['FavoriteDto'];
export type PageFavorites = ApiSchemas['PageFavoriteDto'];
