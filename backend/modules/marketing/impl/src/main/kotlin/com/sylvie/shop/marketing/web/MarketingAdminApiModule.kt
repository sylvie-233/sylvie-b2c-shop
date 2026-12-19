package com.sylvie.shop.marketing.web

import com.sylvie.shop.marketing.application.ActivitySaveRequest
import com.sylvie.shop.marketing.application.ActivityStatusRequest
import com.sylvie.shop.marketing.application.CouponGrantRequest
import com.sylvie.shop.marketing.application.CouponInvalidateRequest
import com.sylvie.shop.marketing.application.CouponSaveRequest
import com.sylvie.shop.marketing.application.MarketingAdminService
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminDelete
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.bodyOrNull
import io.ktor.server.routing.Route

private const val ADMIN_MODULE = "营销"

class MarketingAdminApiModule(
    private val service: MarketingAdminService,
) : ApiModule {
    override val basePath: String = "/api/admin"

    override fun Route.register() {
        registerCoupons()
        registerActivities()
    }

    private fun Route.registerCoupons() {
        adminGet("/coupons", "coupon:view", ADMIN_MODULE) {
            service.listCoupons(query("keyword"), queryInt("status"), queryPage())
        }
        adminGet("/coupons/{id}", "coupon:view", ADMIN_MODULE) {
            service.getCoupon(longParam("id"))
        }
        adminPost("/coupons", "coupon:manage", ADMIN_MODULE, "创建优惠券") {
            val created = service.createCoupon(body<CouponSaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "创建优惠券 ${created.couponNo}（${created.name}）"
            created
        }
        adminPut("/coupons/{id}", "coupon:manage", ADMIN_MODULE, "修改优惠券") {
            val id = longParam("id")
            val updated = service.updateCoupon(id, body<CouponSaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改优惠券 ${updated.couponNo}（${updated.name}）"
            updated
        }
        adminPost("/coupons/{id}/invalidate", "coupon:manage", ADMIN_MODULE, "作废优惠券") {
            val id = longParam("id")
            val req = bodyOrNull<CouponInvalidateRequest>() ?: CouponInvalidateRequest()
            val updated = service.invalidateCoupon(id)
            opObjectId = id.toString()
            val reason = req.reason.trim()
            opSummary = if (reason.isEmpty()) {
                "作废优惠券 ${updated.couponNo}（${updated.name}）"
            } else {
                "作废优惠券 ${updated.couponNo}（${updated.name}），原因：$reason"
            }
            updated
        }
        adminGet("/member-coupons", "member:view", "会员管理") {
            val userId = queryLong("userId") ?: 0L
            service.listMemberCoupons(userId, queryInt("status"), queryPage())
        }
        adminGet("/coupons/{id}/records", "coupon:view", ADMIN_MODULE) {
            service.listCouponRecords(longParam("id"), queryInt("status"), queryPage())
        }
        adminPost("/coupons/{id}/grant", "coupon:grant", ADMIN_MODULE, "定向发放优惠券") {
            val id = longParam("id")
            val result = service.grantCoupon(id, body<CouponGrantRequest>(), adminPrincipal().adminId)
            opObjectId = id.toString()
            opSummary = "定向发放优惠券 #$id：成功 ${result.grantedCount} 人，跳过 ${result.skippedCount} 人"
            result
        }
    }

    private fun Route.registerActivities() {
        adminGet("/activities", "activity:view", ADMIN_MODULE) {
            service.listActivities(queryInt("type"), queryInt("status"), query("keyword"), queryPage())
        }
        adminGet("/activities/{id}", "activity:view", ADMIN_MODULE) {
            service.getActivity(longParam("id"))
        }
        adminPost("/activities", "activity:manage", ADMIN_MODULE, "创建活动") {
            val created = service.createActivity(body<ActivitySaveRequest>())
            opObjectId = created.id.toString()
            opSummary = "创建活动 ${created.activityNo}（${created.name}）"
            created
        }
        adminPut("/activities/{id}", "activity:manage", ADMIN_MODULE, "修改活动") {
            val id = longParam("id")
            val updated = service.updateActivity(id, body<ActivitySaveRequest>())
            opObjectId = id.toString()
            opSummary = "修改活动 ${updated.activityNo}（${updated.name}）"
            updated
        }
        adminPut("/activities/{id}/status", "activity:manage", ADMIN_MODULE, "启停活动") {
            val id = longParam("id")
            val req = body<ActivityStatusRequest>()
            val updated = service.updateActivityStatus(id, req.status)
            opObjectId = id.toString()
            val statusText = when (req.status) {
                1 -> "启用"
                2 -> "停用"
                3 -> "已结束"
                else -> req.status.toString()
            }
            opSummary = "活动 ${updated.activityNo}（${updated.name}）状态改为 $statusText"
            updated
        }
        adminDelete("/activities/{id}", "activity:manage", ADMIN_MODULE, "删除活动") {
            val id = longParam("id")
            service.deleteActivity(id)
            opObjectId = id.toString()
            opSummary = "删除活动 #$id"
            null
        }
    }
}
