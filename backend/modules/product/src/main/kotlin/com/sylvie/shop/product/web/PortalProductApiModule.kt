package com.sylvie.shop.product.web

import com.sylvie.shop.platform.common.parseLongList
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.portalGet
import com.sylvie.shop.platform.web.portalDelete
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.platform.web.publicGet
import com.sylvie.shop.product.application.AnswerCreateRequest
import com.sylvie.shop.product.application.ArrivalService
import com.sylvie.shop.product.application.ArrivalSubscribeRequest
import com.sylvie.shop.product.application.CatalogAdminService
import com.sylvie.shop.product.application.ProductQueryService
import com.sylvie.shop.product.application.QuestionCreateRequest
import com.sylvie.shop.product.application.ReviewAppendRequest
import com.sylvie.shop.product.application.ReviewService
import com.sylvie.shop.product.application.SearchService
import io.ktor.server.routing.Route

class PortalProductApiModule(
    private val queryService: ProductQueryService,
    private val reviewService: ReviewService,
    private val searchService: SearchService,
    private val catalogService: CatalogAdminService,
    private val arrivalService: ArrivalService,
) : ApiModule {
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        publicGet("/categories/tree") {
            queryService.publicCategoryTree()
        }
        publicGet("/brands") {
            catalogService.publicBrands()
        }
        publicGet("/categories/{id}/attributes") {
            catalogService.publicFilterAttributes(longParam("id"))
        }
        publicGet("/products") {
            queryService.listProducts(
                keyword = query("keyword"),
                categoryId = queryLong("categoryId"),
                brandId = queryLong("brandId"),
                minPrice = query("minPrice"),
                maxPrice = query("maxPrice"),
                sort = query("sort"),
                attrs = query("attrs"),
                query = queryPage(),
            )
        }
        publicGet("/products/batch") {
            queryService.batchProducts(parseLongList(query("ids")))
        }
        publicGet("/products/recommend") {
            queryService.recommendProducts(query("type"), queryInt("limit"))
        }
        publicGet("/products/{id}") {
            queryService.productDetail(longParam("id"))
        }
        publicGet("/products/{id}/skus") {
            queryService.productSkus(longParam("id"))
        }
        portalGet("/products/{id}/reviews", auth = false) {
            reviewService.listReviews(
                productId = longParam("id"),
                rating = queryInt("rating"),
                hasImage = queryBool("hasImage"),
                sort = query("sort"),
                query = queryPage(),
                currentUserId = principal?.userId,
            )
        }
        publicGet("/products/{id}/questions") {
            reviewService.listQuestions(longParam("id"), queryPage())
        }
        portalPost("/reviews/{id}/like", auth = true) {
            reviewService.toggleLike(longParam("id"), portalPrincipal().userId)
        }
        portalPost("/reviews/{id}/append", auth = true) {
            reviewService.appendReview(longParam("id"), portalPrincipal().userId, body<ReviewAppendRequest>())
        }
        portalPost("/questions", auth = true) {
            reviewService.createQuestion(portalPrincipal().userId, body<QuestionCreateRequest>())
        }
        portalPost("/questions/{id}/answers", auth = true) {
            reviewService.createAnswer(portalPrincipal().userId, longParam("id"), body<AnswerCreateRequest>())
        }
        publicGet("/search/hot") {
            searchService.hotKeywords()
        }
        publicGet("/search/suggest") {
            searchService.suggest(query("keyword"))
        }
        portalPost("/products/{id}/arrival-subscribe", auth = true) {
            arrivalService.subscribe(portalPrincipal().userId, longParam("id"), body<ArrivalSubscribeRequest>())
        }
        portalGet("/member/arrival-subscribes", auth = true) {
            arrivalService.list(portalPrincipal().userId)
        }
        portalDelete("/member/arrival-subscribes/{id}", auth = true) {
            arrivalService.cancel(portalPrincipal().userId, longParam("id"))
            null
        }
    }
}
