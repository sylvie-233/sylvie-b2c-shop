import { ensureLogin } from '../../services/auth';
import {
  addCartItem,
  addGuestCartItem,
  applyCartView,
  clearCart,
  clearGuestCart,
  computeGuestSummary,
  deleteCartItem,
  fetchCart,
  getGuestCart,
  mapGuestToCartLine,
  mapServerToCartLine,
  mergeGuestCartIfNeeded,
  removeCartItems,
  removeGuestItems,
  setCartBadgeCount,
  syncCartBadge,
  toggleGuestSelectAll,
  toggleGuestSelected,
  updateCartItem,
  updateGuestQuantity,
  type CartLine,
  type GuestCartInput,
} from '../../services/cart';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../services/request';
import { isLoggedIn } from '../../services/session';
import type { CartSummaryDto, CartView } from '../../types/api';
import {
  centsToYuan,
  formatMoney,
  yuanToCents,
} from '../../utils/format';
import { goProduct, navigateTo, ROUTES } from '../../utils/navigate';
import { resolveMediaUrl } from '../../utils/url';

interface CartLineView extends CartLine {
  image: string;
  priceStrikeText: string;
}

interface TotalsView {
  totalQuantity: number;
  selectedCount: number;
  selectedLineCount: number;
  selectedAmount: string;
  allSelected: boolean;
  freeShippingReached: boolean;
  gapText: string;
  thresholdText: string;
  progress: number;
}

interface UndoPayload {
  isGuest: boolean;
  lines: CartLine[];
}

let undoTimer: ReturnType<typeof setTimeout> | null = null;
let undoPayload: UndoPayload | null = null;

function toLineView(line: CartLine): CartLineView {
  const priceCents = yuanToCents(line.price);
  const originCents = yuanToCents(line.originalPrice);
  return {
    ...line,
    image: resolveMediaUrl(line.imageUrl),
    priceStrikeText: originCents > priceCents && originCents > 0 ? formatMoney(line.originalPrice) : '',
  };
}

function buildTotals(
  lines: CartLineView[],
  serverSummary: CartSummaryDto | null,
): TotalsView {
  const valid = lines.filter((line) => line.valid);
  const selectedValid = valid.filter((line) => line.selected);
  const selectedCount = selectedValid.reduce((sum, line) => sum + line.quantity, 0);
  const selectedLineCount = selectedValid.length;

  let selectedCents = 0;
  for (const line of selectedValid) {
    selectedCents += Math.max(0, yuanToCents(line.price)) * line.quantity;
  }
  const selectedAmount =
    serverSummary?.selectedGoodsAmount ?? centsToYuan(selectedCents);
  const thresholdRaw = serverSummary?.freeShippingThreshold || '99.00';
  const thresholdCents = Math.max(0, yuanToCents(thresholdRaw));
  const serverGapCents =
    serverSummary && serverSummary.gapToFreeShipping !== undefined
      ? Math.max(0, yuanToCents(serverSummary.gapToFreeShipping))
      : Math.max(0, thresholdCents - selectedCents);
  const gapCents = Math.max(0, serverGapCents);
  const progress =
    thresholdCents > 0
      ? Math.min(100, Math.floor((Math.max(0, thresholdCents - gapCents) * 100) / thresholdCents))
      : 100;

  return {
    totalQuantity: serverSummary?.totalQuantity ?? lines.reduce((sum, line) => sum + line.quantity, 0),
    selectedCount,
    selectedLineCount,
    selectedAmount,
    allSelected: valid.length > 0 && valid.every((line) => line.selected),
    freeShippingReached: gapCents <= 0,
    gapText: formatMoney(centsToYuan(gapCents)),
    thresholdText: formatMoney(thresholdRaw),
    progress,
  };
}

function buildUndoInput(line: CartLine): GuestCartInput {
  return {
    skuId: line.skuId,
    productId: line.productId,
    productName: line.productName,
    skuName: line.skuName,
    specValues: line.specValues,
    imageUrl: line.imageUrl,
    price: line.price,
    originalPrice: line.originalPrice,
    quantity: line.quantity,
    selected: true,
  };
}

