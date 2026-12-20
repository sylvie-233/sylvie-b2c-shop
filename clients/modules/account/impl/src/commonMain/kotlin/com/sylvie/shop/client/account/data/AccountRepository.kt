package com.sylvie.shop.client.account.data

import com.sylvie.shop.client.account.domain.CouponCardUi
import com.sylvie.shop.client.account.domain.CouponUiMapper
import com.sylvie.shop.client.account.domain.MineSummary
import com.sylvie.shop.client.contract.model.AddressDto
import com.sylvie.shop.client.contract.model.AddressSaveRequest
import com.sylvie.shop.client.contract.model.ChangeMobileRequest
import com.sylvie.shop.client.contract.model.ChangePasswordRequest
import com.sylvie.shop.client.contract.model.CouponRecordDto
import com.sylvie.shop.client.contract.model.FootprintDto
import com.sylvie.shop.client.contract.model.FootprintRequest
import com.sylvie.shop.client.contract.model.LoginResponse
import com.sylvie.shop.client.contract.model.LogoutRequest
import com.sylvie.shop.client.contract.model.MemberLoginRequest
import com.sylvie.shop.client.contract.model.MemberProfileDto
import com.sylvie.shop.client.contract.model.MemberRegisterRequest
import com.sylvie.shop.client.contract.model.NotificationDto
import com.sylvie.shop.client.contract.model.PageFavoriteDto
import com.sylvie.shop.client.contract.model.PageFootprintDto
import com.sylvie.shop.client.contract.model.PageNotificationDto
import com.sylvie.shop.client.contract.model.PagePointLogDto
import com.sylvie.shop.client.contract.model.PointLogDto
import com.sylvie.shop.client.contract.model.PointsPageDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.contract.model.SmsCodeRequest
import com.sylvie.shop.client.contract.model.SmsCodeResponse
import com.sylvie.shop.client.contract.model.UnreadCountDto
import com.sylvie.shop.client.contract.model.UpdateProfileRequest
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.network.ApiAuthMode
import com.sylvie.shop.client.network.ApiClient
import com.sylvie.shop.client.order.api.OrderCountsProvider
import com.sylvie.shop.client.session.SessionManager

/**
 * 账号域仓库：认证、会员资料、地址、积分、收藏/足迹、站内信、券包与账户安全。
 * 登录态由 [SessionManager] 统一维护，资料变更会同步回会话。
 */
