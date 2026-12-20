package com.sylvie.shop.client.cart.api

import com.sylvie.shop.client.core.result.AppResult
import kotlinx.coroutines.flow.StateFlow

/**
 * 商品详情加购所需的最小商品信息（已登录调用服务端；游客写入本地游客购物车）。
 */
data class CartAddInput(
    val skuId: Long,
    val productId: Long,
    val productName: String,
    val skuName: String,
    val specValues: Map<String, String>,
    val imageUrl: String,
    val price: String,
    val originalPrice: String,
    val quantity: Int,
)

data class CartAddOutcome(
    val totalCount: Int,
    val message: String = "已加入购物车",
)

/**
 * 登录时游客购物车合并结果：
 * - [mergedCount]：成功合并（新增或累加）的件数；
 * - [skippedCount] / [skippedReasons]：因下架、售罄、限购或购物车已满被服务端跳过的商品数量与原因。
 */
data class CartMergeOutcome(
    val mergedCount: Int,
    val skippedCount: Int = 0,
    val skippedReasons: List<String> = emptyList(),
)

/**
 * 购物车跨模块门面（由 cart-impl 实现）：
 * - [count]：购物车角标数量（游客为本地购物车件数，登录态为服务端件数）；
 * - 供 catalog 加购、checkout 刷新角标、apps:shell 导航角标与登录后合并使用。
 */
interface CartFacade {
    val count: StateFlow<Int>

    suspend fun addItem(input: CartAddInput): AppResult<CartAddOutcome>

    suspend fun refreshCount(): AppResult<Int>

    /** 登录成功后合并游客购物车并返回合并结果；无游客商品或未登录返回 mergedCount=0。 */
    suspend fun mergeGuestCart(): AppResult<CartMergeOutcome>

    /** 应用启动/会话变化时同步角标：登录态先合并游客车再拉取服务端数量，游客态取本地数量。 */
    suspend fun syncWithSession()
}