Page({
  data: {
    loggedIn: false,
    loading: true,
    error: '',
    lines: [] as CartLineView[],
    validLines: [] as CartLineView[],
    invalidLines: [] as CartLineView[],
    totals: {
      totalQuantity: 0,
      selectedCount: 0,
      selectedLineCount: 0,
      selectedAmount: '0.00',
      allSelected: false,
      freeShippingReached: false,
      gapText: '¥0.00',
      thresholdText: '¥99.00',
      progress: 0,
    } as TotalsView,
    manageMode: false,
    busy: false,
    undoVisible: false,
    undoCount: 0,
    pendingCheckout: false,
  },

  onLoad() {
    // 初始加载在 onShow 中统一处理，确保从登录/详情页返回时同步
  },

  onShow() {
    const logged = isLoggedIn();
    this.setData({ loggedIn: logged });
    void syncCartBadge();
    void this.loadCart().then(() => {
      this.maybeContinueCheckout();
    });
  },

  onHide() {
    this.clearUndo();
  },

  onUnload() {
    this.clearUndo();
  },

  onPullDownRefresh() {
    void this.loadCart().finally(() => wx.stopPullDownRefresh());
  },

  maybeContinueCheckout() {
    const app = getApp<IAppOption>();
    if (!app?.globalData?.pendingCheckout) return;
    if (!isLoggedIn()) return;
    app.globalData.pendingCheckout = false;
    const lines = this.data.validLines as CartLineView[];
    const selected = lines.filter((line) => line.selected && line.valid && line.itemId);
    if (selected.length > 0) {
      this.proceedCheckout(selected);
    }
  },

  async loadCart(showSkeleton = false) {
    const logged = isLoggedIn();
    if (!logged) {
      const lines = getGuestCart().map((item) => toLineView(mapGuestToCartLine(item)));
      this.applyLines(lines, null);
      this.setData({ loading: false, error: '' });
      return;
    }

    if (showSkeleton || this.data.loading) this.setData({ loading: true, error: '' });
    try {
      try {
        await mergeGuestCartIfNeeded();
      } catch (mergeError) {
        showToast(`购物车合并失败：${getErrorMessage(mergeError)}`);
      }
      const view = await fetchCart();
      this.applyServerView(view);
    } catch (error) {
      this.setData({
        loading: false,
        error: getErrorMessage(error),
      });
    }
  },

  applyLines(lines: CartLineView[], serverSummary: CartSummaryDto | null) {
    const validLines = lines.filter((line) => line.valid);
    const invalidLines = lines.filter((line) => !line.valid);
    const totals = buildTotals(lines, serverSummary);
    this.setData({
      lines,
      validLines,
      invalidLines,
      totals,
      loading: false,
      error: '',
    });
  },

  applyServerView(view: CartView, updateBadge = true) {
    const lines = (view.items ?? []).map((item) => toLineView(mapServerToCartLine(item)));
    applyCartView(view);
    if (!updateBadge) setCartBadgeCount(view.summary?.totalQuantity ?? 0);
    this.applyLines(lines, view.summary ?? null);
  },

  applyGuestLines() {
    const items = getGuestCart();
    const lines = items.map((item) => toLineView(mapGuestToCartLine(item)));
    const summary = computeGuestSummary(items);
    setCartBadgeCount(summary.totalQuantity);
    this.applyLines(lines, null);
  },

  findLine(key: string): CartLineView | null {
    const lines = this.data.lines as CartLineView[];
    return lines.find((line) => line.key === key) ?? null;
  },

  onRetry() {
    void this.loadCart(true);
  },

  onGoShopping() {
    wx.switchTab({ url: ROUTES.home });
  },

  onLoginTap() {
    ensureLogin();
  },

  onProductTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.productId ?? 0);
    if (id) goProduct(id);
  },

  onManageToggle() {
    this.setData({ manageMode: !this.data.manageMode });
  },

  async onToggleItem(e: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return;
    const key = String(e.currentTarget.dataset.key ?? '');
    const line = this.findLine(key);
    if (!line || !line.valid) return;
    const nextSelected = !line.selected;

    if (line.isGuest) {
      toggleGuestSelected(line.skuId, nextSelected);
      this.applyGuestLines();
      return;
    }

    if (line.itemId == null) return;
    this.setData({ busy: true });
    try {
      const view = await updateCartItem(line.itemId, { selected: nextSelected });
      this.applyServerView(view);
    } catch (error) {
      showError(error);
      void this.loadCart();
    } finally {
      this.setData({ busy: false });
    }
  },

  async onToggleAll() {
    if (this.data.busy) return;
    const lines = this.data.validLines as CartLineView[];
    if (!lines.length) return;
    const nextSelected = !this.data.totals.allSelected;

    if (!this.data.loggedIn) {
      toggleGuestSelectAll(nextSelected);
      this.applyGuestLines();
      return;
    }

    this.setData({ busy: true });
    try {
      const view = await request<CartView>('/api/portal/cart/select-all', {
        method: 'POST',
        data: { selected: nextSelected },
      });
      this.applyServerView(view);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ busy: false });
    }
  },

  async onQuantityChange(e: WechatMiniprogram.CustomEvent<{ value: number }>) {
    const key = String(e.currentTarget.dataset.key ?? '');
    const line = this.findLine(key);
    if (!line || this.data.busy) return;
    const nextQuantity = Number(e.detail?.value ?? line.quantity);
    if (!Number.isFinite(nextQuantity) || nextQuantity === line.quantity) return;
    const clamped = Math.min(Math.max(1, Math.trunc(nextQuantity)), Math.max(1, line.maxQuantity));

    if (line.isGuest) {
      updateGuestQuantity(line.skuId, clamped);
      this.applyGuestLines();
      return;
    }

    if (line.itemId == null) return;
    this.setData({ busy: true });
    try {
      const view = await updateCartItem(line.itemId, { quantity: clamped });
      this.applyServerView(view);
    } catch (error) {
      showError(error);
      void this.loadCart();
    } finally {
      this.setData({ busy: false });
    }
  },

  showUndo(payload: UndoPayload) {
    if (undoTimer) clearTimeout(undoTimer);
    this.setData({ undoVisible: true, undoCount: payload.lines.length });
    undoPayload = payload;
    undoTimer = setTimeout(() => {
      this.clearUndo();
    }, 5000);
  },

  clearUndo() {
    if (undoTimer) {
      clearTimeout(undoTimer);
      undoTimer = null;
    }
    undoPayload = null;
    if (this.data.undoVisible) this.setData({ undoVisible: false, undoCount: 0 });
  },


  async onUndoTap() {
    const payload = undoPayload;
    this.clearUndo();
    if (!payload || !payload.lines.length) return;

    if (payload.isGuest) {
      for (const line of payload.lines) {
        try {
          addGuestCartItem(buildUndoInput(line));
        } catch (error) {
          showToast(getErrorMessage(error));
        }
      }
      this.applyGuestLines();
      return;
    }

    this.setData({ busy: true });
    let restored = 0;
    for (const line of payload.lines) {
      try {
        await addCartItem(line.skuId, line.quantity);
        restored += 1;
      } catch (error) {
        showError(error);
      }
    }
    try {
      const view = await fetchCart();
      this.applyServerView(view);
    } catch (error) {
      showError(error);
    }
    this.setData({ busy: false });
    if (restored > 0) showSuccess('已恢复商品');
  },

  onUndoClose() {
    this.clearUndo();
  },

  async removeLines(targets: CartLineView[], confirmText = '') {
    if (!targets.length || this.data.busy) return;
    if (confirmText) {
      const confirmed = await new Promise<boolean>((resolve) => {
        wx.showModal({
          title: '确认删除',
          content: confirmText,
          confirmText: '删除',
          confirmColor: '#dc2626',
          success: (res) => resolve(Boolean(res.confirm)),
          fail: () => resolve(false),
        });
      });
      if (!confirmed) return;
    }

    const payload: UndoPayload = {
      isGuest: !this.data.loggedIn,
      lines: targets,
    };

    if (!this.data.loggedIn) {
      removeGuestItems(targets.map((line) => line.skuId));
      this.applyGuestLines();
      this.showUndo(payload);
      return;
    }

    const ids = targets.filter((line) => line.itemId != null).map((line) => line.itemId as number);
    if (!ids.length) return;
    this.setData({ busy: true });
    try {
      const view = ids.length === 1 ? await deleteCartItem(ids[0] as number) : await removeCartItems(ids);
      this.applyServerView(view);
      this.showUndo(payload);
    } catch (error) {
      showError(error);
      void this.loadCart();
    } finally {
      this.setData({ busy: false });
    }
  },

  onDeleteTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? '');
    const line = this.findLine(key);
    if (!line) return;
    void this.removeLines([line]);
  },

  onBatchDelete() {
    const lines = this.data.lines as CartLineView[];
    const targets = lines.filter((line) => line.selected);
    if (!targets.length) {
      showToast('请选择要删除的商品');
      return;
    }
    void this.removeLines(targets, `将删除选中的 ${targets.length} 件商品`);
  },

  async onClearAll() {
    if (this.data.busy) return;
    const lines = this.data.lines as CartLineView[];
    if (!lines.length) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '清空购物车',
        content: `确定清空购物车的 ${lines.length} 件商品吗？`,
        confirmText: '清空',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.clearUndo();

    if (!this.data.loggedIn) {
      clearGuestCart();
      this.applyGuestLines();
      return;
    }

    this.setData({ busy: true });
    try {
      const view = await clearCart(false);
      this.applyServerView(view);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ busy: false });
    }
  },

  async onClearInvalid() {
    if (this.data.busy) return;
    const invalid = this.data.invalidLines as CartLineView[];
    if (!invalid.length) return;

    if (!this.data.loggedIn) {
      removeGuestItems(invalid.map((line) => line.skuId));
      this.applyGuestLines();
      return;
    }

    this.setData({ busy: true });
    try {
      const view = await clearCart(true);
      this.applyServerView(view);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ busy: false });
    }
  },

  onCheckout() {
    if (this.data.busy) return;
    const selected = (this.data.validLines as CartLineView[]).filter(
      (line) => line.selected && line.valid,
    );
    if (!selected.length) {
      showToast('请选择要结算的商品');
      return;
    }

    if (!this.data.loggedIn) {
      const app = getApp<IAppOption>();
      if (app?.globalData) app.globalData.pendingCheckout = true;
      ensureLogin();
      return;
    }

    this.proceedCheckout(selected);
  },

  proceedCheckout(selected: CartLineView[]) {
    const ids = selected
      .map((line) => line.itemId)
      .filter((id): id is number => typeof id === 'number' && id > 0);
    if (!ids.length) {
      showToast('购物车商品已更新，请稍后重试');
      void this.loadCart();
      return;
    }
    navigateTo(`${ROUTES.checkout}?cartItemIds=${encodeURIComponent(ids.join(','))}`);
  },

  onGoLogin() {
    ensureLogin();
  },
});
