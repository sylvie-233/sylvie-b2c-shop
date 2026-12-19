package com.sylvie.shop.app.aggregator

import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.order.api.OrderAftersaleApi
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.portalPost
import com.sylvie.shop.product.api.CreateReviewCommand
import com.sylvie.shop.product.api.ProductReviewCommand
import io.ktor.server.routing.Route
import kotlinx.serialization.Serializable

@Serializable
data class CreateReviewRequest(
    val orderItemId: Long = 0,
    val rating: Int = 5,
    val content: String = "",
    val images: List<String> = emptyList(),
    val isAnonymous: Boolean = false,
)

@Serializable
data class CreateReviewResponse(val id: Long, val message: String = "评价成功")

/**
 * 发表评价聚合路由：order.api 校验订单项资格 → product.api 落库 → 标记订单项已评价。
 * 评价列表/点赞/追评由 product 模块提供。
 */
class PortalReviewApiModule(
    private val orderApi: OrderAftersaleApi,
    private val memberQuery: MemberQuery,
    private val reviewCommand: ProductReviewCommand,
    private val settingProvider: SettingProvider,
) : ApiModule {
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        portalPost("/reviews", auth = true) {
            val principal = portalPrincipal()
            val req = body<CreateReviewRequest>()
            if (req.orderItemId <= 0) paramError("订单项不能为空", "orderItemId")
            if (req.rating !in 1..5) paramError("评分需在 1-5 星之间", "rating")
            if (req.content.length > 500) paramError("评价内容不能超过 500 字", "content")
            if (req.images.size > 9) paramError("评价图片最多 9 张", "images")

            val item = orderApi.getOrderItem(req.orderItemId)
                ?: bizError(ErrorCodes.ORDER_ITEM_NOT_FOUND, "订单商品不存在")
            if (item.userId != principal.userId) {
                bizError(ErrorCodes.ORDER_NOT_BELONG_TO_USER, "无权评价该订单商品")
            }
            if (item.reviewed) {
                bizError(ErrorCodes.REVIEW_ALREADY_EXISTS, "该商品已评价，可进行追评")
            }
            val order = orderApi.getOrder(item.orderNo)
                ?: bizError(ErrorCodes.ORDER_NOT_FOUND, "订单不存在")
            if (order.orderStatus != 3) {
                bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "订单完成后才能评价")
            }
            if (item.refundedQty >= item.quantity) {
                bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "已退款的商品不可评价")
            }
            val editDays = settingProvider.getInt("review_edit_days", 15)
            val finishedAt = order.finishedAt ?: order.createdAt
            if (finishedAt.plusDays(editDays.toLong()).isBefore(TimeUtils.now())) {
                bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "评价时效已过（订单完成后 $editDays 天内可评价）")
            }

            val member = memberQuery.getMember(principal.userId)
            val nickname = member?.nickname?.takeIf { it.isNotBlank() } ?: "用户${principal.userId}"
            val avatar = member?.avatarUrl.orEmpty()

            val reviewId = reviewCommand.createReview(
                CreateReviewCommand(
                    orderId = order.id,
                    orderNo = order.orderNo,
                    orderItemId = item.id,
                    productId = item.productId,
                    skuId = item.skuId,
                    userId = principal.userId,
                    userNickname = nickname,
                    userAvatar = avatar,
                    rating = req.rating,
                    content = req.content.trim(),
                    images = req.images.map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(9),
                    isAnonymous = req.isAnonymous,
                )
            )
            orderApi.markItemReviewed(item.id)
            CreateReviewResponse(id = reviewId)
        }
    }
}
