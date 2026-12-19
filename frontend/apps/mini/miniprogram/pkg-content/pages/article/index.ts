import { getApiBaseUrl } from '../../../config';
import { ApiError, getErrorMessage, request } from '../../../services/request';
import type { ArticleDetailDto } from '../../../types/api';
import { formatDate } from '../../../utils/format';
import { resolveMediaUrl } from '../../../utils/url';

interface ArticleDetailView {
  id: number;
  title: string;
  categoryName: string;
  dateText: string;
  viewCount: number;
  cover: string;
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
    view: null as ArticleDetailView | null,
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
    const view = this.data.view as ArticleDetailView | null;
    return {
      title: view?.title || 'Sylvie 帮助中心',
      path: `/pkg-content/pages/article/index?id=${currentId}&from=share`,
    };
  },

  async loadDetail(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const data = await request<ArticleDetailDto>(`/api/portal/help/articles/${currentId}`, {
        auth: false,
      });
      const view: ArticleDetailView = {
        id: data.id,
        title: data.title || '',
        categoryName: data.categoryName || '',
        dateText: data.publishedAt ? formatDate(data.publishedAt) : '',
        viewCount: data.viewCount ?? 0,
        cover: resolveMediaUrl(data.coverUrl),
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
