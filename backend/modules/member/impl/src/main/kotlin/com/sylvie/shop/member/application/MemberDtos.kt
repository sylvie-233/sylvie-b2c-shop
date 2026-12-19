package com.sylvie.shop.member.application

import com.sylvie.shop.platform.common.PageResult
import kotlinx.serialization.Serializable

// ===================== 请求模型 =====================

@Serializable
data class SmsCodeRequest(
    val mobile: String = "",
    val scene: String = "login",
)

@Serializable
data class MemberLoginRequest(
    val mobile: String = "",
    val code: String? = null,
    val password: String? = null,
    val scene: String? = null,
)

@Serializable
data class MemberRegisterRequest(
    val mobile: String = "",
    val code: String = "",
    val password: String? = null,
    val nickname: String? = null,
)

@Serializable
data class RefreshTokenRequest(val refreshToken: String = "")

@Serializable
data class LogoutRequest(val refreshToken: String = "")

@Serializable
data class UpdateProfileRequest(
    val nickname: String? = null,
    val avatarUrl: String? = null,
    val gender: Int? = null,
)

@Serializable
data class ChangePasswordRequest(
    val oldPassword: String? = null,
    val newPassword: String = "",
)

@Serializable
data class ChangeMobileRequest(
    val oldCode: String = "",
    val newMobile: String = "",
    val newCode: String = "",
)

@Serializable
data class AddressSaveRequest(
    val receiverName: String = "",
    val receiverPhone: String = "",
    val province: String = "",
    val city: String = "",
    val district: String = "",
    val detailAddress: String = "",
    val postalCode: String = "",
    val tag: String = "",
    val isDefault: Boolean? = null,
)

@Serializable
data class FootprintRequest(val productId: Long = 0)

@Serializable
data class MemberStatusRequest(
    val status: Int = 0,
    val reason: String? = null,
)

@Serializable
data class MemberPointsRequest(
    val changeQty: Int = 0,
    val reason: String = "",
)

// ===================== 响应模型 =====================

@Serializable
data class SmsCodeResponse(
    val expiresInSeconds: Long = 300,
    val devCode: String? = null,
)

@Serializable
data class MemberProfileDto(
    val id: Long,
    val mobile: String,
    val maskedMobile: String = "",
    val nickname: String = "",
    val avatarUrl: String = "",
    val gender: Int = 0,
    val status: Int = 0,
    val level: Int = 1,
    val pointsBalance: Int = 0,
    val registerSource: Int = 0,
    val createdAt: String = "",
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
data class TokenRefreshResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: String,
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
    val postalCode: String = "",
    val tag: String = "",
    val isDefault: Boolean = false,
)

@Serializable
data class PointLogDto(
    val id: Long,
    val changeQty: Int,
    val balanceAfter: Int,
    val type: Int,
    val typeText: String = "",
    val bizNo: String = "",
    val remark: String = "",
    val createdAt: String = "",
)

@Serializable
data class PointsPageDto(
    val balance: Int = 0,
    val page: PageResult<PointLogDto> = PageResult(),
)

@Serializable
data class FavoriteDto(
    val id: Long,
    val productId: Long,
    val createdAt: String = "",
)

@Serializable
data class FavoriteResult(val favorited: Boolean = true)

@Serializable
data class FootprintDto(
    val productId: Long,
    val viewedAt: String = "",
)

@Serializable
data class MemberTagBriefDto(
    val id: Long = 0,
    val name: String = "",
    val color: String = "",
    val ruleType: Int = 0,
)

@Serializable
data class MemberTagDto(
    val id: Long = 0,
    val name: String = "",
    val color: String = "",
    val ruleType: Int = 0,
    val ruleTypeText: String = "",
    val ruleDays: Int = 0,
    val sort: Int = 0,
    val status: Int = 0,
    val remark: String = "",
    val memberCount: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class MemberTagSaveRequest(
    val name: String = "",
    val color: String = "",
    val ruleType: Int = 0,
    val ruleDays: Int = 0,
    val sort: Int = 0,
    val status: Int = 1,
    val remark: String = "",
)

@Serializable
data class MemberTagsAssignRequest(
    val tagIds: List<Long> = emptyList(),
)

@Serializable
data class MemberAdminDto(
    val id: Long,
    val mobile: String,
    val nickname: String = "",
    val avatarUrl: String = "",
    val gender: Int = 0,
    val status: Int = 0,
    val blacklistReason: String = "",
    val level: Int = 1,
    val pointsBalance: Int = 0,
    val registerSource: Int = 0,
    val lastLoginAt: String? = null,
    val createdAt: String = "",
    val tags: List<MemberTagBriefDto> = emptyList(),
)

@Serializable
data class LoginLogDto(
    val id: Long,
    val ip: String = "",
    val userAgent: String = "",
    val loginType: Int = 0,
    val success: Boolean = false,
    val createdAt: String = "",
)

@Serializable
data class MemberDetailDto(
    val profile: MemberAdminDto,
    val addresses: List<AddressDto> = emptyList(),
    val pointLogs: List<PointLogDto> = emptyList(),
    val loginLogs: List<LoginLogDto> = emptyList(),
)
