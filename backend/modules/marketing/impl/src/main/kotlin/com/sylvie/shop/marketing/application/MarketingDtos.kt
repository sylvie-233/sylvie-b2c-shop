package com.sylvie.shop.marketing.application

import kotlinx.serialization.Serializable

// ==================== 前台优惠券 ====================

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
    val scopeText: String = "",
    val validType: Int = 0,
    val startAt: String? = null,
    val endAt: String? = null,
    val validDays: Int = 0,
    val receiveStartAt: String? = null,
    val receiveEndAt: String? = null,
    val totalCount: Int = 0,
    val receivedCount: Int = 0,
    val perUserLimit: Int = 1,
    val description: String = "",
    val claimedCount: Int = 0,
    val canClaim: Boolean = false,
)

@Serializable
data class CouponRecordDto(
    val id: Long,
    val recordNo: String,
    val couponId: Long,
    val couponName: String = "",
    val couponType: Int = 0,
    val amount: String = "0.00",
    val discountRate: String = "1.000000",
    val maxDiscountAmount: String = "0.00",
    val minAmount: String = "0.00",
    val scopeType: Int = 0,
    val scopeIds: List<Long> = emptyList(),
    val scopeText: String = "",
    val status: Int = 0,
    val validStartAt: String = "",
    val validEndAt: String = "",
    val usedAt: String? = null,
    val orderNo: String = "",
    val createdAt: String = "",
)

// ==================== 前台活动 ====================

@Serializable
data class ActivityItemDto(
    val id: Long,
    val activityId: Long,
    val productId: Long,
    val skuId: Long,
    val productName: String = "",
    val skuName: String = "",
    val imageUrl: String = "",
    val originalPrice: String = "0.00",
    val activityPrice: String = "0.00",
    val activityStock: Int = 0,
    val soldCount: Int = 0,
    val stockAvailable: Int = 0,
    val limitPerUser: Int = 0,
    val skuStatus: Int = 0,
)

@Serializable
data class ActivityDto(
    val id: Long,
    val activityNo: String,
    val name: String,
    val type: Int,
    val startAt: String,
    val endAt: String,
    val description: String = "",
    val coverUrl: String = "",
    val ruleJson: String = "",
    val limitPerUser: Int = 0,
    val scopeType: Int = 0,
    val items: List<ActivityItemDto> = emptyList(),
)

@Serializable
data class ActivityTrackRequest(
    val action: String = "",
)

@Serializable
data class TrackResultDto(
    val tracked: Boolean = true,
)

// ==================== 后台优惠券 ====================

@Serializable
data class CouponAdminDto(
    val id: Long,
    val couponNo: String,
    val name: String,
    val type: Int,
    val amount: String,
    val discountRate: String,
    val maxDiscountAmount: String,
    val minAmount: String,
    val scopeType: Int,
    val scopeIds: List<Long> = emptyList(),
    val scopeText: String = "",
    val validType: Int = 0,
    val startAt: String? = null,
    val endAt: String? = null,
    val validDays: Int = 0,
    val receiveStartAt: String? = null,
    val receiveEndAt: String? = null,
    val totalCount: Int = 0,
    val receivedCount: Int = 0,
    val usedCount: Int = 0,
    val perUserLimit: Int = 1,
    val isPublic: Boolean = true,
    val status: Int = 0,
    val description: String = "",
    val createdAt: String = "",
)

@Serializable
data class CouponSaveRequest(
    val name: String = "",
    val type: Int = 0,
    @Serializable(with = FlexibleStringSerializer::class)
    val amount: String = "0.00",
    @Serializable(with = FlexibleStringSerializer::class)
    val discountRate: String = "1.000000",
    @Serializable(with = FlexibleStringSerializer::class)
    val maxDiscountAmount: String = "0.00",
    @Serializable(with = FlexibleStringSerializer::class)
    val minAmount: String = "0.00",
    val scopeType: Int = 0,
    val scopeIds: List<Long> = emptyList(),
    val validType: Int = 0,
    val startAt: String? = null,
    val endAt: String? = null,
    val validDays: Int = 0,
    val receiveStartAt: String? = null,
    val receiveEndAt: String? = null,
    val totalCount: Int = 0,
    val perUserLimit: Int = 1,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val isPublic: Boolean = true,
    val status: Int = 0,
    val description: String = "",
)

