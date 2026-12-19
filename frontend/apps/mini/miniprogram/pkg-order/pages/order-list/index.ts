import { ensureLogin } from '../../../services/auth';
import { syncCartBadge } from '../../../services/cart';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type {
  OrderActionDto,
  OrderCountsResponse,
  OrderListItemDto,
  OrderListGoodsDto,
  PageOrderListItemDto,
  RebuyResponse,
} from '../../../types/api';
import { ORDER_TABS, getOrderStatusMeta } from '../../../utils/constants';
import { formatDateTime, formatMoney } from '../../../utils/format';
import { goOrderDetail, navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface OrderGoodsView {
  key: string;
  productId: number;
  productName: string;
  specText: string;
  image: string;
  price: string;
  quantity: number;
}

interface OrderView {
  orderNo: string;
  orderStatus: number;
  statusLabel: string;
  statusTone: string;
  payStatus: number;
  totalQuantity: number;
  payAmount: string;
  payAmountText: string;
  createdAtText: string;
  cancelReason: string;
  items: OrderGoodsView[];
  moreItemCount: number;
  actions: OrderActionDto;
}

interface TabView {
  key: string;
  label: string;
  status?: number;
  count: number;
}

const PAGE_SIZE = 10;
let inited = false;
let loginPrompted = false;

function buildTabViews(counts: Record<string, number>, afterSale: number): TabView[] {
  return ORDER_TABS.map((tab) => {
    let count = 0;
    if (tab.status === 5) count = afterSale || counts['5'] || 0;
    else if (tab.status !== undefined) count = counts[String(tab.status)] ?? 0;
    return { key: tab.key, label: tab.label, status: tab.status, count };
  });
}

function mapGoods(item: OrderListGoodsDto, index: number, orderNo: string): OrderGoodsView {
  return {
    key: `${orderNo}-${item.skuId ?? index}-${index}`,
    productId: item.productId,
    productName: item.productName || '',
    specText: item.skuName || '',
    image: resolveMediaUrl(item.imageUrl),
    price: item.price || '0.00',
    quantity: item.quantity ?? 0,
  };
}

function buildOrderView(order: OrderListItemDto): OrderView {
  const meta = getOrderStatusMeta(order.orderStatus);
  const allItems = (order.items ?? []).map((item, index) => mapGoods(item, index, order.orderNo));
  const shown = allItems.slice(0, 3);
  return {
    orderNo: order.orderNo,
    orderStatus: order.orderStatus,
    statusLabel: meta.label,
    statusTone: meta.tone,
    payStatus: order.payStatus,
    totalQuantity: order.totalQuantity ?? allItems.reduce((sum, item) => sum + item.quantity, 0),
    payAmount: order.payAmount || '0.00',
    payAmountText: formatMoney(order.payAmount || '0.00'),
    createdAtText: formatDateTime(order.createdAt),
    cancelReason: order.cancelReason || '',
    items: shown,
    moreItemCount: Math.max(0, allItems.length - shown.length),
    actions: order.actions ?? {
      canCancel: false,
      canConfirm: false,
      canExtend: false,
      canAfterSale: false,
      canRebuy: false,
    },
  };
}

function resolveTabByKey(key: string): { key: string; status?: number } {
  const tab = ORDER_TABS.find((item) => item.key === key);
  if (!tab) return { key: 'all' };
  return { key: tab.key, status: tab.status };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    loadingMore: false,
    error: '',
    tabs: ORDER_TABS.map((tab) => ({ key: tab.key, label: tab.label, status: tab.status, count: 0 })) as TabView[],
    activeKey: 'all',
    activeStatus: null as number | null,
    orders: [] as OrderView[],
    total: 0,
    page: 1,
    hasMore: false,
    pendingKey: '',
    logisticsVisible: false,
    logisticsOrderNo: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    inited = false;
    loginPrompted = false;
    const rawStatus = options?.status;
    let activeKey = 'all';
    if (rawStatus !== undefined && ORDER_TABS.some((tab) => tab.key === rawStatus)) {
      activeKey = rawStatus;
    }
    const resolved = resolveTabByKey(activeKey);
    this.setData({ activeKey: resolved.key, activeStatus: resolved.status ?? null });
  },

  onShow() {
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (!inited || this.data.needLogin) {
      inited = true;
      this.setData({ needLogin: false });
      void this.reload(true);
    } else {
      void this.reload(false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.reload(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadOrders(false);
    }
  },

  async reload(showSkeleton: boolean) {
    if (!isLoggedIn()) return;
    if (showSkeleton) this.setData({ loading: true, error: '' });
    await Promise.all([this.loadOrders(showSkeleton), this.loadCounts()]);
  },

  async loadOrders(reset: boolean) {
    if (!isLoggedIn()) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (!reset) this.setData({ loadingMore: true });
    const params: Record<string, string | number> = { page: nextPage, size: PAGE_SIZE };
    if (this.data.activeStatus !== null) params.status = this.data.activeStatus;

    try {
      const data = await request<PageOrderListItemDto>('/api/portal/orders', { params });
      const incoming = (data.list ?? []).map(buildOrderView);
      const orders = reset ? incoming : [...(this.data.orders as OrderView[]), ...incoming];
      const total = data.total ?? 0;
      this.setData({
        orders,
        total,
        page: nextPage,
        hasMore: orders.length < total,
        loading: false,
        loadingMore: false,
        error: '',
      });
    } catch (error) {
      if (reset) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        this.setData({ loadingMore: false });
        showToast(getErrorMessage(error));
      }
    }
  },

  async loadCounts() {
    try {
      const data = await request<OrderCountsResponse>('/api/portal/orders/counts');
      const counts = data.status ?? {};
      const afterSale = data.afterSale ?? counts['5'] ?? 0;
      this.setData({ tabs: buildTabViews(counts, afterSale) });
    } catch {
      // 角标统计失败不影响列表
    }
  },

  onRetry() {
    void this.reload(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const resolved = resolveTabByKey(key);
    this.setData({
      activeKey: resolved.key,
      activeStatus: resolved.status ?? null,
      orders: [],
      total: 0,
      page: 1,
      hasMore: false,
      error: '',
    });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    void this.loadOrders(true);
  },

  onEmptyAction() {
    if (this.data.activeKey !== 'all') {
      const resolved = resolveTabByKey('all');
      this.setData({ activeKey: resolved.key, activeStatus: resolved.status ?? null });
      void this.loadOrders(true);
      return;
    }
    wx.switchTab({ url: ROUTES.home });
  },

  onGoDetail(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (orderNo) goOrderDetail(orderNo);
  },

  onPayTap(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (orderNo) navigateTo(`${ROUTES.pay}?orderNo=${encodeURIComponent(orderNo)}`);
  },

  onLogisticsTap(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (!orderNo) return;
    this.setData({ logisticsVisible: true, logisticsOrderNo: orderNo });
  },

  onLogisticsClose() {
    this.setData({ logisticsVisible: false });
  },

  onAfterSaleListTap() {
    navigateTo(ROUTES.afterSaleList);
  },

  async confirmModal(title: string, content: string, confirmText: string): Promise<boolean> {
    return new Promise((resolve) => {
      wx.showModal({
        title,
        content,
        confirmText,
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
  },

  async onCancelTap(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (!orderNo || this.data.pendingKey) return;
    const confirmed = await this.confirmModal('取消订单', '确定取消该订单吗？取消后库存与优惠将退回。', '取消订单');
    if (!confirmed) return;
    this.setData({ pendingKey: `cancel:${orderNo}` });
    try {
      await request<{ orderNo: string; orderStatus: number }>(
        `/api/portal/orders/${encodeURIComponent(orderNo)}/cancel`,
        { method: 'POST', data: { reason: '用户取消' } },
      );
      showSuccess('订单已取消');
      void syncCartBadge();
      void this.reload(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  async onConfirmTap(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (!orderNo || this.data.pendingKey) return;
    const confirmed = await this.confirmModal('确认收货', '请确认已收到商品且无问题。', '确认收货');
    if (!confirmed) return;
    this.setData({ pendingKey: `confirm:${orderNo}` });
    try {
      await request<{ orderNo: string; orderStatus: number }>(
        `/api/portal/orders/${encodeURIComponent(orderNo)}/confirm`,
        { method: 'POST' },
      );
      showSuccess('已确认收货');
      void this.reload(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  async onExtendTap(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (!orderNo || this.data.pendingKey) return;
    this.setData({ pendingKey: `extend:${orderNo}` });
    try {
      await request<unknown>(`/api/portal/orders/${encodeURIComponent(orderNo)}/extend-receipt`, {
        method: 'POST',
      });
      showSuccess('已延长收货');
      void this.reload(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  async onRebuyTap(e: WechatMiniprogram.TouchEvent) {
    const orderNo = String(e.currentTarget.dataset.no ?? '');
    if (!orderNo || this.data.pendingKey) return;
    this.setData({ pendingKey: `rebuy:${orderNo}` });
    try {
      const result = await request<RebuyResponse>(
        `/api/portal/orders/${encodeURIComponent(orderNo)}/rebuy`,
        { method: 'POST' },
      );
      void syncCartBadge();
      const added = result.addedCount ?? 0;
      const skipped = result.skipped ?? [];
      if (added > 0) {
        wx.showModal({
          title: '已加入购物车',
          content:
            `已加入 ${added} 件商品` +
            (skipped.length > 0
              ? `，${skipped.length} 件未能加入：${skipped
                  .slice(0, 3)
                  .map((item) => `${item.productName}（${item.reason}）`)
                  .join('；')}`
              : ''),
          confirmText: '去购物车',
          cancelText: '继续浏览',
          success: (res) => {
            if (res.confirm) wx.switchTab({ url: ROUTES.cart });
          },
        });
      } else if (skipped.length > 0) {
        showToast(`未能加入：${skipped[0]?.productName ?? '商品'}（${skipped[0]?.reason ?? '不可购买'}）`);
      } else {
        showToast('订单中没有可再次购买的商品');
      }
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },
});
