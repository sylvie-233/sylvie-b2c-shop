package com.sylvie.shop.client.shell

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.ImageLoader
import coil3.compose.setSingletonImageLoaderFactory
import coil3.network.ktor3.KtorNetworkFetcherFactory
import coil3.request.crossfade
import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.account.ui.AddressEditScreen
import com.sylvie.shop.client.account.ui.AddressListScreen
import com.sylvie.shop.client.account.ui.FavoritesScreen
import com.sylvie.shop.client.account.ui.FootprintsScreen
import com.sylvie.shop.client.account.ui.LoginScreen
import com.sylvie.shop.client.account.ui.MessageListScreen
import com.sylvie.shop.client.account.ui.MineScreen
import com.sylvie.shop.client.account.ui.MyCouponsScreen
import com.sylvie.shop.client.account.ui.PointsScreen
import com.sylvie.shop.client.account.ui.ProfileScreen
import com.sylvie.shop.client.account.ui.SecurityScreen
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.cart.ui.CartScreen
import com.sylvie.shop.client.catalog.ui.CategoryScreen
import com.sylvie.shop.client.catalog.ui.HomeScreen
import com.sylvie.shop.client.catalog.ui.ProductDetailScreen
import com.sylvie.shop.client.catalog.ui.ProductListScreen
import com.sylvie.shop.client.catalog.ui.ProductQuestionsScreen
import com.sylvie.shop.client.catalog.ui.ProductReviewsScreen
import com.sylvie.shop.client.catalog.ui.SearchScreen
import com.sylvie.shop.client.checkout.ui.CheckoutScreen
import com.sylvie.shop.client.checkout.ui.PayScreen
import com.sylvie.shop.client.content.ui.AnnouncementDetailScreen
import com.sylvie.shop.client.content.ui.AnnouncementsScreen
import com.sylvie.shop.client.content.ui.HelpArticleScreen
import com.sylvie.shop.client.content.ui.HelpScreen
import com.sylvie.shop.client.content.ui.ServiceScreen
import com.sylvie.shop.client.content.ui.TicketDetailScreen
import com.sylvie.shop.client.content.ui.TopicScreen
import com.sylvie.shop.client.marketing.ui.ActivitiesScreen
import com.sylvie.shop.client.marketing.ui.ActivityDetailScreen
import com.sylvie.shop.client.marketing.ui.CouponCenterScreen
import com.sylvie.shop.client.navigation.ActivitiesDestination
import com.sylvie.shop.client.navigation.ActivityDetailDestination
import com.sylvie.shop.client.navigation.AddressEditDestination
import com.sylvie.shop.client.navigation.AddressListDestination
import com.sylvie.shop.client.navigation.AfterSaleApplyDestination
import com.sylvie.shop.client.navigation.AfterSaleDetailDestination
import com.sylvie.shop.client.navigation.AfterSaleListDestination
import com.sylvie.shop.client.navigation.AnnouncementDetailDestination
import com.sylvie.shop.client.navigation.AnnouncementsDestination
import com.sylvie.shop.client.navigation.AppDestination
import com.sylvie.shop.client.navigation.AppNavigator
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.CartDestination
import com.sylvie.shop.client.navigation.CategoryDestination
import com.sylvie.shop.client.navigation.CheckoutDestination
import com.sylvie.shop.client.navigation.CouponCenterDestination
import com.sylvie.shop.client.navigation.FavoritesDestination
import com.sylvie.shop.client.navigation.FootprintsDestination
import com.sylvie.shop.client.navigation.HelpArticleDestination
import com.sylvie.shop.client.navigation.HelpDestination
import com.sylvie.shop.client.navigation.HomeDestination
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.navigation.MessageListDestination
import com.sylvie.shop.client.navigation.MineDestination
import com.sylvie.shop.client.navigation.MyCouponsDestination
import com.sylvie.shop.client.navigation.OrderDetailDestination
import com.sylvie.shop.client.navigation.OrderListDestination
import com.sylvie.shop.client.navigation.PayDestination
import com.sylvie.shop.client.navigation.PointsDestination
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.navigation.ProductListDestination
import com.sylvie.shop.client.navigation.ProductQuestionsDestination
import com.sylvie.shop.client.navigation.ProductReviewsDestination
import com.sylvie.shop.client.navigation.ProfileDestination
import com.sylvie.shop.client.navigation.ReviewCreateDestination
import com.sylvie.shop.client.navigation.SearchDestination
import com.sylvie.shop.client.navigation.SecurityDestination
import com.sylvie.shop.client.navigation.ServiceDestination
import com.sylvie.shop.client.navigation.SettingsDestination
import com.sylvie.shop.client.navigation.TicketDetailDestination
import com.sylvie.shop.client.navigation.TopicDestination
import com.sylvie.shop.client.network.ApiBaseUrlProvider
import com.sylvie.shop.client.order.ui.AfterSaleApplyScreen
import com.sylvie.shop.client.order.ui.AfterSaleDetailScreen
import com.sylvie.shop.client.order.ui.AfterSaleListScreen
import com.sylvie.shop.client.order.ui.OrderDetailScreen
import com.sylvie.shop.client.order.ui.OrderListScreen
import com.sylvie.shop.client.order.ui.ReviewCreateScreen
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.shell.image.platformSvgDecoderFactory
import com.sylvie.shop.client.session.SessionState
import com.sylvie.shop.client.storage.AppPreferences
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalMediaUrlResolver
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.LocalScreenFooterReporter
import com.sylvie.shop.client.ui.MediaUrlResolver
import com.sylvie.shop.client.ui.ScreenFooterReporter
import com.sylvie.shop.client.ui.UiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.SylvieBottomBar
import com.sylvie.shop.client.ui.components.SylvieDesktopTopBar
import com.sylvie.shop.client.ui.platform.PlatformBackHandler
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.SylvieTheme
import kotlinx.coroutines.launch
import org.koin.compose.koinInject