@Serializable
data class CouponInvalidateRequest(
    val reason: String = "",
)

@Serializable
data class CouponRecordAdminDto(
    val id: Long,
    val recordNo: String,
    val couponId: Long,
    val userId: Long,
    val userMobile: String = "",
    val userNickname: String = "",
    val status: Int = 0,
    val receiveSource: Int = 0,
    val validStartAt: String = "",
    val validEndAt: String = "",
    val usedAt: String? = null,
    val orderNo: String = "",
    val issuedBy: Long = 0,
    val createdAt: String = "",
)

@Serializable
data class CouponGrantRequest(
    val userIds: List<Long>? = null,
    val mobiles: List<String>? = null,
    val tagIds: List<Long>? = null,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val allUsers: Boolean = false,
)

@Serializable
data class CouponGrantSkippedDto(
    val target: String = "",
    val reason: String = "",
)

@Serializable
data class CouponGrantResultDto(
    val grantedCount: Int = 0,
    val skippedCount: Int = 0,
    val skipped: List<CouponGrantSkippedDto> = emptyList(),
)

// ==================== 后台活动 ====================

@Serializable
data class ActivityAdminDto(
    val id: Long,
    val activityNo: String,
    val name: String,
    val type: Int,
    val status: Int,
    val startAt: String,
    val endAt: String,
    val description: String = "",
    val ruleJson: String = "",
    val limitPerUser: Int = 0,
    val scopeType: Int = 0,
    val coverUrl: String = "",
    val sort: Int = 0,
    val itemCount: Int = 0,
    val totalStock: Int = 0,
    val soldCount: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class ActivityItemAdminDto(
    val id: Long,
    val productId: Long,
    val productName: String = "",
    val skuId: Long,
    val skuName: String = "",
    val skuCode: String = "",
    val originalPrice: String = "0.00",
    val activityPrice: String = "0.00",
    val activityStock: Int = 0,
    val lockedCount: Int = 0,
    val soldCount: Int = 0,
    val limitPerUser: Int = 0,
    val sort: Int = 0,
)

@Serializable
data class ActivityAdminDetailDto(
    val id: Long,
    val activityNo: String,
    val name: String,
    val type: Int,
    val status: Int,
    val startAt: String,
    val endAt: String,
    val description: String = "",
    val ruleJson: String = "",
    val limitPerUser: Int = 0,
    val scopeType: Int = 0,
    val coverUrl: String = "",
    val sort: Int = 0,
    val itemCount: Int = 0,
    val totalStock: Int = 0,
    val soldCount: Int = 0,
    val createdAt: String = "",
    val items: List<ActivityItemAdminDto> = emptyList(),
)

@Serializable
data class ActivityItemSaveInput(
    val productId: Long = 0,
    val skuId: Long = 0,
    @Serializable(with = FlexibleStringSerializer::class)
    val activityPrice: String = "0.00",
    val activityStock: Int = 0,
    val limitPerUser: Int = 0,
    val sort: Int = 0,
)

@Serializable
data class ActivitySaveRequest(
    val name: String = "",
    val type: Int = 0,
    val startAt: String = "",
    val endAt: String = "",
    val description: String = "",
    @Serializable(with = FlexibleJsonStringSerializer::class)
    val ruleJson: String = "",
    val limitPerUser: Int = 0,
    val scopeType: Int = 0,
    val coverUrl: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val items: List<ActivityItemSaveInput> = emptyList(),
)

@Serializable
data class ActivityStatusRequest(
    val status: Int = 0,
)

@Serializable
data class MemberCouponItemDto(
    val id: Long = 0,
    val recordNo: String = "",
    val couponId: Long = 0,
    val couponName: String = "",
    val couponType: Int = 0,
    val amount: String = "0.00",
    val minAmount: String = "0.00",
    val status: Int = 0,
    val validStartAt: String = "",
    val validEndAt: String = "",
    val usedAt: String? = null,
    val orderNo: String = "",
    val createdAt: String = "",
)
