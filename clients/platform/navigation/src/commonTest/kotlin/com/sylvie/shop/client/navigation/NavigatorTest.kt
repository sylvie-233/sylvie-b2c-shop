package com.sylvie.shop.client.navigation

import com.sylvie.shop.client.contract.model.LoginResponse
import com.sylvie.shop.client.contract.model.MemberProfileDto
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.storage.SecureStorage
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

private class FakeSecureStorage : SecureStorage {
    private val map = mutableMapOf<String, String>()
    override fun read(key: String): String? = map[key]
    override fun write(key: String, value: String) { map[key] = value }
    override fun remove(key: String) { map.remove(key) }
    override fun clear() = map.clear()
}

private fun sampleMember() = MemberProfileDto(
    id = 1L,
    mobile = "13800138000",
    maskedMobile = "138****8000",
    nickname = "演示用户",
    avatarUrl = "",
    gender = 0,
    status = 0,
    level = 1,
    pointsBalance = 500,
    registerSource = 0,
    createdAt = "2026-12-19T10:00:00+08:00",
)

private fun loginResponse() = LoginResponse(
    accessToken = "access",
    refreshToken = "refresh",
    expiresInSeconds = 1800,
    refreshExpiresAt = "2026-12-26T10:00:00+08:00",
    member = sampleMember(),
)

class NavigatorTest {
    @Test
    fun tabStacksAreIndependentAndBackFallsBackToHome() {
        val session = SessionManager(FakeSecureStorage())
        val navigator = DefaultAppNavigator(session)

        navigator.navigate(ProductDestination(9L))
        assertIs<ProductDestination>(navigator.current.value)
        assertTrue(navigator.canGoBack.value)

        navigator.switchTab(AppTab.CATEGORY)
        assertEquals(CategoryDestination(), navigator.current.value)
        assertEquals(1, navigator.stack.value.size)

        navigator.switchTab(AppTab.HOME)
        assertEquals(ProductDestination(9L), navigator.current.value)

        assertTrue(navigator.pop())
        assertEquals(HomeDestination, navigator.current.value)
        assertFalse(navigator.pop())
    }

    @Test
    fun authGuardRedirectsAndCompletesToPendingDestination() = runTest {
        val session = SessionManager(FakeSecureStorage())
        val navigator = DefaultAppNavigator(session)

        navigator.navigate(CheckoutDestination(skuId = 5L, quantity = 2))
        val login = assertIs<LoginDestination>(navigator.current.value)
        assertEquals(CheckoutDestination(skuId = 5L, quantity = 2), login.redirect)

        session.saveLogin(loginResponse())
        navigator.completeLogin()
        assertEquals(CheckoutDestination(skuId = 5L, quantity = 2), navigator.current.value)
        assertTrue(navigator.pop())
        assertEquals(HomeDestination, navigator.current.value)
    }

    @Test
    fun manualLoginReturnsToMineTab() = runTest {
        val session = SessionManager(FakeSecureStorage())
        val navigator = DefaultAppNavigator(session)
        navigator.switchTab(AppTab.MINE)
        navigator.navigate(LoginDestination())
        session.saveLogin(loginResponse())
        navigator.completeLogin()
        assertEquals(MineDestination, navigator.current.value)
    }

    @Test
    fun resetToRootsClearsEveryTabStack() = runTest {
        val session = SessionManager(FakeSecureStorage())
        session.saveLogin(loginResponse())
        val navigator = DefaultAppNavigator(session)

        navigator.navigate(OrderDetailDestination("SO1"))
        navigator.switchTab(AppTab.CATEGORY)
        navigator.navigate(ProductDestination(3L))
        navigator.switchTab(AppTab.CART)

        navigator.resetToRoots(AppTab.MINE)
        assertEquals(MineDestination, navigator.current.value)
        assertEquals(1, navigator.stack.value.size)

        navigator.switchTab(AppTab.HOME)
        assertEquals(HomeDestination, navigator.current.value)
        assertFalse(navigator.canGoBack.value)
        navigator.switchTab(AppTab.CATEGORY)
        assertEquals(CategoryDestination(), navigator.current.value)
        navigator.switchTab(AppTab.CART)
        assertEquals(CartDestination, navigator.current.value)
    }

    @Test
    fun guardedNavigationReplacesRedirectInPlaceWhenLoginIsOnTop() {
        val session = SessionManager(FakeSecureStorage())
        val navigator = DefaultAppNavigator(session)

        navigator.navigate(ProfileDestination)
        assertIs<LoginDestination>(navigator.current.value)
        navigator.navigate(FavoritesDestination)

        assertEquals(2, navigator.stack.value.size)
        val login = assertIs<LoginDestination>(navigator.current.value)
        assertEquals(FavoritesDestination, login.redirect)
    }

    @Test
    fun repeatedShortcutReturnsToExistingPageInsteadOfDuplicating() = runTest {
        val session = SessionManager(FakeSecureStorage())
        session.saveLogin(loginResponse())
        val navigator = DefaultAppNavigator(session)

        navigator.navigate(OrderListDestination())
        navigator.navigate(OrderListDestination())
        assertEquals(2, navigator.stack.value.size)

        navigator.navigate(OrderDetailDestination("SO1"))
        navigator.navigate(OrderListDestination())
        assertEquals(2, navigator.stack.value.size)
        assertEquals(OrderListDestination(), navigator.current.value)
    }

    @Test
    fun resetToTabDropsAbandonedLoginAndPayPages() = runTest {
        val session = SessionManager(FakeSecureStorage())
        session.saveLogin(loginResponse())
        val navigator = DefaultAppNavigator(session)

        navigator.switchTab(AppTab.MINE)
        navigator.navigate(PayDestination("SO1"))
        navigator.resetToTab(AppTab.HOME)
        navigator.switchTab(AppTab.MINE)
        assertEquals(MineDestination, navigator.current.value)

        navigator.resetToRoots(AppTab.MINE)
        navigator.navigate(LoginDestination())
        navigator.resetToTab(AppTab.HOME)
        navigator.switchTab(AppTab.MINE)
        assertEquals(MineDestination, navigator.current.value)
    }

    @Test
    fun linkTypesMapToDestinations() {
        val navigator = DefaultAppNavigator(SessionManager(FakeSecureStorage()))
        assertEquals(LinkOpenResult.HANDLED, navigator.openLink(1, "9"))
        assertEquals(ProductDestination(9L), navigator.current.value)

        assertEquals(LinkOpenResult.HANDLED, navigator.openLink(2, "3"))
        assertIs<CategoryDestination>(navigator.current.value)
        assertEquals(3L, (navigator.current.value as CategoryDestination).initialCategoryId)

        assertEquals(LinkOpenResult.HANDLED, navigator.openLink(3, "new-arrivals"))
        assertEquals(TopicDestination("new-arrivals"), navigator.current.value)

        assertEquals(LinkOpenResult.IGNORED, navigator.openLink(1, "abc"))
        assertEquals(LinkOpenResult.IGNORED, navigator.openLink(0, "x"))
    }
}
