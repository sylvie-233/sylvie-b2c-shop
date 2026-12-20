package com.sylvie.shop.client.account.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.account.domain.displayName
import com.sylvie.shop.client.account.domain.maskedMobileOrRaw
import com.sylvie.shop.client.navigation.ActivitiesDestination
import com.sylvie.shop.client.navigation.AddressListDestination
import com.sylvie.shop.client.navigation.AnnouncementsDestination
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.CouponCenterDestination
import com.sylvie.shop.client.navigation.FavoritesDestination
import com.sylvie.shop.client.navigation.FootprintsDestination
import com.sylvie.shop.client.navigation.HelpDestination
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.navigation.MessageListDestination
import com.sylvie.shop.client.navigation.MyCouponsDestination
import com.sylvie.shop.client.navigation.OrderListDestination
import com.sylvie.shop.client.navigation.PointsDestination
import com.sylvie.shop.client.navigation.SecurityDestination
import com.sylvie.shop.client.navigation.ServiceDestination
import com.sylvie.shop.client.navigation.SettingsDestination
import com.sylvie.shop.client.session.SessionState
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.ConfirmDialog
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.SylvieAvatar
import com.sylvie.shop.client.ui.components.SylvieBadge
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieIconButton
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun MineScreen() {
    val viewModel: MineViewModel = koinViewModel()
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    var showLogoutConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is MineEvent.ShowMessage -> messenger.show(event.message)
                MineEvent.LoggedOut -> navigator.resetToRoots(AppTab.MINE)
            }
        }
    }

    val authenticated = state.session is SessionState.Authenticated
    val member = (state.session as? SessionState.Authenticated)?.member
    val summary = state.summary
    val listState = rememberLazyListState()
    // 退出登录后回到页首，展示未登录状态与登录入口，而不是停留在底部工具区
    LaunchedEffect(authenticated) {
        if (!authenticated) listState.scrollToItem(0)
    }

    Box(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            state = listState,
            modifier = Modifier
                .widthIn(max = 960.dp)
                .fillMaxWidth()
                .fillMaxSize()
                .statusBarsPadding(),
            contentPadding = PaddingValues(
                start = if (expanded) 20.dp else 12.dp,
                end = if (expanded) 20.dp else 12.dp,
                top = if (expanded) 18.dp else 12.dp,
                bottom = 24.dp,
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(key = "header") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Brush.linearGradient(listOf(SylvieColors.brand600, SylvieColors.brand400)))
                        .padding(horizontal = 16.dp, vertical = 18.dp),
                ) {
                    if (authenticated && member != null) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            SylvieAvatar(url = member.avatarUrl, name = member.nickname, size = 58.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        member.displayName(),
                                        color = Color.White,
                                        fontSize = 18.sp,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(999.dp))
                                            .background(Color.White.copy(alpha = 0.22f))
                                            .padding(horizontal = 6.dp, vertical = 2.dp),
                                    ) {
                                        Text("Lv.${member.level}", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Medium)
                                    }
                                }
                                Text(
                                    member.maskedMobileOrRaw(),
                                    color = Color.White.copy(alpha = 0.86f),
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(top = 4.dp),
                                )
                                Text(
                                    "积分 ${member.pointsBalance} · 点击编辑资料",
                                    color = Color.White.copy(alpha = 0.86f),
                                    fontSize = 11.sp,
                                    modifier = Modifier
                                        .padding(top = 2.dp)
                                        .clickable(role = Role.Button) {
                                            navigator.navigate(com.sylvie.shop.client.navigation.ProfileDestination)
                                        }
                                        .pointerHoverIcon(PointerIcon.Hand),
                                )
                            }
                            SylvieIconButton(
                                icon = Icons.Default.Refresh,
                                contentDescription = "刷新",
                                onClick = { viewModel.refresh() },
                                tint = Color.White,
                            )
                        }
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(54.dp)
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(Color.White.copy(alpha = 0.22f)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(SylvieIcons.Service, contentDescription = null, tint = Color.White, modifier = Modifier.size(28.dp))
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("未登录", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                                Text("登录后同步购物车、订单与会员权益", color = Color.White.copy(alpha = 0.86f), fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                            }
                            Surface(
                                onClick = { navigator.navigate(LoginDestination()) },
                                shape = RoundedCornerShape(999.dp),
                                color = Color.White,
                                contentColor = SylvieColors.brand600,
                                modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
                            ) {
                                Text("登录 / 注册", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp))
                            }
                        }
                    }
                }
            }

            item(key = "orders") {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                        SectionHeader(
                            title = "我的订单",
                            actionText = "全部订单",
                            onAction = { navigator.navigate(OrderListDestination()) },
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            ORDER_SHORTCUTS.forEach { shortcut ->
                                val count = summary?.orderCounts?.countFor(shortcut.status) ?: 0
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(10.dp))
                                        .clickable(role = Role.Button) {
                                            navigator.navigate(OrderListDestination(shortcut.status))
                                        }
                                        .pointerHoverIcon(PointerIcon.Hand)
                                        .padding(vertical = 8.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                ) {
                                    Box {
                                        Box(
                                            modifier = Modifier
                                                .size(42.dp)
                                                .clip(RoundedCornerShape(14.dp))
                                                .background(SylvieColors.surfaceMuted),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(shortcut.icon, contentDescription = shortcut.label, tint = SylvieColors.ink700, modifier = Modifier.size(22.dp))
                                        }
                                        if (count > 0) {
                                            Box(modifier = Modifier.align(Alignment.TopEnd).padding(start = 10.dp)) {
                                                SylvieBadge(count)
                                            }
                                        }
                                    }
                                    Spacer(Modifier.height(5.dp))
                                    Text(shortcut.label, fontSize = 12.sp, color = SylvieColors.textSecondary)
                                }
                            }
                        }
                    }
                }
            }

            item(key = "assets") {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
                        ASSET_SHORTCUTS.forEachIndexed { index, asset ->
                            val value = when (asset.key) {
                                "points" -> if (authenticated) member?.pointsBalance?.toString() ?: "-" else "—"
                                "coupons" -> if (authenticated) summary?.availableCoupons?.toString() ?: "-" else "—"
                                "favorites" -> if (authenticated) summary?.favoritesCount?.toString() ?: "-" else "—"
                                else -> if (authenticated) summary?.footprintsCount?.toString() ?: "-" else "—"
                            }
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable(role = Role.Button) { navigator.navigate(asset.destination) }
                                    .pointerHoverIcon(PointerIcon.Hand)
                                    .padding(vertical = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    value,
                                    fontSize = 18.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (value == "—") SylvieColors.ink400 else SylvieColors.text,
                                )
                                Spacer(Modifier.height(3.dp))
                                Text(asset.label, fontSize = 12.sp, color = SylvieColors.textMuted)
                            }
                            if (index != ASSET_SHORTCUTS.lastIndex) {
                                Box(modifier = Modifier.width(1.dp).height(32.dp).align(Alignment.CenterVertically).background(SylvieColors.border))
                            }
                        }
                    }
                }
            }

            item(key = "tools") {
                SylvieCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        // 未登录时隐藏“退出登录”入口（其余入口由导航守卫引导先登录）
                        val visibleTools = remember(authenticated) {
                            TOOL_ITEMS.filter { tool -> tool.key != "logout" || authenticated }
                        }
                        visibleTools.forEachIndexed { index, tool ->
                            val badge = if (tool.key == "messages" && authenticated) summary?.unreadMessages ?: 0 else 0
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable(role = Role.Button) {
                                        when (tool.key) {
                                            "logout" -> showLogoutConfirm = true
                                            else -> navigator.navigate(tool.destination!!)
                                        }
                                    }
                                    .pointerHoverIcon(PointerIcon.Hand)
                                    .padding(horizontal = 14.dp, vertical = 13.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .clip(RoundedCornerShape(9.dp))
                                        .background(if (tool.key == "logout") SylvieColors.danger50 else SylvieColors.brand50),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        tool.icon,
                                        contentDescription = null,
                                        tint = if (tool.key == "logout") SylvieColors.danger600 else SylvieColors.brand600,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                                Spacer(Modifier.width(12.dp))
                                Text(tool.label, fontSize = 14.sp, color = if (tool.key == "logout") SylvieColors.danger600 else SylvieColors.text, modifier = Modifier.weight(1f))
                                if (badge > 0) {
                                    SylvieBadge(badge)
                                    Spacer(Modifier.width(6.dp))
                                }
                                if (tool.key != "logout") {
                                    Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
                                }
                            }
                            if (index != visibleTools.lastIndex) {
                                SylvieDivider(modifier = Modifier.padding(start = 46.dp))
                            }
                        }
                    }
                }
            }

            item(key = "footer") {
                Text(
                    "Sylvie 商城客户端 v1.0.0",
                    fontSize = 11.sp,
                    color = SylvieColors.ink400,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
            }
        }
    }

    if (showLogoutConfirm) {
        ConfirmDialog(
            title = "退出登录",
            message = "确定退出当前账号吗？购物车与订单记录仍会保留在账号中。",
            confirmText = "退出登录",
            destructive = true,
            loading = state.loggingOut,
            onConfirm = {
                showLogoutConfirm = false
                viewModel.logout()
            },
            onDismiss = { if (!state.loggingOut) showLogoutConfirm = false },
        )
    }
}

