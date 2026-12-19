import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type {
  FavoriteDto,
  FootprintDto,
  PageFavoriteDto,
  PageFootprintDto,
  ProductCardDto,
} from '../../../types/api';
import { formatDate, formatDateTime } from '../../../utils/format';
import { goProduct } from '../../../utils/navigate';

interface ItemView {
  productId: number;
  product: ProductCardDto;
  selected: boolean;
  viewedAtText: string;
  dateKey: string;
}

interface GroupView {
  dateKey: string;
  label: string;
  items: ItemView[];
}

const PAGE_SIZE = 20;

let loginPrompted = false;
let inited = false;
let rawTotal = 0;
let rawFootprints: FootprintDto[] = [];
let favoriteKeys: FavoriteDto[] = [];

function todayKey(offsetDays = 0): string {
  return formatDate(Date.now() - offsetDays * 24 * 60 * 60 * 1000);
}

function dateLabel(dateKey: string): string {
  const today = todayKey(0);
  const yesterday = todayKey(1);
  if (dateKey === today) return '今天';
  if (dateKey === yesterday) return '昨天';
  return dateKey;
}

function mapItems(
  keys: Array<{ productId: number; createdAt?: string; viewedAt?: string }>,
  products: ProductCardDto[],
  selectedKeys: Set<number>,
): ItemView[] {
  const map = new Map<number, ProductCardDto>();
  for (const product of products) map.set(product.id, product);
  const items: ItemView[] = [];
  for (const entry of keys) {
    const product = map.get(entry.productId);
    if (!product) continue;
    const timeRaw = entry.viewedAt ?? entry.createdAt ?? '';
    const dateKey = timeRaw ? formatDate(timeRaw) : '';
    items.push({
      productId: entry.productId,
      product,
      selected: selectedKeys.has(entry.productId),
      viewedAtText: timeRaw ? formatDateTime(timeRaw) : '',
      dateKey,
    });
  }
  return items;
}

