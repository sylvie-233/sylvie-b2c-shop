import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { AfterSaleListItemDto, PageAfterSaleListItemDto } from '../../../types/api';
import {
  AFTER_SALE_STATUS,
  getAfterSaleStatusMeta,
  getAfterSaleTypeMeta,
} from '../../../utils/constants';
import { formatDateTime, formatMoney } from '../../../utils/format';
import { navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface AfterSaleView {
  afterSaleNo: string;
  orderNo: string;
  typeLabel: string;
  typeTone: string;
  statusLabel: string;
  statusTone: string;
  productName: string;
  skuName: string;
  image: string;
  quantity: number;
  applyAmountText: string;
  refundAmountText: string;
  reasonText: string;
  createdAtText: string;
}

interface TabView {
  key: string;
  label: string;
  status?: number;
}

const TABS: TabView[] = [
  { key: 'all', label: '全部' },
  ...Object.keys(AFTER_SALE_STATUS)
    .map(Number)
    .sort((a, b) => a - b)
    .map((status) => ({
      key: String(status),
      label: getAfterSaleStatusMeta(status).label,
      status,
    })),
];

const PAGE_SIZE = 10;
let inited = false;
let loginPrompted = false;

function mapItem(item: AfterSaleListItemDto): AfterSaleView {
  const statusMeta = getAfterSaleStatusMeta(item.status);
  const typeMeta = getAfterSaleTypeMeta(item.type);
  return {
    afterSaleNo: item.afterSaleNo,
    orderNo: item.orderNo,
    typeLabel: typeMeta.label,
    typeTone: typeMeta.tone,
    statusLabel: statusMeta.label,
    statusTone: statusMeta.tone,
    productName: item.productName || '',
    skuName: item.skuName || '',
    image: resolveMediaUrl(item.imageUrl),
    quantity: item.quantity ?? 0,
    applyAmountText: formatMoney(item.applyAmount || '0.00'),
    refundAmountText:
      Number(item.refundAmount || 0) > 0 ? formatMoney(item.refundAmount) : '',
    reasonText: item.reasonText || '',
    createdAtText: formatDateTime(item.createdAt),
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    loadingMore: false,
    error: '',
    tabs: TABS,
    activeKey: 'all',
    activeStatus: null as number | null,
    list: [] as AfterSaleView[],
    total: 0,
    page: 1,
    hasMore: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    inited = false;
    loginPrompted = false;
    const raw = options?.status;
    const matched = raw !== undefined ? TABS.find((tab) => tab.key === raw) : undefined;
    const active = matched ?? TABS[0] as TabView;
    this.setData({ activeKey: active.key, activeStatus: active.status ?? null });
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
      void this.loadList(true);
    } else {
      void this.loadList(false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadList(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadList(false);
    }
  },

  async loadList(reset: boolean) {
    if (!isLoggedIn()) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) this.setData({ loading: true, error: '' });
    else this.setData({ loadingMore: true });
    const params: Record<string, string | number> = { page: nextPage, size: PAGE_SIZE };
    if (this.data.activeStatus !== null) params.status = this.data.activeStatus;

    try {
      const data = await request<PageAfterSaleListItemDto>('/api/portal/after-sales', { params });
      const incoming = (data.list ?? []).map(mapItem);
      const list = reset ? incoming : [...(this.data.list as AfterSaleView[]), ...incoming];
      const total = data.total ?? 0;
      this.setData({
        list,
        total,
        page: nextPage,
        hasMore: list.length < total,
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

  onRetry() {
    void this.loadList(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const tab = TABS.find((item) => item.key === key) ?? TABS[0];
    if (!tab) return;
    this.setData({
      activeKey: tab.key,
      activeStatus: tab.status ?? null,
      list: [],
      total: 0,
      page: 1,
      hasMore: false,
      error: '',
    });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    void this.loadList(true);
  },

  onItemTap(e: WechatMiniprogram.TouchEvent) {
    const no = String(e.currentTarget.dataset.no ?? '');
    if (!no) return;
    navigateTo(`${ROUTES.afterSaleDetail}?no=${encodeURIComponent(no)}`);
  },

  onGoOrders() {
    navigateTo(ROUTES.orderList);
  },

  onEmptyAction() {
    if (this.data.activeKey !== 'all') {
      const tab = TABS[0] as TabView;
      this.setData({ activeKey: tab.key, activeStatus: tab.status ?? null });
      void this.loadList(true);
      return;
    }
    this.onGoOrders();
  },
});