private data class OrderShortcut(val label: String, val status: Int, val icon: ImageVector)

private val ORDER_SHORTCUTS = listOf(
    OrderShortcut("待付款", 0, SylvieIcons.Wallet),
    OrderShortcut("待发货", 1, SylvieIcons.Package),
    OrderShortcut("待收货", 2, SylvieIcons.Truck),
    OrderShortcut("已完成", 3, Icons.Default.Check),
    OrderShortcut("售后", 5, SylvieIcons.Shield),
)

private data class AssetShortcut(val key: String, val label: String, val destination: com.sylvie.shop.client.navigation.AppDestination)

private val ASSET_SHORTCUTS = listOf(
    AssetShortcut("points", "积分", PointsDestination),
    AssetShortcut("coupons", "优惠券", MyCouponsDestination),
    AssetShortcut("favorites", "收藏", FavoritesDestination),
    AssetShortcut("footprints", "足迹", FootprintsDestination),
)

private data class ToolItem(val key: String, val label: String, val icon: ImageVector, val destination: com.sylvie.shop.client.navigation.AppDestination?)

private val TOOL_ITEMS = listOf(
    ToolItem("addresses", "收货地址", Icons.Default.LocationOn, AddressListDestination),
    ToolItem("messages", "消息中心", Icons.Default.Notifications, MessageListDestination),
    ToolItem("coupons", "领券中心", SylvieIcons.Ticket, CouponCenterDestination),
    ToolItem("activities", "限时活动", SylvieIcons.Flash, ActivitiesDestination),
    ToolItem("announcements", "商城公告", SylvieIcons.Megaphone, AnnouncementsDestination),
    ToolItem("help", "帮助中心", SylvieIcons.Help, HelpDestination),
    ToolItem("service", "客服中心", SylvieIcons.Service, ServiceDestination()),
    ToolItem("security", "账户安全", SylvieIcons.Shield, SecurityDestination),
    ToolItem("settings", "设置", Icons.Default.Settings, SettingsDestination),
    ToolItem("logout", "退出登录", SylvieIcons.Logout, null),
)
