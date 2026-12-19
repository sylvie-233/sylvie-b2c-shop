import { getErrorMessage, request } from '../../../services/request';
import type { AnnouncementDto } from '../../../types/api';
import { formatDate } from '../../../utils/format';
import { goAnnouncement } from '../../../utils/navigate';

interface AnnouncementView {
  id: number;
  title: string;
  isTop: boolean;
  dateText: string;
  summary: string;
}

function stripHtml(html: string): string {
  return (html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapAnnouncement(item: AnnouncementDto): AnnouncementView {
  const summary = stripHtml(item.content || '');
  return {
    id: item.id,
    title: item.title || '',
    isTop: Boolean(item.isTop),
    dateText: formatDate(item.startAt || item.createdAt),
    summary: summary.length > 80 ? `${summary.slice(0, 80)}…` : summary,
  };
}

Page({
  data: {
    loading: true,
    error: '',
    list: [] as AnnouncementView[],
  },

  onLoad() {
    void this.loadList(true);
  },

  onPullDownRefresh() {
    void this.loadList(false).finally(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    return { title: 'Sylvie 商城公告', path: '/pkg-content/pages/announcements/index?from=share' };
  },

  async loadList(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const list = await request<AnnouncementDto[]>('/api/portal/announcements', {
        auth: false,
        params: { limit: 50 },
      });
      this.setData({
        list: (list ?? []).map(mapAnnouncement),
        loading: false,
        error: '',
      });
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  onRetry() {
    void this.loadList(true);
  },

  onItemTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (id) goAnnouncement(id);
  },

  onGoHome() {
    wx.switchTab({ url: '/pages/home/index' });
  },
});
