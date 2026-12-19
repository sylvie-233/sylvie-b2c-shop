import { getErrorMessage, request, showToast } from '../../../services/request';
import type { ActivityDto, ActivityItemDto } from '../../../types/api';
import { getActivityTypeMeta } from '../../../utils/constants';
import { formatCountdown, formatDateTime, formatMoney } from '../../../utils/format';
import { goProduct } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface ActivityItemView {
  id: number;
  productId: number;
  skuId: number;
  productName: string;
  skuName: string;
  image: string;
  originalPriceText: string;
  activityPrice: string;
  activityPriceText: string;
  stockAvailable: number;
  soldCount: number;
  limitPerUser: number;
  soldOut: boolean;
  progressPercent: number;
}

interface ActivityDetailView {
  id: number;
  name: string;
  type: number;
  typeLabel: string;
  typeTone: string;
  cover: string;
  hasCover: boolean;
  description: string;
  startText: string;
  endText: string;
  limitPerUser: number;
  items: ActivityItemView[];
  itemCount: number;
}

let currentId = 0;
let currentDetail: ActivityDto | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let exposureTracked = false;

function clearTick(): void {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function mapItem(item: ActivityItemDto): ActivityItemView {
  const soldCount = item.soldCount ?? 0;
  const stockAvailable = item.stockAvailable ?? 0;
  const total = soldCount + Math.max(0, stockAvailable);
  const progressPercent =
    total > 0 ? Math.min(100, Math.max(0, Math.round((soldCount * 100) / total))) : 0;
  return {
    id: item.id,
    productId: item.productId,
    skuId: item.skuId,
    productName: item.productName || '',
    skuName: item.skuName || '',
    image: resolveMediaUrl(item.imageUrl),
    originalPriceText: formatMoney(item.originalPrice || '0.00'),
    activityPrice: item.activityPrice || '0.00',
    activityPriceText: formatMoney(item.activityPrice || '0.00'),
    stockAvailable,
    soldCount,
    limitPerUser: item.limitPerUser ?? 0,
    soldOut: stockAvailable <= 0,
    progressPercent,
  };
}

function buildView(activity: ActivityDto): ActivityDetailView {
  const typeMeta = getActivityTypeMeta(activity.type);
  const items = (activity.items ?? []).map(mapItem);
  return {
    id: activity.id,
    name: activity.name || '限时活动',
    type: activity.type,
    typeLabel: typeMeta.label,
    typeTone: typeMeta.tone,
    cover: resolveMediaUrl(activity.coverUrl),
    hasCover: Boolean(activity.coverUrl),
    description: activity.description || '',
    startText: formatDateTime(activity.startAt),
    endText: formatDateTime(activity.endAt),
    limitPerUser: activity.limitPerUser ?? 0,
    items,
    itemCount: items.length,
  };
}

function trackAction(action: 'exposure' | 'click'): void {
  if (!currentId) return;
  void request<unknown>(`/api/portal/activities/${currentId}/track`, {
    method: 'POST',
    data: { action },
  }).catch(() => undefined);
}

Page({
  data: {
    loading: true,
    error: '',
    notFound: false,
    view: null as ActivityDetailView | null,
    activityStatus: 'ongoing' as 'upcoming' | 'ongoing' | 'ended',
    statusText: '进行中',
    countdownText: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    clearTick();
    exposureTracked = false;
    currentDetail = null;
    const id = Number(options?.id ?? 0);
    currentId = Number.isFinite(id) && id > 0 ? Math.trunc(id) : 0;
    if (!currentId) {
      this.setData({ loading: false, notFound: true });
      return;
    }
    void this.loadDetail(true);
  },

  onShow() {
    if (currentDetail) this.startStatusTimer();
  },

  onHide() {
    clearTick();
  },

  onUnload() {
    clearTick();
  },

  onPullDownRefresh() {
    void this.loadDetail(false).finally(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    const view = this.data.view as ActivityDetailView | null;
    return {
      title: view?.name || 'Sylvie 限时活动',
      path: `/pkg-marketing/pages/activity-detail/index?id=${currentId}&from=share`,
      imageUrl: view?.cover || '',
    };
  },

  onShareTimeline() {
    const view = this.data.view as ActivityDetailView | null;
    return {
      title: view?.name || 'Sylvie 限时活动',
      query: `id=${currentId}&from=share`,
      imageUrl: view?.cover || '',
    };
  },

  async loadDetail(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const activity = await request<ActivityDto>(`/api/portal/activities/${currentId}`, {
        auth: false,
      });
      currentDetail = activity;
      const view = buildView(activity);
      this.setData({
        view,
        loading: false,
        error: '',
        notFound: false,
      });
      try {
        wx.setNavigationBarTitle({ title: view.name });
      } catch {
        // 忽略标题设置异常
      }
      if (!exposureTracked) {
        exposureTracked = true;
        trackAction('exposure');
      }
      this.startStatusTimer();
    } catch (error) {
      const notFound = /404|not found|不存在/i.test(getErrorMessage(error));
      this.setData({
        loading: false,
        notFound,
        error: notFound ? '' : getErrorMessage(error),
      });
    }
  },

  startStatusTimer() {
    clearTick();
    const activity = currentDetail;
    if (!activity) return;
    const startMs = new Date(activity.startAt).getTime();
    const endMs = new Date(activity.endAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return;

    const tick = () => {
      const now = Date.now();
      if (now < startMs) {
        this.setData({
          activityStatus: 'upcoming',
          statusText: '即将开始',
          countdownText: `距开始 ${formatCountdown(startMs - now)}`,
        });
        return;
      }
      if (now >= endMs) {
        clearTick();
        this.setData({ activityStatus: 'ended', statusText: '已结束', countdownText: '' });
        return;
      }
      this.setData({
        activityStatus: 'ongoing',
        statusText: '进行中',
        countdownText: `距结束 ${formatCountdown(endMs - now)}`,
      });
    };
    tick();
    tickTimer = setInterval(tick, 1000);
  },

  onRetry() {
    void this.loadDetail(true);
  },

  onGoHome() {
    wx.switchTab({ url: '/pages/home/index' });
  },

  onActivityItemTap(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.productId ?? 0);
    if (!productId) return;
    trackAction('click');
    goProduct(productId);
  },

  onBuyTap(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.productId ?? 0);
    const soldOut = e.currentTarget.dataset.soldOut;
    if (!productId) return;
    if (soldOut === true || soldOut === 'true' || soldOut === '1') return;
    if (this.data.activityStatus !== 'ongoing') {
      showToast(this.data.activityStatus === 'upcoming' ? '活动尚未开始' : '活动已结束');
      return;
    }
    trackAction('click');
    goProduct(productId);
  },
});