/**
 * Android 与 Windows 桌面共享的根 Composable（组合根）：
 * - 初始化 Coil 3（含 SVG 解码与 Ktor 网络加载，适配后端 /media 下的 SVG 演示资源）；
 * - 按窗口宽度切换 Compact / Medium / Expanded 布局：移动端底部 Tab，桌面端顶部导航；
 * - 统一处理登录拦截后的返回、登录失效提示、退出确认、Snackbar 与返回键。
 */
@Composable
fun SylvieApp() {
    setSingletonImageLoaderFactory { context ->
        ImageLoader.Builder(context)
            .components {
                add(platformSvgDecoderFactory())
                add(KtorNetworkFetcherFactory())
            }
            .crossfade(true)
            .build()
    }

    val navigator = koinInject<AppNavigator>()
    val sessionManager = koinInject<SessionManager>()
    val cartFacade = koinInject<CartFacade>()
    val baseUrlProvider = koinInject<ApiBaseUrlProvider>()
    val preferences = koinInject<AppPreferences>()
    val accountRepository = koinInject<AccountRepository>()

    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val messenger = remember(snackbarHostState) { UiMessenger(scope, snackbarHostState) }
    val mediaResolver = remember(baseUrlProvider) {
        MediaUrlResolver { path -> baseUrlProvider.mediaUrl(path) }
    }
    val footerReporter = remember { ScreenFooterReporter() }
    val saveableStateHolder = rememberSaveableStateHolder()

    val current by navigator.current.collectAsState()
    val stack by navigator.stack.collectAsState()
    val currentTab by navigator.currentTab.collectAsState()
    val canGoBack by navigator.canGoBack.collectAsState()
    val sessionState by sessionManager.state.collectAsState()
    val cartCount by cartFacade.count.collectAsState()

    var showLogoutConfirm by remember { mutableStateOf(false) }

    // 启动及登录态变化时同步购物车角标（登录态合并游客车并拉取服务端数量；游客态取本地数量）
    LaunchedEffect(sessionState) { cartFacade.syncWithSession() }

    // 令牌刷新失败：清空全部受保护返回栈，提示并在需要时携带原页面跳转登录
    LaunchedEffect(Unit) {
        sessionManager.expiredEvents.collect {
            val from = navigator.current.value
            messenger.show("登录已失效，请重新登录")
            navigator.resetToRoots()
            if (from.requiresAuth) {
                navigator.navigate(LoginDestination(redirect = from))
            }
        }
    }

    PlatformBackHandler(enabled = canGoBack) {
        navigator.pop()
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
        val layoutMode = when {
            maxWidth >= 900.dp -> LayoutMode.Expanded
            maxWidth >= 600.dp -> LayoutMode.Medium
            else -> LayoutMode.Compact
        }
        SylvieTheme(layoutMode = layoutMode) {
            CompositionLocalProvider(
                LocalAppNavigator provides navigator,
                LocalMediaUrlResolver provides mediaResolver,
                LocalUiMessenger provides messenger,
                LocalScreenFooterReporter provides footerReporter,
            ) {
                val expanded = layoutMode == LayoutMode.Expanded
                val showBottomBar = !expanded && current.tab != null && stack.size == 1
                val member = (sessionState as? SessionState.Authenticated)?.member

                Box(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .then(
                                when {
                                    expanded -> Modifier
                                    showBottomBar -> Modifier.imePadding()
                                    else -> Modifier.windowInsetsPadding(
                                        WindowInsets.navigationBars.union(WindowInsets.ime).only(WindowInsetsSides.Bottom),
                                    )
                                },
                            ),
                    ) {
                        if (expanded) {
                            SylvieDesktopTopBar(
                                selectedTab = currentTab,
                                cartCount = cartCount,
                                isAuthenticated = member != null,
                                memberName = member?.nickname,
                                avatarUrl = member?.avatarUrl,
                                onNavigateTab = { navigator.switchTab(it) },
                                onBrandClick = { navigator.resetToTab(AppTab.HOME) },
                                onSearchSubmit = { keyword ->
                                    if (keyword.isBlank()) {
                                        navigator.navigate(SearchDestination())
                                    } else {
                                        preferences.addSearchHistory(keyword)
                                        navigator.navigate(ProductListDestination(keyword = keyword, title = keyword))
                                    }
                                },
                                onOpenOrders = { navigator.navigate(OrderListDestination()) },
                                onOpenLogin = { navigator.navigate(LoginDestination()) },
                                onOpenProfile = { navigator.navigate(ProfileDestination) },
                                onOpenSettings = { navigator.navigate(SettingsDestination) },
                                onLogout = { showLogoutConfirm = true },
                            )
                        }
                        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                            // 按返回栈深度 + 路由保存各页滚动位置等 rememberSaveable 状态：
                            // 返回上一页或切换 Tab 再回来时页面状态不会丢失。
                            val entryKey = "${currentTab.name}:${stack.lastIndex}:${current.routeKey}"
                            saveableStateHolder.SaveableStateProvider(entryKey) {
                                AppDestinationHost(current)
                            }
                        }
                        if (showBottomBar) {
                            SylvieBottomBar(
                                selectedTab = currentTab,
                                cartCount = cartCount,
                                onSelect = { tab -> navigator.switchTab(tab) },
                            )
                        }
                    }
                    SnackbarHost(
                        hostState = snackbarHostState,
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .navigationBarsPadding()
                            .imePadding()
                            .padding(
                                start = 12.dp,
                                end = 12.dp,
                                bottom = (if (showBottomBar) 72.dp else 16.dp) + footerReporter.height,
                            ),
                    ) { data ->
                        Snackbar(
                            modifier = Modifier.padding(horizontal = 4.dp),
                            shape = RoundedCornerShape(12.dp),
                            containerColor = SylvieColors.ink900,
                            contentColor = Color.White,
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = data.visuals.message,
                                    color = Color.White,
                                    fontSize = 13.sp,
                                    lineHeight = 19.sp,
                                    fontWeight = FontWeight.Normal,
                                    modifier = Modifier.weight(1f, fill = false),
                                )
                                val actionLabel = data.visuals.actionLabel
                                if (!actionLabel.isNullOrBlank()) {
                                    Spacer(Modifier.width(12.dp))
                                    Text(
                                        text = actionLabel,
                                        color = SylvieColors.brand300,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable(role = Role.Button) { data.performAction() }
                                            .padding(horizontal = 6.dp, vertical = 4.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showLogoutConfirm) {
        ConfirmDialog(
            title = "退出登录",
            message = "确定退出当前账号吗？购物车与订单记录仍会保留在账号中。",
            confirmText = "退出登录",
            destructive = true,
            onConfirm = {
                showLogoutConfirm = false
                scope.launch {
                    accountRepository.logout()
                    messenger.show("已退出登录")
                    navigator.resetToRoots(AppTab.MINE)
                }
            },
            onDismiss = { showLogoutConfirm = false },
        )
    }
}

@Composable
private fun AppDestinationHost(destination: AppDestination) {
    when (destination) {
        HomeDestination -> HomeScreen()
        is CategoryDestination -> CategoryScreen(initialCategoryId = destination.initialCategoryId)
        CartDestination -> CartScreen()
        MineDestination -> MineScreen()

        is LoginDestination -> LoginScreen()
        ProfileDestination -> ProfileScreen()
        AddressListDestination -> AddressListScreen()
        is AddressEditDestination -> AddressEditScreen(addressId = destination.addressId)
        PointsDestination -> PointsScreen()
        FavoritesDestination -> FavoritesScreen()
        FootprintsDestination -> FootprintsScreen()
        MessageListDestination -> MessageListScreen()
        SecurityDestination -> SecurityScreen()
        MyCouponsDestination -> MyCouponsScreen()

        is ProductDestination -> ProductDetailScreen(productId = destination.id)
        is ProductListDestination -> ProductListScreen(
            keyword = destination.keyword,
            categoryId = destination.categoryId,
            brandId = destination.brandId,
            title = destination.title,
            sort = destination.sort,
        )
        is SearchDestination -> SearchScreen(initialKeyword = destination.initialKeyword)
        is ProductReviewsDestination -> ProductReviewsScreen(productId = destination.productId)
        is ProductQuestionsDestination -> ProductQuestionsScreen(productId = destination.productId)

        is CheckoutDestination -> CheckoutScreen(
            cartItemIds = destination.cartItemIds,
            skuId = destination.skuId,
            quantity = destination.quantity,
            entryId = destination.entryId,
        )
        is PayDestination -> PayScreen(orderNo = destination.orderNo)
        is OrderListDestination -> OrderListScreen(initialStatus = destination.initialStatus)
        is OrderDetailDestination -> OrderDetailScreen(orderNo = destination.orderNo)
        is AfterSaleListDestination -> AfterSaleListScreen(initialStatus = destination.initialStatus)
        is AfterSaleApplyDestination -> AfterSaleApplyScreen(
            orderNo = destination.orderNo,
            orderItemId = destination.orderItemId,
        )
        is AfterSaleDetailDestination -> AfterSaleDetailScreen(afterSaleNo = destination.afterSaleNo)
        is ReviewCreateDestination -> ReviewCreateScreen(
            orderNo = destination.orderNo,
            orderItemId = destination.orderItemId,
        )

        CouponCenterDestination -> CouponCenterScreen()
        ActivitiesDestination -> ActivitiesScreen()
        is ActivityDetailDestination -> ActivityDetailScreen(activityId = destination.id)

        AnnouncementsDestination -> AnnouncementsScreen()
        is AnnouncementDetailDestination -> AnnouncementDetailScreen(announcementId = destination.id)
        HelpDestination -> HelpScreen()
        is HelpArticleDestination -> HelpArticleScreen(articleId = destination.id)
        is TopicDestination -> TopicScreen(code = destination.code)
        is ServiceDestination -> ServiceScreen(orderNo = destination.orderNo)
        is TicketDetailDestination -> TicketDetailScreen(ticketNo = destination.ticketNo)

        SettingsDestination -> SettingsScreen()
    }
}
