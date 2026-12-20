package com.sylvie.shop.client.cart.data

import com.sylvie.shop.client.cart.api.CartAddInput
import com.sylvie.shop.client.cart.api.CartAddOutcome
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.cart.api.CartMergeOutcome
import com.sylvie.shop.client.cart.domain.CartLineUi
import com.sylvie.shop.client.cart.domain.GuestCartItem
import com.sylvie.shop.client.cart.domain.CartMapper
import com.sylvie.shop.client.cart.domain.CartScreenData
import com.sylvie.shop.client.contract.model.AddCartItemRequest
import com.sylvie.shop.client.contract.model.CartCountDto
import com.sylvie.shop.client.contract.model.CartView
import com.sylvie.shop.client.contract.model.ClearCartRequest
import com.sylvie.shop.client.contract.model.MergeCartItem
import com.sylvie.shop.client.contract.model.MergeCartRequest
import com.sylvie.shop.client.contract.model.MergeCartResult
import com.sylvie.shop.client.contract.model.RemoveCartItemsRequest
import com.sylvie.shop.client.contract.model.SelectAllRequest
import com.sylvie.shop.client.contract.model.UpdateCartItemRequest
import com.sylvie.shop.client.core.concurrent.AppDispatchers
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.core.result.getOrThrow
import com.sylvie.shop.client.network.ApiClient
import com.sylvie.shop.client.session.SessionManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/**
 * 购物车仓库：统一处理登录态（服务端购物车）与游客态（本地购物车）两套数据源，
 * 并提供登录合并、角标同步与撤销删除等能力。
 */
