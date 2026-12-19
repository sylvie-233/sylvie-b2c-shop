import { getErrorMessage, request, showToast } from '../../../services/request';
import type { ActivityDto } from '../../../types/api';
import {
  ACTIVITY_FILTER_TABS,
  getActivityTypeMeta,
} from '../../../utils/constants';
import { formatDateTime } from '../../../utils/format';
import { navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface ActivityView {
  id: number;
  name: string;
  type: number;
  typeLabel: string;
  typeTone: string;
  cover: string;
  hasCover: boolean;
  startText: string;
  endText: string;
  description: string;
  itemCount: number;
  itemImages: string[];
  limitPerUser: number;
}

interface TabView {
  key: string;
  label: string;
  type?: number;
}

const TABS: TabView[] = ACTIVITY_FILTER_TABS.map((tab) => ({
  key: tab.type === undefined ? 'all' : String(tab.type),
  label: tab.label,
  type: tab.type,
}));

function mapActivity(activity: ActivityDto): ActivityView {
  const typeMeta = getActivityTypeMeta(activity.type);
  const itemImages = (activity.items ?? [])
    .map((item) => resolveMediaUrl(item.imageUrl))
    .filter(Boolean)
    .slice(0, 4);
  return {
    id: activity.id,
    name: activity.name || '限时活动',
    type: activity.type,
    typeLabel: typeMeta.label,
    typeTone: typeMeta.tone,
    cover: resolveMediaUrl(activity.coverUrl),
    hasCover: Boolean(activity.coverUrl),
    startText: formatDateTime(activity.startAt),
    endText: formatDateTime(activity.endAt),
    description: activity.description || '',
    itemCount: (activity.items ?? []).length,
    itemImages,
    limitPerUser: activity.limitPerUser ?? 0,
  };
}

Page({
  data: {
    loading: true,
    error: '',
    tabs: TABS,
    activeKey: 'all',
    activeType: null as number | null,
    activities: [] as ActivityView[],
  },

  onLoad(options: Record<string, string | undefined>) {
    const raw = options?.type;
    const matched = raw !== undefined ? TABS.find((tab) => tab.key === raw) : undefined;
    const active = matched ?? (TABS[0] as TabView);
    this.setData({ activeKey: active.key, activeType: active.type ?? null });
    void this.loadActivities(true);
  },

  onPullDownRefresh() {
    void this.loadActivities(false).finally(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    return {
      title: 'Sylvie 限时活动',
      path: '/pkg-marketing/pages/activities/index?from=share',
    };
  },

  async loadActivities(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const params: Record<string, string | number> = { limit: 20 };
      if (this.data.activeType !== null) params.type = this.data.activeType;
      const list = await request<ActivityDto[]>('/api/portal/activities', {
        auth: false,
        params,
      });
      this.setData({
        activities: (list ?? []).map(mapActivity),
        loading: false,
        error: '',
      });
    } catch (error) {
      if (showSkeleton || !this.data.activities.length) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadActivities(true);
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const tab = TABS.find((item) => item.key === key) ?? TABS[0];
    if (!tab) return;
    this.setData({
      activeKey: tab.key,
      activeType: tab.type ?? null,
      activities: [],
      loading: true,
      error: '',
    });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    void this.loadActivities(true);
  },

  onActivityTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    navigateTo(`${ROUTES.activityDetail}?id=${id}`);
  },

  onEmptyAction() {
    if (this.data.activeKey !== 'all') {
      const tab = TABS[0] as TabView;
      this.setData({ activeKey: tab.key, activeType: tab.type ?? null, loading: true });
      void this.loadActivities(true);
      return;
    }
    wx.switchTab({ url: '/pages/home/index' });
  },
});
