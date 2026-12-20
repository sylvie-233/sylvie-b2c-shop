package com.sylvie.shop.client.marketing.data

import com.sylvie.shop.client.contract.model.ActivityDto
import com.sylvie.shop.client.contract.model.ActivityTrackRequest
import com.sylvie.shop.client.contract.model.CouponAvailableDto
import com.sylvie.shop.client.contract.model.CouponRecordDto
import com.sylvie.shop.client.contract.model.TrackResultDto
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.network.ApiAuthMode
import com.sylvie.shop.client.network.ApiClient

class MarketingRepository(
    private val apiClient: ApiClient,
) {
    suspend fun availableCoupons(): AppResult<List<CouponAvailableDto>> = appCatching {
        apiClient.get("/api/portal/coupons/available", auth = ApiAuthMode.OPTIONAL)
    }

    suspend fun claimCoupon(couponId: Long): AppResult<CouponRecordDto> = appCatching {
        apiClient.postAction("/api/portal/coupons/$couponId/claim")
    }

    suspend fun activities(type: Int?, limit: Int = 20): AppResult<List<ActivityDto>> = appCatching {
        apiClient.get(
            path = "/api/portal/activities",
            query = mapOf("type" to type, "limit" to limit),
            auth = ApiAuthMode.NONE,
        )
    }

    suspend fun activityDetail(id: Long): AppResult<ActivityDto> = appCatching {
        apiClient.get("/api/portal/activities/$id", auth = ApiAuthMode.NONE)
    }

    suspend fun trackActivity(id: Long, action: String): AppResult<TrackResultDto> = appCatching {
        apiClient.post(
            path = "/api/portal/activities/$id/track",
            body = ActivityTrackRequest(action = action),
            auth = ApiAuthMode.NONE,
        )
    }
}
