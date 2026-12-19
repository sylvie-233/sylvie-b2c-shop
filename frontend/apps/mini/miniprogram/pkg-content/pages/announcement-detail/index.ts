import { getApiBaseUrl } from '../../../config';
import { ApiError, getErrorMessage, request } from '../../../services/request';
import type { AnnouncementDto } from '../../../types/api';
import { formatDateTime } from '../../../utils/format';

interface AnnouncementDetailView {
  id: number;
  title: string;
  isTop: boolean;
  timeText: string;
  contentHtml: string;
}

let currentId = 0;

function sanitizeAndResolveHtml(html: string): string {
  const raw = (html ?? '').trim();
  if (!raw) return '';
  const base = getApiBaseUrl();
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(src|href)=["'](\/(?!\/)[^"']*)["']/gi, (_m, attr: string, path: string) => `${attr}="${base}${path}"`);
}

Page({
  data: {
    loading: true,
    error: '',
    notFound: false,
    view: null as AnnouncementDetailView | null,
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options?.id ?? 0);
    currentId = Number.isFinite(id) && id > 0 ? Math.trunc(id) : 0;
    if (!currentId) {
      this.setData({ loading: false, notFound: true });
      return;
    }
    void this.loadDetail(true);
  },

  onPullDownRefresh() {
    void this.loadDetail(false).finally(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    const view = this.data.view as AnnouncementDetailView | null;
    return {
      title: view?.title || 'Sylvie 商城公告',
      path: `/pkg-content/pages/announcement-detail/index?id=${currentId}&from=share`,
    };
  },

  async loadDetail(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const data = await request<AnnouncementDto>(
        `/api/portal/announcements/${currentId}`,
        { auth: false },
      );
      const view: AnnouncementDetailView = {
        id: data.id,
        title: data.title || '',
        isTop: Boolean(data.isTop),
        timeText: formatDateTime(data.startAt || data.createdAt),
        contentHtml: sanitizeAndResolveHtml(data.content || ''),
      };
      this.setData({ view, loading: false, error: '', notFound: false });
    } catch (error) {
      const notFound = error instanceof ApiError && error.status === 404;
      this.setData({
        loading: false,
        notFound,
        error: notFound ? '' : getErrorMessage(error),
      });
    }
  },

  onRetry() {
    void this.loadDetail(true);
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/home/index' });
  },
});
