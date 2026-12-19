import { ensureLogin } from '../../../services/auth';
import { getErrorMessage, request, showToast } from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { PointLogDto, PointsPageDto } from '../../../types/api';
import { formatDateTime } from '../../../utils/format';

interface PointLogView {
  id: number;
  typeText: string;
  description: string;
  timeText: string;
  changeText: string;
  positive: boolean;
  balanceText: string;
}

interface FilterTab {
  key: string;
  label: string;
  type?: number;
}

const FILTERS: FilterTab[] = [
  { key: 'all', label: '全部' },
  { key: '0', label: '获取', type: 0 },
  { key: '1', label: '使用', type: 1 },
  { key: '2', label: '退款扣回', type: 2 },
  { key: '3', label: '调整', type: 3 },
  { key: '4', label: '过期', type: 4 },
];

const PAGE_SIZE = 20;
let inited = false;
let loginPrompted = false;

function mapLog(log: PointLogDto): PointLogView {
  const qty = log.changeQty ?? 0;
  const positive = qty >= 0;
  return {
    id: log.id,
    typeText: log.typeText || '积分变动',
    description: log.remark || log.bizNo || log.typeText || '积分变动',
    timeText: formatDateTime(log.createdAt),
    changeText: `${positive ? '+' : ''}${qty}`,
    positive,
    balanceText: `${log.balanceAfter ?? 0}`,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    loadingMore: false,
    error: '',
    balance: 0,
    logs: [] as PointLogView[],
    total: 0,
    page: 1,
    hasMore: false,
    filters: FILTERS,
    activeKey: 'all',
    activeType: null as number | null,
  },

  onLoad() {
    inited = false;
    loginPrompted = false;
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
      void this.loadPoints(true);
    } else {
      void this.loadPoints(false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadPoints(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadPoints(false);
    }
  },

  async loadPoints(reset: boolean) {
    if (!isLoggedIn()) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) this.setData({ loading: true, error: '' });
    else this.setData({ loadingMore: true });
    const params: Record<string, string | number> = { page: nextPage, size: PAGE_SIZE };
    if (this.data.activeType !== null) params.type = this.data.activeType;
    try {
      const data = await request<PointsPageDto>('/api/portal/member/points', { params });
      const incoming = (data.page?.list ?? []).map(mapLog);
      const logs = reset ? incoming : [...(this.data.logs as PointLogView[]), ...incoming];
      const total = data.page?.total ?? 0;
      this.setData({
        balance: data.balance ?? 0,
        logs,
        total,
        page: nextPage,
        hasMore: logs.length < total,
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
    void this.loadPoints(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const tab = FILTERS.find((item) => item.key === key) ?? FILTERS[0];
    if (!tab) return;
    this.setData({
      activeKey: tab.key,
      activeType: tab.type ?? null,
      logs: [],
      total: 0,
      page: 1,
      hasMore: false,
    });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    void this.loadPoints(true);
  },

  onGoShopping() {
    wx.switchTab({ url: '/pages/home/index' });
  },
});
