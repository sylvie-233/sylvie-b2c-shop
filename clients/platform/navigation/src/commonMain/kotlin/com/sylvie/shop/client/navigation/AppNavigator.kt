package com.sylvie.shop.client.navigation

import com.sylvie.shop.client.runtime.copyTextToClipboard
import com.sylvie.shop.client.runtime.openExternalUrl
import com.sylvie.shop.client.session.SessionManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class LinkOpenResult { HANDLED, COPIED, IGNORED }

/**
 * 双端共享导航器：
 * - 每个 Tab 维护独立返回栈，切换 Tab 保留栈；再次点击当前 Tab 回到根页面；
 * - Android 系统返回与桌面 Alt+← 都调用 [pop]；根页面再返回返回 false 交给系统退出/桌面忽略；
 * - 登录拦截：跳转 requiresAuth 页面时若未登录，自动压入 LoginDestination(redirect=目标页)；
 * - 链接分发：轮播/金刚区/专题的 linkType 统一在此解析（0 无 / 1 商品 / 2 类目 / 3 专题 / 4 外链）。
 */
interface AppNavigator {
    val current: StateFlow<AppDestination>
    val currentTab: StateFlow<AppTab>
    val stack: StateFlow<List<AppDestination>>
    val canGoBack: StateFlow<Boolean>

    fun navigate(destination: AppDestination)
    fun replace(destination: AppDestination)
    fun pop(): Boolean
    fun switchTab(tab: AppTab)
    fun resetToTab(tab: AppTab)
    fun completeLogin()
    fun openLink(linkType: Int, linkValue: String): LinkOpenResult
}

class DefaultAppNavigator(
    private val sessionManager: SessionManager,
) : AppNavigator {
    private var activeTab: AppTab = AppTab.HOME
    private val tabStacks: MutableMap<AppTab, MutableList<AppDestination>> = AppTab.entries.associateWith { tab ->
        mutableListOf(tab.rootDestination())
    }.toMutableMap()

    private val _current = MutableStateFlow<AppDestination>(HomeDestination)
    override val current: StateFlow<AppDestination> = _current.asStateFlow()

    private val _currentTab = MutableStateFlow(AppTab.HOME)
    override val currentTab: StateFlow<AppTab> = _currentTab.asStateFlow()

    private val _stack = MutableStateFlow<List<AppDestination>>(listOf(HomeDestination))
    override val stack: StateFlow<List<AppDestination>> = _stack.asStateFlow()

    private val _canGoBack = MutableStateFlow(false)
    override val canGoBack: StateFlow<Boolean> = _canGoBack.asStateFlow()

    override fun navigate(destination: AppDestination) {
        val targetTab = destination.tab
        if (targetTab != null) {
            if (targetTab == activeTab) {
                // 再次导航到当前 Tab 的根页面：回到栈底（保留焦点参数时替换根）
                if (destination == targetTab.rootDestination()) {
                    val currentStack = tabStacks.getValue(targetTab)
                    if (currentStack.size > 1) {
                        val root = currentStack.first()
                        currentStack.clear()
                        currentStack.add(root)
                        publish()
                    }
                    return
                }
            }
            activeTab = targetTab
            val stack = tabStacks.getValue(targetTab)
            stack.clear()
            stack.add(destination)
            publish()
            return
        }

        val stack = tabStacks.getValue(activeTab)
        val guarded = guardAuth(destination, stack)
        stack.add(guarded)
        publish()
    }

    override fun replace(destination: AppDestination) {
        val targetTab = destination.tab
        if (targetTab != null) {
            activeTab = targetTab
            val stack = tabStacks.getValue(targetTab)
            stack.clear()
            stack.add(destination)
            publish()
            return
        }
        val stack = tabStacks.getValue(activeTab)
        val guarded = guardAuth(destination, stack, replacing = true)
        if (stack.isEmpty()) stack.add(guarded) else stack[stack.lastIndex] = guarded
        publish()
    }

    override fun pop(): Boolean {
        val stack = tabStacks.getValue(activeTab)
        if (stack.size > 1) {
            stack.removeAt(stack.lastIndex)
            publish()
            return true
        }
        if (activeTab != AppTab.HOME) {
            switchTab(AppTab.HOME)
            return true
        }
        return false
    }

    override fun switchTab(tab: AppTab) {
        if (tab == activeTab) {
            val stack = tabStacks.getValue(tab)
            if (stack.size > 1) {
                val root = stack.first()
                stack.clear()
                stack.add(root)
                publish()
            }
            return
        }
        activeTab = tab
        publish()
    }

    override fun resetToTab(tab: AppTab) {
        activeTab = tab
        val stack = tabStacks.getValue(tab)
        stack.clear()
        stack.add(tab.rootDestination())
        publish()
    }

    override fun completeLogin() {
        val stack = tabStacks.getValue(activeTab)
        val top = stack.lastOrNull()
        if (top !is LoginDestination) return
        val redirect = top.redirect
        if (redirect != null) {
            val redirectTab = redirect.tab
            if (redirectTab != null) {
                activeTab = redirectTab
                val targetStack = tabStacks.getValue(redirectTab)
                targetStack.clear()
                targetStack.add(redirect)
            } else {
                stack[stack.lastIndex] = redirect
            }
            publish()
            return
        }
        if (stack.size > 1) {
            stack.removeAt(stack.lastIndex)
        } else {
            resetToTab(AppTab.MINE)
            return
        }
        publish()
    }

    override fun openLink(linkType: Int, linkValue: String): LinkOpenResult {
        val value = linkValue.trim()
        if (value.isEmpty()) return LinkOpenResult.IGNORED
        return when (linkType) {
            0 -> LinkOpenResult.IGNORED
            1 -> {
                val id = value.toLongOrNull() ?: return LinkOpenResult.IGNORED
                navigate(ProductDestination(id))
                LinkOpenResult.HANDLED
            }
            2 -> {
                val id = value.toLongOrNull() ?: return LinkOpenResult.IGNORED
                navigate(CategoryDestination(initialCategoryId = id))
                LinkOpenResult.HANDLED
            }
            3 -> {
                navigate(TopicDestination(value))
                LinkOpenResult.HANDLED
            }
            4 -> {
                if (openExternalUrl(value)) {
                    LinkOpenResult.HANDLED
                } else if (copyTextToClipboard(value)) {
                    LinkOpenResult.COPIED
                } else {
                    LinkOpenResult.IGNORED
                }
            }
            else -> LinkOpenResult.IGNORED
        }
    }

    private fun guardAuth(
        destination: AppDestination,
        stack: MutableList<AppDestination>,
        replacing: Boolean = false,
    ): AppDestination {
        if (!destination.requiresAuth || sessionManager.isAuthenticated()) return destination
        if (destination is LoginDestination) return destination
        // 避免连续压入多个登录页
        if (stack.lastOrNull() is LoginDestination) return stack.last()
        return LoginDestination(redirect = destination)
    }

    private fun publish() {
        val stack = tabStacks.getValue(activeTab).toList()
        _stack.value = stack
        _currentTab.value = activeTab
        _current.value = stack.lastOrNull() ?: activeTab.rootDestination()
        _canGoBack.value = stack.size > 1 || activeTab != AppTab.HOME
    }
}