class AccountRepository(
    private val apiClient: ApiClient,
    private val sessionManager: SessionManager,
    private val orderCountsProvider: OrderCountsProvider,
) {
    // ---------- 认证 ----------

    suspend fun sendSmsCode(mobile: String, scene: String): AppResult<SmsCodeResponse> = appCatching {
        apiClient.post(
            path = "/api/portal/auth/sms-code",
            body = SmsCodeRequest(mobile = mobile, scene = scene),
            auth = ApiAuthMode.NONE,
        )
    }

    suspend fun login(mobile: String, password: String?, code: String?): AppResult<LoginResponse> = appCatching {
        val response: LoginResponse = apiClient.post(
            path = "/api/portal/auth/login",
            body = MemberLoginRequest(
                mobile = mobile,
                password = password?.takeIf { it.isNotBlank() },
                code = if (password.isNullOrBlank()) code else null,
                scene = "login",
            ),
            auth = ApiAuthMode.NONE,
        )
        sessionManager.saveLogin(response)
        response
    }

    suspend fun register(mobile: String, code: String, password: String?, nickname: String?): AppResult<LoginResponse> = appCatching {
        val response: LoginResponse = apiClient.post(
            path = "/api/portal/auth/register",
            body = MemberRegisterRequest(
                mobile = mobile,
                code = code,
                password = password?.takeIf { it.isNotBlank() },
                nickname = nickname?.trim()?.takeIf { it.isNotBlank() },
            ),
            auth = ApiAuthMode.NONE,
        )
        sessionManager.saveLogin(response)
        response
    }

    /**
     * 退出登录：尽力通知服务端吊销 refreshToken，无论成功失败都清理本地会话。
     * 若 accessToken 已过期，ApiClient 会在 401 时自动刷新并轮换 refreshToken，
     * 此时最初取到的旧 refreshToken 已失效，需要再用轮换后的新 token 补发一次吊销。
     */
    suspend fun logout() {
        var refreshToken = sessionManager.currentRefreshToken()
        var attempts = 0
        while (refreshToken != null && attempts < 2) {
            attempts++
            try {
                apiClient.postUnit(
                    path = "/api/portal/auth/logout",
                    body = LogoutRequest(refreshToken = refreshToken),
                )
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Throwable) {
                // 服务端吊销失败不影响本地退出
            }
            val latest = sessionManager.currentRefreshToken()
            if (latest == null || latest == refreshToken) break
            refreshToken = latest
        }
        sessionManager.clear()
    }

    suspend fun refreshMember(): AppResult<MemberProfileDto> = appCatching {
        val profile: MemberProfileDto = apiClient.get("/api/portal/member/profile")
        sessionManager.updateMember(profile)
        profile
    }

    // ---------- 资料 / 安全 ----------

    suspend fun updateProfile(nickname: String?, gender: Int?, avatarUrl: String?): AppResult<MemberProfileDto> = appCatching {
        val profile: MemberProfileDto = apiClient.put(
            path = "/api/portal/member/profile",
            body = UpdateProfileRequest(nickname = nickname, gender = gender, avatarUrl = avatarUrl),
        )
        sessionManager.updateMember(profile)
        profile
    }

    suspend fun changePassword(oldPassword: String?, newPassword: String): AppResult<Unit> = appCatching {
        apiClient.putUnit(
            path = "/api/portal/member/password",
            body = ChangePasswordRequest(oldPassword = oldPassword?.takeIf { it.isNotBlank() }, newPassword = newPassword),
        )
    }

    suspend fun changeMobile(oldCode: String, newMobile: String, newCode: String): AppResult<MemberProfileDto> = appCatching {
        val profile: MemberProfileDto = apiClient.post(
            path = "/api/portal/member/mobile/change",
            body = ChangeMobileRequest(oldCode = oldCode, newMobile = newMobile, newCode = newCode),
        )
        sessionManager.updateMember(profile)
        profile
    }

    suspend fun cancelAccount(): AppResult<Unit> = appCatching {
        apiClient.postActionUnit("/api/portal/member/cancel")
    }

    // ---------- 收货地址 ----------

    suspend fun listAddresses(): AppResult<List<AddressDto>> = appCatching {
        apiClient.get("/api/portal/member/addresses")
    }

    suspend fun createAddress(request: AddressSaveRequest): AppResult<AddressDto> = appCatching {
        apiClient.post("/api/portal/member/addresses", request)
    }

    suspend fun updateAddress(id: Long, request: AddressSaveRequest): AppResult<AddressDto> = appCatching {
        apiClient.put("/api/portal/member/addresses/$id", request)
    }

    suspend fun deleteAddress(id: Long): AppResult<Unit> = appCatching {
        apiClient.deleteUnit("/api/portal/member/addresses/$id")
    }

    suspend fun setDefaultAddress(id: Long): AppResult<AddressDto> = appCatching {
        apiClient.putAction<AddressDto>("/api/portal/member/addresses/$id/default")
    }

    // ---------- 积分 ----------

    suspend fun loadPoints(type: Int?, page: Int, size: Int = 20): AppResult<PointsPageDto> = appCatching {
        apiClient.get(
            path = "/api/portal/member/points",
            query = mapOf("type" to type, "page" to page, "size" to size),
        )
    }

    // ---------- 收藏 / 足迹 ----------

    suspend fun pageFavorites(page: Int, size: Int = 20): AppResult<PageFavoriteDto> = appCatching {
        apiClient.get("/api/portal/member/favorites", query = mapOf("page" to page, "size" to size))
    }

    suspend fun removeFavorite(productId: Long): AppResult<Unit> = appCatching {
        apiClient.deleteUnit("/api/portal/member/favorites/$productId")
    }

    suspend fun pageFootprints(page: Int, size: Int = 20): AppResult<PageFootprintDto> = appCatching {
        apiClient.get("/api/portal/member/footprints", query = mapOf("page" to page, "size" to size))
    }

    suspend fun recordFootprint(productId: Long): AppResult<Unit> = appCatching {
        apiClient.postUnit("/api/portal/member/footprints", FootprintRequest(productId = productId))
    }

    suspend fun removeFootprint(productId: Long): AppResult<Unit> = appCatching {
        apiClient.deleteUnit("/api/portal/member/footprints/$productId")
    }

    suspend fun clearFootprints(): AppResult<Unit> = appCatching {
        apiClient.deleteUnit("/api/portal/member/footprints")
    }

    /** 批量补全商品卡片（收藏/足迹只保存 productId），缺失商品自动跳过。 */
    suspend fun loadProductCards(ids: List<Long>): AppResult<List<ProductCardDto>> = appCatching {
        if (ids.isEmpty()) return@appCatching emptyList()
        apiClient.get(
            path = "/api/portal/products/batch",
            query = mapOf("ids" to ids.joinToString(",")),
            auth = ApiAuthMode.NONE,
        )
    }

    // ---------- 消息 ----------

    suspend fun pageMessages(type: String?, page: Int, size: Int = 20): AppResult<PageNotificationDto> = appCatching {
        apiClient.get(
            path = "/api/portal/member/messages",
            query = mapOf("type" to type, "page" to page, "size" to size),
        )
    }

    suspend fun unreadCount(): AppResult<Int> = appCatching {
        val dto: UnreadCountDto = apiClient.get("/api/portal/member/messages/unread-count")
        dto.count.toInt()
    }

    suspend fun markMessageRead(id: Long): AppResult<Unit> = appCatching {
        apiClient.postActionUnit("/api/portal/member/messages/$id/read")
    }

    suspend fun markAllMessagesRead(type: String?): AppResult<Unit> = appCatching {
        apiClient.postActionUnit(
            path = "/api/portal/member/messages/read-all",
            query = mapOf("type" to type),
        )
    }

    // ---------- 券包 ----------

    suspend fun listMyCoupons(): AppResult<List<CouponRecordDto>> = appCatching {
        apiClient.get("/api/portal/coupons/my")
    }

    suspend fun listMyCouponsUi(): AppResult<List<CouponCardUi>> = when (val result = listMyCoupons()) {
        is AppResult.Success -> AppResult.Success(result.data.map(CouponUiMapper::fromRecord))
        is AppResult.Failure -> result
    }

    // ---------- 「我的」聚合 ----------

    suspend fun loadMineSummary(): AppResult<MineSummary> = appCatching {
        val orders = orderCountsProvider.loadCounts().getOrNull()
        val unread = unreadCount().getOrNull() ?: 0
        val coupons = listMyCoupons().getOrNull().orEmpty().count { it.status == 0 }
        val favorites = pageFavorites(page = 1, size = 1).getOrNull()?.total ?: 0L
        val footprints = pageFootprints(page = 1, size = 1).getOrNull()?.total ?: 0L
        MineSummary(
            orderCounts = orders,
            unreadMessages = unread,
            availableCoupons = coupons,
            favoritesCount = favorites,
            footprintsCount = footprints,
        )
    }
}
