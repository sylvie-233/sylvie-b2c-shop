package com.sylvie.shop.client.navigation

enum class AppTab {
    HOME,
    CATEGORY,
    CART,
    MINE,
}

/**
 * 类型安全的路由目的地（跨模块共享的导航契约）。
 *
 * 约定：
 * - 业务模块通过 `AppNavigator.navigate(...)` 跳转，不直接依赖其它业务模块的 UI/Gradle 工程；
 * - 需要登录的页面通过 [requiresAuth] 声明，由导航器统一拦截并携带 redirect 跳转登录页；
 * - 底部 Tab / 桌面侧边导航的 4 个根页面通过 [tab] 标识。
 */
sealed interface AppDestination {
    val requiresAuth: Boolean get() = false
    val tab: AppTab? get() = null

    /** 稳定的页面标识（用于日志、测试与 Compose key），不参与业务逻辑。 */
    val routeKey: String
}

// ---------- Tab 根页面 ----------

data object HomeDestination : AppDestination {
    override val tab: AppTab = AppTab.HOME
    override val routeKey: String = "home"
}

data class CategoryDestination(
    val initialCategoryId: Long? = null,
) : AppDestination {
    override val tab: AppTab = AppTab.CATEGORY
    override val routeKey: String = "category/${initialCategoryId ?: "root"}"
}

data object CartDestination : AppDestination {
    override val tab: AppTab = AppTab.CART
    override val routeKey: String = "cart"
}

data object MineDestination : AppDestination {
    override val tab: AppTab = AppTab.MINE
    override val routeKey: String = "mine"
}

// ---------- 账号 / 会员 ----------

data class LoginDestination(
    val redirect: AppDestination? = null,
) : AppDestination {
    override val routeKey: String = "login"
}

data object ProfileDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/profile"
}

data object AddressListDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/addresses"
}

data class AddressEditDestination(
    val addressId: Long? = null,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/address-edit/${addressId ?: "new"}"
}

data object PointsDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/points"
}

data object FavoritesDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/favorites"
}

data object FootprintsDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/footprints"
}

data object MessageListDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/messages"
}

data object SecurityDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/security"
}

data object MyCouponsDestination : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "member/coupons"
}

// ---------- 商品 / 搜索 ----------

data class ProductDestination(
    val id: Long,
) : AppDestination {
    override val routeKey: String = "product/$id"
}

data class ProductListDestination(
    val keyword: String? = null,
    val categoryId: Long? = null,
    val brandId: Long? = null,
    val title: String? = null,
    val sort: String? = null,
) : AppDestination {
    override val routeKey: String = "product-list/$keyword/$categoryId/$brandId/$sort"
}

data class SearchDestination(
    val initialKeyword: String? = null,
) : AppDestination {
    override val routeKey: String = "search/${initialKeyword.orEmpty()}"
}

data class ProductReviewsDestination(
    val productId: Long,
) : AppDestination {
    override val routeKey: String = "product/$productId/reviews"
}

data class ProductQuestionsDestination(
    val productId: Long,
) : AppDestination {
    override val routeKey: String = "product/$productId/questions"
}

// ---------- 交易 ----------

data class CheckoutDestination(
    val cartItemIds: List<Long> = emptyList(),
    val skuId: Long? = null,
    val quantity: Int = 1,
    /** 每次新发起结算生成的入口标识：区分“返回结算页”与“重新进入结算”，避免复用旧的幂等键与表单状态。 */
    val entryId: String = "",
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "checkout/${cartItemIds.joinToString("_")}/$skuId/$quantity" +
        if (entryId.isNotEmpty()) "/$entryId" else ""
}

data class PayDestination(
    val orderNo: String,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "pay/$orderNo"
}

data class OrderListDestination(
    val initialStatus: Int? = null,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "orders/${initialStatus ?: "all"}"
}

data class OrderDetailDestination(
    val orderNo: String,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "orders/$orderNo"
}

data class AfterSaleListDestination(
    val initialStatus: Int? = null,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "after-sales/${initialStatus ?: "all"}"
}

data class AfterSaleApplyDestination(
    val orderNo: String,
    val orderItemId: Long? = null,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "after-sales/apply/$orderNo/$orderItemId"
}

data class AfterSaleDetailDestination(
    val afterSaleNo: String,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "after-sales/$afterSaleNo"
}

data class ReviewCreateDestination(
    val orderNo: String,
    val orderItemId: Long? = null,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "review/create/$orderNo/$orderItemId"
}

// ---------- 营销 ----------

data object CouponCenterDestination : AppDestination {
    override val routeKey: String = "marketing/coupons"
}

data object ActivitiesDestination : AppDestination {
    override val routeKey: String = "marketing/activities"
}

data class ActivityDetailDestination(
    val id: Long,
) : AppDestination {
    override val routeKey: String = "marketing/activities/$id"
}

// ---------- 内容 / 客服 ----------

data object AnnouncementsDestination : AppDestination {
    override val routeKey: String = "content/announcements"
}

data class AnnouncementDetailDestination(
    val id: Long,
) : AppDestination {
    override val routeKey: String = "content/announcements/$id"
}

data object HelpDestination : AppDestination {
    override val routeKey: String = "content/help"
}

data class HelpArticleDestination(
    val id: Long,
) : AppDestination {
    override val routeKey: String = "content/help/$id"
}

data class TopicDestination(
    val code: String,
) : AppDestination {
    override val routeKey: String = "content/topic/$code"
}

data class ServiceDestination(
    val orderNo: String? = null,
) : AppDestination {
    override val routeKey: String = "content/service/${orderNo.orEmpty()}"
}

data class TicketDetailDestination(
    val ticketNo: String,
) : AppDestination {
    override val requiresAuth: Boolean = true
    override val routeKey: String = "content/tickets/$ticketNo"
}

// ---------- 应用设置 / 关于 ----------

data object SettingsDestination : AppDestination {
    override val routeKey: String = "settings"
}

/** 从「我的」或桌面顶栏进入订单列表的快捷目的地。 */
fun AppTab.rootDestination(): AppDestination = when (this) {
    AppTab.HOME -> HomeDestination
    AppTab.CATEGORY -> CategoryDestination()
    AppTab.CART -> CartDestination
    AppTab.MINE -> MineDestination
}
