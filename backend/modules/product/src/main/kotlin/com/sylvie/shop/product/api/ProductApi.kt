package com.sylvie.shop.product.api

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDateTime

/** 某 SKU 当前生效的最优单品活动报价（由 marketing 模块通过 ActivityOfferPort 提供）。 */
data class SkuActivityOffer(
    val activityId: Long,
    val activityType: Int,          // 0限时折扣 1满减 2满赠 3秒杀 4新人专享
    val activityName: String,
    val activityPrice: BigDecimal,
    val stockAvailable: Int,
    val limitPerUser: Int,          // 0 表示不限
    val endAt: LocalDateTime,
)

/**
 * SKU 销售快照：跨模块（cart/order/report）获取商品信息与价格的唯一模型。
 * stockAvailable 由 inventory 模块通过 [SkuStockPort] 注入；activityOffer 由 marketing 通过 [ActivityOfferPort] 注入。
 */
data class SkuSnapshot(
    val skuId: Long,
    val productId: Long,
    val skuCode: String,
    val productName: String,
    val subtitle: String,
    val skuName: String,
    val specValues: Map<String, String>,
    val imageUrl: String,
    val price: BigDecimal,
    val marketPrice: BigDecimal,
    val memberPrice: BigDecimal,     // 0 表示未设置会员价
    val costPrice: BigDecimal,
    val weight: BigDecimal,
    val productStatus: Int,          // 0下架 1上架
    val skuStatus: Int,              // 0禁用 1启用
    val categoryId: Long,
    val brandId: Long,
    val unit: String,
    val stockAvailable: Int,
    val perUserLimit: Int,           // 0 表示不限购
    val activityOffer: SkuActivityOffer? = null,
) {
    val onSale: Boolean get() = productStatus == 1 && skuStatus == 1

    /** 当前生效单价：SKU 售价 → 与会员价取低 → 与单品活动价取低（活动不叠加）。 */
    val effectiveUnitPrice: BigDecimal
        get() = PricingRules.effectiveUnitPrice(price, memberPrice, activityOffer?.activityPrice)
}

data class ProductSnapshot(
    val id: Long,
    val name: String,
    val subtitle: String,
    val categoryId: Long,
    val brandId: Long,
    val mainImage: String,
    val status: Int,
    val salesCount: Int = 0,
)

data class ProductCard(
    val id: Long,
    val name: String,
    val subtitle: String,
    val mainImage: String,
    val priceMin: BigDecimal,
    val priceMax: BigDecimal,
    val marketPrice: BigDecimal,
    val salesCount: Int,
    val stockTotal: Int,
    val tags: List<String> = emptyList(),
)

data class CategoryNode(
    val id: Long,
    val name: String,
    val parentId: Long,
    val level: Int,
    val iconUrl: String = "",
    val children: List<CategoryNode> = emptyList(),
)

data class ReviewBrief(
    val id: Long,
    val rating: Int,
    val content: String,
    val images: List<String>,
    val userNickname: String,
    val appendContent: String?,
    val createdAt: LocalDateTime,
)

data class ReviewSummary(
    val reviewCount: Int,
    val goodRate: BigDecimal,
    val topReviews: List<ReviewBrief>,
)

/** 共享价格规则：单品活动价与会员价取低，不叠加。 */
object PricingRules {
    fun effectiveUnitPrice(original: BigDecimal, memberPrice: BigDecimal, activityPrice: BigDecimal?): BigDecimal {
        var p = original
        if (memberPrice.signum() > 0 && memberPrice < p) p = memberPrice
        if (activityPrice != null && activityPrice.signum() > 0 && activityPrice < p) p = activityPrice
        return p.setScale(2, RoundingMode.HALF_UP)
    }
}

/** 库存可用量端口：由 inventory 模块实现并在 app 中绑定，避免 product ↔ inventory 互相依赖。 */
interface SkuStockPort {
    fun availableStock(skuIds: Collection<Long>): Map<Long, Int>

    /** 新建 SKU 时初始化库存（幂等：已存在则忽略）。由 inventory 模块实现。 */
    fun initStock(skuId: Long, productId: Long, stock: Int, lowStockThreshold: Int = 5) {}
}

/** 单品活动报价端口：由 marketing 模块实现并在 app 中绑定。 */
interface ActivityOfferPort {
    fun bestOffers(skuIds: Collection<Long>): Map<Long, SkuActivityOffer>
}

/** 商品是否已被订单引用（由 order 模块实现，删除商品前校验）。 */
interface ProductOrderUsagePort {
    fun hasOrders(productId: Long): Boolean
    fun hasOrdersForSku(skuId: Long): Boolean
}

/** 评价写入命令（由 app 层在调用 order.api 校验订单资格后调用 product 模块落库）。 */
data class CreateReviewCommand(
    val orderId: Long,
    val orderNo: String,
    val orderItemId: Long,
    val productId: Long,
    val skuId: Long,
    val userId: Long,
    val userNickname: String,
    val userAvatar: String = "",
    val rating: Int,
    val content: String,
    val images: List<String> = emptyList(),
    val isAnonymous: Boolean = false,
)

interface ProductReviewCommand {
    /** 返回新评价 ID；命中敏感词时自动进入待审核且不展示。 */
    fun createReview(cmd: CreateReviewCommand): Long
}

interface ProductQuery {
    fun getSkuSnapshots(skuIds: Collection<Long>): Map<Long, SkuSnapshot>
    fun getProduct(ids: Collection<Long>): Map<Long, ProductSnapshot>
    fun getProductCards(ids: Collection<Long>): List<ProductCard>
    fun getCategoryTree(): List<CategoryNode>
    fun addSales(skuId: Long, quantity: Int)
    fun getReviewSummary(productId: Long): ReviewSummary
    fun getReviewBriefById(reviewId: Long): ReviewBrief?
    fun allSkuSnapshots(): List<SkuSnapshot>
}

/** 到货提醒通知端口（由 product 模块实现，inventory 补货时调用）。 */
interface ArrivalNotifyPort {
    fun notifyRestock(skuIds: Collection<Long>): Int
}