function groupByDate(items: ItemView[]): GroupView[] {
  const groups: GroupView[] = [];
  const index = new Map<string, GroupView>();
  for (const item of items) {
    const key = item.dateKey || '更早';
    let group = index.get(key);
    if (!group) {
      group = { dateKey: key, label: key === '更早' ? '更早' : dateLabel(key), items: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

Page({
  data: {
    needLogin: false,
    mode: 'favorites' as 'favorites' | 'footprints',
    tabs: [
      { key: 'favorites', label: '我的收藏' },
      { key: 'footprints', label: '浏览足迹' },
    ],
    loading: true,
    loadingMore: false,
    error: '',
    items: [] as ItemView[],
    groups: [] as GroupView[],
    page: 1,
    hasMore: false,
    total: 0,
    manageMode: false,
    selectedCount: 0,
    pending: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    inited = false;
    loginPrompted = false;
    rawFootprints = [];
    favoriteKeys = [];
    const mode = options?.tab === 'footprints' ? 'footprints' : 'favorites';
    this.setData({ mode });
    try {
      wx.setNavigationBarTitle({ title: mode === 'footprints' ? '浏览足迹' : '我的收藏' });
    } catch {
      // 忽略标题设置异常
    }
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
      void this.loadList(true, true);
    } else {
      void this.loadList(true, false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadList(true, false).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadList(false, false);
    }
  },

  async fetchProducts(ids: number[]): Promise<ProductCardDto[]> {
    if (!ids.length) return [];
    return request<ProductCardDto[]>('/api/portal/products/batch', {
      auth: false,
      params: { ids: ids.join(',') },
    });
  },

  async loadList(reset: boolean, showSkeleton: boolean) {
    if (!isLoggedIn()) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (showSkeleton) this.setData({ loading: true, error: '' });
    else if (!reset) this.setData({ loadingMore: true });

    try {
      if (this.data.mode === 'favorites') {
        const data = await request<PageFavoriteDto>('/api/portal/member/favorites', {
          params: { page: nextPage, size: PAGE_SIZE },
        });
        const list = data.list ?? [];
        rawTotal = data.total ?? 0;
        const currentKeys = reset ? list : [...favoriteKeys, ...list];
        favoriteKeys = currentKeys;
        const ids = currentKeys.map((item) => item.productId);
        const products = await this.fetchProducts(ids);
        const selectedKeys = new Set<number>();
        if (!reset) {
          for (const item of this.data.items as ItemView[]) {
            if (item.selected) selectedKeys.add(item.productId);
          }
        }
        const items = mapItems(currentKeys, products, selectedKeys);
        const page = nextPage;
        this.setData({
          items,
          groups: [],
          total: rawTotal,
          page,
          hasMore: page * PAGE_SIZE < rawTotal,
          loading: false,
          loadingMore: false,
          error: '',
          selectedCount: 0,
        });
      } else {
        const data = await request<PageFootprintDto>('/api/portal/member/footprints', {
          params: { page: nextPage, size: PAGE_SIZE },
        });
        const list = data.list ?? [];
        rawTotal = data.total ?? 0;
        rawFootprints = reset ? list : [...rawFootprints, ...list];
        const ids = rawFootprints.map((item) => item.productId);
        const products = await this.fetchProducts(ids);
        const items = mapItems(
          rawFootprints.map((entry) => ({ productId: entry.productId, viewedAt: entry.viewedAt })),
          products,
          new Set(),
        );
        this.setData({
          items,
          groups: groupByDate(items),
          total: rawTotal,
          page: nextPage,
          hasMore: nextPage * PAGE_SIZE < rawTotal,
          loading: false,
          loadingMore: false,
          error: '',
          selectedCount: 0,
        });
      }
    } catch (error) {
      if (showSkeleton || reset) {
        this.setData({ loading: false, loadingMore: false, error: getErrorMessage(error) });
      } else {
        this.setData({ loadingMore: false });
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadList(true, true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'favorites');
    const mode = key === 'footprints' ? 'footprints' : 'favorites';
    if (mode === this.data.mode) return;
    rawFootprints = [];
    favoriteKeys = [];
    this.setData({
      mode,
      items: [],
      groups: [],
      page: 1,
      total: 0,
      hasMore: false,
      manageMode: false,
      selectedCount: 0,
      loading: true,
      error: '',
    });
    try {
      wx.setNavigationBarTitle({ title: mode === 'footprints' ? '浏览足迹' : '我的收藏' });
    } catch {
      // 忽略标题设置异常
    }
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    void this.loadList(true, true);
  },

  onManageToggle() {
    if (this.data.mode !== 'favorites' || !this.data.items.length) return;
    const manageMode = !this.data.manageMode;
    const items = (this.data.items as ItemView[]).map((item) => ({ ...item, selected: false }));
    this.setData({ manageMode, items, selectedCount: 0 });
  },

  onToggleItem(productId: number) {
    const items = (this.data.items as ItemView[]).map((item) =>
      item.productId === productId ? { ...item, selected: !item.selected } : item,
    );
    const selectedCount = items.filter((item) => item.selected).length;
    this.setData({ items, selectedCount });
  },

  onCardTap(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.id ?? 0);
    if (!productId) return;
    if (this.data.mode === 'favorites' && this.data.manageMode) {
      this.onToggleItem(productId);
      return;
    }
    goProduct(productId);
  },

  async onCancelFavorite(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.id ?? 0);
    if (!productId || this.data.pending) return;
    this.setData({ pending: true });
    try {
      await request<unknown>(`/api/portal/member/favorites/${productId}`, { method: 'DELETE' });
      const items = (this.data.items as ItemView[]).filter((item) => item.productId !== productId);
      favoriteKeys = favoriteKeys.filter((item) => item.productId !== productId);
      this.setData({
        items,
        total: Math.max(0, Number(this.data.total) - 1),
        selectedCount: items.filter((item) => item.selected).length,
      });
      showToast('已取消收藏');
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pending: false });
    }
  },

  async onBatchCancel() {
    if (this.data.pending) return;
    const selected = (this.data.items as ItemView[]).filter((item) => item.selected);
    if (!selected.length) {
      showToast('请选择要取消收藏的商品');
      return;
    }
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消收藏',
        content: `确定取消选中的 ${selected.length} 件商品收藏吗？`,
        confirmText: '取消收藏',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ pending: true });
    try {
      await Promise.all(
        selected.map((item) =>
          request<unknown>(`/api/portal/member/favorites/${item.productId}`, { method: 'DELETE' }),
        ),
      );
      showSuccess('已取消收藏');
      this.setData({ manageMode: false, selectedCount: 0 });
      favoriteKeys = [];
      await this.loadList(true, false);
    } catch (error) {
      showError(error);
      await this.loadList(true, false);
    } finally {
      this.setData({ pending: false });
    }
  },

  async onRemoveFootprint(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.id ?? 0);
    if (!productId || this.data.pending) return;
    this.setData({ pending: true });
    try {
      await request<null>(`/api/portal/member/footprints/${productId}`, { method: 'DELETE' });
      rawFootprints = rawFootprints.filter((item) => item.productId !== productId);
      const items = (this.data.items as ItemView[]).filter((item) => item.productId !== productId);
      this.setData({
        items,
        groups: groupByDate(items),
        total: Math.max(0, Number(this.data.total) - 1),
      });
      showToast('已删除足迹');
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pending: false });
    }
  },

  async onClearFootprints() {
    if (this.data.pending || !this.data.items.length) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '清空浏览足迹',
        content: '确定清空全部浏览足迹吗？',
        confirmText: '清空',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ pending: true });
    try {
      await request<null>('/api/portal/member/footprints', { method: 'DELETE' });
      rawFootprints = [];
      this.setData({ items: [], groups: [], total: 0, hasMore: false });
      showSuccess('足迹已清空');
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pending: false });
    }
  },

  onGoShopping() {
    wx.switchTab({ url: '/pages/home/index' });
  },
});