class CartRepository(
    private val apiClient: ApiClient,
    private val sessionManager: SessionManager,
    private val guestCartStore: GuestCartStore,
    private val dispatchers: AppDispatchers,
) : CartFacade {
    private val guestMutex = Mutex()

    /** 合并游客购物车的串行锁：覆盖“读取本地车 -> 调用合并接口 -> 清理已合并项”整个临界区，防止并发双倍累加。 */
    private val mergeMutex = Mutex()

    private val _count = MutableStateFlow(runCatching { guestCartStore.totalQuantity() }.getOrDefault(0))
    override val count: StateFlow<Int> = _count.asStateFlow()

    // ---------- 查询 ----------

    suspend fun loadCartData(): AppResult<CartScreenData> = appCatching {
        if (!sessionManager.isAuthenticated()) {
            val items = withContext(dispatchers.io) { guestCartStore.load() }
            val data = CartMapper.fromGuest(items)
            _count.value = data.totalQuantity
            data
        } else {
            // 登录态进入购物车：若本地仍有游客车商品，先静默合并（失败不阻塞展示服务端购物车）
            val guestItems = withContext(dispatchers.io) { guestCartStore.load() }
            if (guestItems.isNotEmpty()) {
                try {
                    mergeGuestInternal()
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Throwable) {
                    // 合并失败保留本地游客车，重新进入或登录时再次尝试
                }
            }
            val view: CartView = apiClient.get(PATH_CART)
            applyServer(view)
        }
    }

    // ---------- 购物车门面（供 catalog / checkout / shell 使用） ----------

    override suspend fun addItem(input: CartAddInput): AppResult<CartAddOutcome> = appCatching {
        if (sessionManager.isAuthenticated()) {
            val view: CartView = apiClient.post(
                path = PATH_CART_ITEMS,
                body = AddCartItemRequest(skuId = input.skuId, quantity = input.quantity),
            )
            _count.value = view.summary.totalQuantity
            CartAddOutcome(totalCount = view.summary.totalQuantity, message = "已加入购物车")
        } else {
            val items = withContext(dispatchers.io) {
                guestMutex.withLock { guestCartStore.upsert(input) }
            }
            val total = items.sumOf { it.quantity }
            _count.value = total
            CartAddOutcome(totalCount = total, message = "已加入购物车")
        }
    }

    override suspend fun refreshCount(): AppResult<Int> = appCatching {
        val value = if (sessionManager.isAuthenticated()) {
            val dto: CartCountDto = apiClient.get(PATH_CART_COUNT)
            dto.count
        } else {
            withContext(dispatchers.io) { guestCartStore.totalQuantity() }
        }
        _count.value = value
        value
    }

    override suspend fun mergeGuestCart(): AppResult<CartMergeOutcome> = appCatching {
        mergeGuestInternal()
    }

    override suspend fun syncWithSession() {
        if (sessionManager.isAuthenticated()) {
            try {
                mergeGuestInternal()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Throwable) {
                // 静默失败：角标仍从服务端刷新
            }
            refreshCount()
        } else {
            _count.value = runCatching { withContext(dispatchers.io) { guestCartStore.totalQuantity() } }.getOrDefault(0)
        }
    }

    private suspend fun mergeGuestInternal(): CartMergeOutcome = mergeMutex.withLock {
        if (!sessionManager.isAuthenticated()) return@withLock CartMergeOutcome(mergedCount = 0)
        // 在串行临界区内重新读取游客车：并发调用方会在前一次清空后读到空列表，避免重复合并导致数量翻倍
        val guestItems = withContext(dispatchers.io) { guestMutex.withLock { guestCartStore.load() } }
        if (guestItems.isEmpty()) return@withLock CartMergeOutcome(mergedCount = 0)
        val request = MergeCartRequest(items = guestItems.map { MergeCartItem(skuId = it.skuId, quantity = it.quantity) })
        val result: MergeCartResult = apiClient.post(PATH_CART_MERGE, request)

        // 仅移除服务端实际接收的游客项；因下架/售罄/限购/购物车已满被跳过的商品保留在本地游客车中，避免静默丢失
        val skippedSkuIds = result.skipped.map { it.skuId }.toSet()
        val mergedSkuIds = guestItems.map { it.skuId }.filterNot { it in skippedSkuIds }
        withContext(dispatchers.io) {
            guestMutex.withLock {
                if (skippedSkuIds.isEmpty()) {
                    guestCartStore.clear()
                } else {
                    guestCartStore.remove(mergedSkuIds)
                }
            }
        }

        // 合并接口默认把商品置为选中；恢复游客车中原本未勾选商品的状态，保证游客结算时只结算已选商品
        val unselectedSkuIds = guestItems.filter { !it.selected }.map { it.skuId }.toSet()
        var view = result.cart
        if (unselectedSkuIds.isNotEmpty()) {
            val toDeselect = view.items.filter { it.skuId in unselectedSkuIds && it.selected }
            for (item in toDeselect) {
                view = apiClient.put(
                    path = "$PATH_CART_ITEMS/${item.id}",
                    body = UpdateCartItemRequest(selected = false),
                )
            }
        }
        applyServer(view)

        CartMergeOutcome(
            mergedCount = result.mergedCount,
            skippedCount = result.skipped.size,
            skippedReasons = result.skipped.map { it.reason }.filter { it.isNotBlank() }.distinct(),
        )
    }

    // ---------- 购物车页操作（登录态走服务端、游客态走本地） ----------

    suspend fun toggleSelected(lineKey: String, selected: Boolean): AppResult<CartScreenData> = appCatching {
        if (!sessionManager.isAuthenticated()) {
            val skuId = guestSkuId(lineKey)
            mutateGuest { it.setSelected(skuId, selected) }
        } else {
            val serverId = requireServerId(lineKey)
            val view: CartView = apiClient.put(
                path = "$PATH_CART_ITEMS/$serverId",
                body = UpdateCartItemRequest(selected = selected),
            )
            applyServer(view)
        }
    }

    suspend fun selectAll(selected: Boolean): AppResult<CartScreenData> = appCatching {
        if (!sessionManager.isAuthenticated()) {
            mutateGuest { it.selectAll(selected) }
        } else {
            val view: CartView = apiClient.post(PATH_CART_SELECT_ALL, SelectAllRequest(selected = selected))
            applyServer(view)
        }
    }

    suspend fun updateQuantity(lineKey: String, quantity: Int): AppResult<CartScreenData> = appCatching {
        if (!sessionManager.isAuthenticated()) {
            val skuId = guestSkuId(lineKey)
            mutateGuest { it.updateQuantity(skuId, quantity) }
        } else {
            val serverId = requireServerId(lineKey)
            val view: CartView = apiClient.put(
                path = "$PATH_CART_ITEMS/$serverId",
                body = UpdateCartItemRequest(quantity = quantity),
            )
            applyServer(view)
        }
    }

    suspend fun removeLines(lines: List<CartLineUi>): AppResult<CartScreenData> = appCatching {
        if (lines.isEmpty()) return@appCatching loadCartData().getOrThrow()
        if (!sessionManager.isAuthenticated()) {
            val skuIds = lines.map { guestSkuId(it.key) }
            mutateGuest { it.remove(skuIds) }
        } else {
            val ids = lines.mapNotNull { it.serverId }
            if (ids.isEmpty()) return@appCatching loadCartData().getOrThrow()
            val view: CartView = if (ids.size == 1) {
                apiClient.delete("$PATH_CART_ITEMS/${ids.first()}")
            } else {
                apiClient.post(PATH_CART_REMOVE, RemoveCartItemsRequest(ids = ids))
            }
            applyServer(view)
        }
    }

    /** 清空（[onlyInvalid]=true 仅清理失效商品）。 */
    suspend fun clearCart(onlyInvalid: Boolean): AppResult<CartScreenData> = appCatching {
        if (!sessionManager.isAuthenticated()) {
            if (onlyInvalid) mutateGuest { it.load() } else mutateGuest { it.clear() }
        } else {
            val view: CartView = apiClient.post(PATH_CART_CLEAR, ClearCartRequest(onlyInvalid = onlyInvalid))
            applyServer(view)
        }
    }

    /** 撤销删除：游客写回本地；登录态逐项重新加入服务端后重新拉取。 */
    suspend fun restoreLines(lines: List<CartLineUi>): AppResult<CartScreenData> = appCatching {
        if (lines.isEmpty()) return@appCatching loadCartData().getOrThrow()
        if (!sessionManager.isAuthenticated()) {
            mutateGuest { store -> store.restore(lines.map { it.toGuestItem() }) }
        } else {
            lines.forEach { line ->
                apiClient.post<CartView, AddCartItemRequest>(
                    path = PATH_CART_ITEMS,
                    body = AddCartItemRequest(skuId = line.skuId, quantity = line.quantity),
                )
            }
            val view: CartView = apiClient.get(PATH_CART)
            applyServer(view)
        }
    }

    private fun CartLineUi.toGuestItem(): GuestCartItem = GuestCartItem(
        skuId = skuId,
        productId = productId,
        productName = productName,
        skuName = skuName,
        specValues = specValues,
        imageUrl = imageUrl,
        price = price,
        originalPrice = originalPrice,
        quantity = quantity,
        selected = true,
    )

    private suspend fun mutateGuest(block: (GuestCartStore) -> List<GuestCartItem>): CartScreenData =
        withContext(dispatchers.io) {
            guestMutex.withLock {
                val items = block(guestCartStore)
                _count.value = items.sumOf { it.quantity }
                CartMapper.fromGuest(items)
            }
        }

    private fun applyServer(view: CartView): CartScreenData {
        _count.value = view.summary.totalQuantity
        return CartMapper.fromServer(view)
    }

    private fun guestSkuId(lineKey: String): Long =
        lineKey.removePrefix("g:").toLongOrNull() ?: error("非法游客购物车行标识: $lineKey")

    private fun requireServerId(lineKey: String): Long =
        lineKey.removePrefix("s:").toLongOrNull() ?: error("非法服务端购物车行标识: $lineKey")

    private companion object {
        const val PATH_CART = "/api/portal/cart"
        const val PATH_CART_COUNT = "/api/portal/cart/count"
        const val PATH_CART_ITEMS = "/api/portal/cart/items"
        const val PATH_CART_SELECT_ALL = "/api/portal/cart/select-all"
        const val PATH_CART_REMOVE = "/api/portal/cart/remove"
        const val PATH_CART_CLEAR = "/api/portal/cart/clear"
        const val PATH_CART_MERGE = "/api/portal/cart/merge"
    }
}
