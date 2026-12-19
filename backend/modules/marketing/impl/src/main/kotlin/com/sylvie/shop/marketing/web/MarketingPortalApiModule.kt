package com.sylvie.shop.marketing.web

import com.sylvie.shop.marketing.application.ActivityTrackRequest
import com.sylvie.shop.marketing.application.MarketingPortalService
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.platform.web.publicGet
import com.sylvie.shop.platform.web.publicPost
import io.ktor.server.routing.Route

class MarketingPortalApiModule(
    private val service: MarketingPortalService,
) : ApiModule {
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        portalGet("/coupons/available", auth = false) {
            service.availableCoupons(principal?.userId)
        }
        portalPost("/coupons/{id}/claim") {
            service.claim(portalPrincipal().userId, longParam("id"))
        }
        portalGet("/coupons/my", auth = true) {
            service.myCoupons(portalPrincipal().userId, queryInt("status"))
        }
        publicGet("/activities") {
            service.publicActivities(queryInt("type"), queryInt("limit"))
        }
        publicGet("/activities/{id}") {
            service.publicActivityDetail(longParam("id"))
        }
        publicPost("/activities/{id}/track") {
            service.trackActivity(longParam("id"), body<ActivityTrackRequest>().action)
        }
    }
}
