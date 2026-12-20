package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalSylvieDimens
import com.sylvie.shop.client.ui.theme.SylvieColors

/** 底部 Tab 图标映射（Android / 窄窗口）。 */
fun tabIcon(tab: AppTab): ImageVector = when (tab) {
    AppTab.HOME -> Icons.Default.Home
    AppTab.CATEGORY -> SylvieIcons.Category
    AppTab.CART -> Icons.Default.ShoppingCart
    AppTab.MINE -> Icons.Default.Person
}

fun tabLabel(tab: AppTab): String = when (tab) {
    AppTab.HOME -> "首页"
    AppTab.CATEGORY -> "分类"
    AppTab.CART -> "购物车"
    AppTab.MINE -> "我的"
}

@Composable
fun SylvieBottomBar(
    selectedTab: AppTab,
    cartCount: Int,
    onSelect: (AppTab) -> Unit,
    modifier: Modifier = Modifier,
) {
    val dimens = LocalSylvieDimens.current
    Surface(color = SylvieColors.surface, modifier = modifier.fillMaxWidth()) {
        Column {
            SylvieDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .height(dimens.bottomBarHeight),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AppTab.entries.forEach { tab ->
                    val selected = tab == selectedTab
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(dimens.bottomBarHeight)
                            .clickable(role = Role.Tab) { onSelect(tab) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Box {
                                Icon(
                                    imageVector = tabIcon(tab),
                                    contentDescription = tabLabel(tab),
                                    tint = if (selected) SylvieColors.brand500 else SylvieColors.textMuted,
                                    modifier = Modifier.size(22.dp),
                                )
                                if (tab == AppTab.CART && cartCount > 0) {
                                    Box(modifier = Modifier.align(Alignment.TopEnd).padding(start = 12.dp)) {
                                        SylvieBadge(cartCount)
                                    }
                                }
                            }
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = tabLabel(tab),
                                fontSize = 11.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                color = if (selected) SylvieColors.brand600 else SylvieColors.textMuted,
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * 桌面端顶部导航：
 * 品牌标识 + 主导航 + 搜索框 + 订单/购物车/账号/设置入口。
 * 区别于移动端：使用持久顶栏而非底部 Tab；悬停高亮；账号使用下拉菜单。
 */
@Composable
fun SylvieDesktopTopBar(
    selectedTab: AppTab?,
    cartCount: Int,
    isAuthenticated: Boolean,
    memberName: String?,
    avatarUrl: String?,
    onNavigateTab: (AppTab) -> Unit,
    onBrandClick: () -> Unit,
    onSearchSubmit: (String) -> Unit,
    onOpenOrders: () -> Unit,
    onOpenLogin: () -> Unit,
    onOpenProfile: () -> Unit,
    onOpenSettings: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val dimens = LocalSylvieDimens.current
    var searchText by remember { mutableStateOf("") }
    var accountMenuOpen by remember { mutableStateOf(false) }

    Surface(color = SylvieColors.surface, shadowElevation = 1.dp, modifier = modifier.fillMaxWidth()) {
        Column {
            // 顶栏内容与页面主体（1200dp 居中容器）对齐；背景仍铺满整窗
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Row(
                modifier = Modifier
                    .widthIn(max = dimens.maxContentWidth)
                    .fillMaxWidth()
                    .height(dimens.desktopTopBarHeight)
                    .padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                // 品牌
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(role = Role.Button, onClick = onBrandClick)
                        .pointerHoverIcon(PointerIcon.Hand)
                        .padding(horizontal = 4.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(SylvieColors.brand500),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text("S", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(8.dp))
                    Text("Sylvie", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
                    Text("·商城", fontSize = 14.sp, color = SylvieColors.textSecondary, modifier = Modifier.padding(start = 2.dp))
                }

                // 主导航
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                    AppTab.entries.forEach { tab ->
                        val selected = tab == selectedTab
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(if (selected) SylvieColors.brand50 else Color.Transparent)
                                .clickable(role = Role.Tab) { onNavigateTab(tab) }
                                .pointerHoverIcon(PointerIcon.Hand)
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = tabLabel(tab),
                                fontSize = 14.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                color = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
                            )
                            if (tab == AppTab.CART && cartCount > 0) {
                                Spacer(Modifier.width(4.dp))
                                SylvieBadge(cartCount)
                            }
                        }
                    }
                }

                // 搜索框（在剩余空间内居中，限制最大宽度）
                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    SylvieSearchBar(
                        value = searchText,
                        onValueChange = { searchText = it },
                        placeholder = "搜索商品 / 品牌 / 类目",
                        onSearch = { keyword ->
                            val trimmed = keyword.trim()
                            searchText = ""
                            onSearchSubmit(trimmed)
                        },
                        onClear = { searchText = "" },
                        modifier = Modifier.widthIn(max = 460.dp),
                    )
                }

                // 订单
                SylvieIconButton(
                    icon = SylvieIcons.Order,
                    contentDescription = "我的订单",
                    onClick = onOpenOrders,
                    tint = SylvieColors.ink700,
                )

                // 购物车
                SylvieIconButton(
                    icon = Icons.Default.ShoppingCart,
                    contentDescription = "购物车",
                    onClick = { onNavigateTab(AppTab.CART) },
                    tint = SylvieColors.ink700,
                    badgeCount = cartCount,
                )

                // 账号
                Box {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .border(1.dp, SylvieColors.border, RoundedCornerShape(999.dp))
                            .clickable(role = Role.Button) {
                                if (isAuthenticated) accountMenuOpen = true else onOpenLogin()
                            }
                            .pointerHoverIcon(PointerIcon.Hand)
                            .padding(start = 4.dp, end = 10.dp, top = 4.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SylvieAvatar(url = avatarUrl, name = memberName, size = 28.dp)
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (isAuthenticated) (memberName?.takeIf { it.isNotBlank() } ?: "会员") else "登录 / 注册",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = SylvieColors.text,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.widthIn(max = 96.dp),
                        )
                    }
                    DropdownMenu(
                        expanded = accountMenuOpen,
                        onDismissRequest = { accountMenuOpen = false },
                        shape = RoundedCornerShape(12.dp),
                        containerColor = SylvieColors.surface,
                    ) {
                        DropdownMenuItem(text = { Text("个人中心") }, onClick = { accountMenuOpen = false; onOpenProfile() })
                        DropdownMenuItem(text = { Text("我的订单") }, onClick = { accountMenuOpen = false; onOpenOrders() })
                        DropdownMenuItem(text = { Text("账户与设置") }, onClick = { accountMenuOpen = false; onOpenSettings() })
                        DropdownMenuItem(
                            text = { Text("退出登录", color = SylvieColors.danger600) },
                            onClick = { accountMenuOpen = false; onLogout() },
                        )
                    }
                }

                SylvieIconButton(
                    icon = Icons.Default.Settings,
                    contentDescription = "设置",
                    onClick = onOpenSettings,
                    tint = SylvieColors.ink600,
                )
            }
            }
            SylvieDivider()
        }
    }
}

