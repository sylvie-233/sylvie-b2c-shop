import type { components } from '@sylvie/api-client';

/**
 * 由 contracts/openapi.yaml 生成的 DTO 类型别名。
 * 唯一类型来源是 @sylvie/api-client，此处只做语义化命名，禁止手写重复 DTO。
 */
export type ApiSchemas = components['schemas'];

export type ProductCardDto = ApiSchemas['ProductCardDto'];
export type PageProductCardDto = ApiSchemas['PageProductCardDto'];

export type HomeBannerDto = ApiSchemas['HomeBannerDto'];
export type NavItemDto = ApiSchemas['NavItemDto'];
export type HomeAnnouncementDto = ApiSchemas['HomeAnnouncementDto'];
export type TopicRefDto = ApiSchemas['TopicRefDto'];
export type FloorRenderDto = ApiSchemas['FloorRenderDto'];
export type HomeFloorsResponse = ApiSchemas['HomeFloorsResponse'];
export type TopicResponse = ApiSchemas['TopicResponse'];
export type AnnouncementDto = ApiSchemas['AnnouncementDto'];

export type MemberProfileDto = ApiSchemas['MemberProfileDto'];
export type LoginResponse = ApiSchemas['LoginResponse'];
export type TokenRefreshResponse = ApiSchemas['TokenRefreshResponse'];

export type CartCountDto = ApiSchemas['CartCountDto'];
export type CartView = ApiSchemas['CartView'];
export type CartItemDto = ApiSchemas['CartItemDto'];
export type MergeCartRequest = ApiSchemas['MergeCartRequest'];
export type MergeCartResult = ApiSchemas['MergeCartResult'];