/** 桌面端二级页返回条（在顶部导航下方展示当前页标题与返回）。 */
@Composable
fun DesktopBreadcrumbBar(
    title: String,
    onBack: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    actions: @Composable () -> Unit = {},
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(role = Role.Button, onClick = onBack)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Default.ArrowBack, contentDescription = "返回", tint = SylvieColors.textSecondary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("返回", fontSize = 13.sp, color = SylvieColors.textSecondary)
            }
            Spacer(Modifier.width(8.dp))
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
            }
        }
        actions()
    }
}

/**
 * 页面标题栏自适应封装：
 * - 手机/平板：白色 TopBar（带返回箭头）；
 * - 桌面：内容区内返回条（顶部导航常驻），标题更大更轻。
 */
@Composable
fun SylviePageTopBar(
    title: String,
    onBack: (() -> Unit)? = null,
    subtitle: String? = null,
    actions: @Composable () -> Unit = {},
) {
    if (LocalLayoutMode.current == LayoutMode.Expanded) {
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                modifier = Modifier
                    .widthIn(max = LocalSylvieDimens.current.maxContentWidth)
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp),
            ) {
                DesktopBreadcrumbBar(title = title, onBack = onBack, subtitle = subtitle, actions = actions)
            }
        }
    } else {
        SylvieTopBar(title = title, onBack = onBack, subtitle = subtitle, actions = { actions() })
    }
}
