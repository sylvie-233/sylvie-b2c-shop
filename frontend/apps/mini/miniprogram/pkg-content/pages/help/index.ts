import { getErrorMessage, request, showToast } from '../../../services/request';
import type {
  ArticleCategoryDto,
  ArticleListDto,
  PageArticleListDto,
} from '../../../types/api';
import { formatDate } from '../../../utils/format';
import { navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface ArticleView {
  id: number;
  title: string;
  summary: string;
  categoryName: string;
  cover: string;
  hasCover: boolean;
  viewCount: number;
  dateText: string;
}

interface CategoryTab {
  key: string;
  label: string;
  id?: number;
}

const PAGE_SIZE = 20;
let searchTimer: ReturnType<typeof setTimeout> | null = null;

function mapArticle(item: ArticleListDto): ArticleView {
  return {
    id: item.id,
    title: item.title || '',
    summary: item.summary || '',
    categoryName: item.categoryName || '',
    cover: resolveMediaUrl(item.coverUrl),
    hasCover: Boolean(item.coverUrl),
    viewCount: item.viewCount ?? 0,
    dateText: item.publishedAt ? formatDate(item.publishedAt) : '',
  };
}

Page({
  data: {
    loading: true,
    loadingMore: false,
    error: '',
    keyword: '',
    categories: [] as CategoryTab[],
    activeKey: 'all',
    activeCategoryId: undefined as number | undefined,
    articles: [] as ArticleView[],
    total: 0,
    page: 1,
    hasMore: false,
  },

  onLoad() {
    void this.loadCategories();
    void this.loadArticles(true);
  },

  onUnload() {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
  },

  onPullDownRefresh() {
    void Promise.all([this.loadCategories(), this.loadArticles(false)]).finally(() =>
      wx.stopPullDownRefresh(),
    );
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadArticles(false);
    }
  },

  async loadCategories() {
    try {
      const list = await request<ArticleCategoryDto[]>('/api/portal/help/categories', {
        auth: false,
      });
      const categories: CategoryTab[] = [
        { key: 'all', label: '全部' },
        ...(list ?? []).map((item) => ({ key: String(item.id), label: item.name, id: item.id })),
      ];
      this.setData({ categories });
    } catch {
      // 分类加载失败不阻塞文章列表
    }
  },

  async loadArticles(reset: boolean) {
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) this.setData({ loading: true, error: '' });
    else this.setData({ loadingMore: true });
    const params: Record<string, string | number> = { page: nextPage, size: PAGE_SIZE };
    const keyword = String(this.data.keyword ?? '').trim();
    if (keyword) params.keyword = keyword;
    if (this.data.activeCategoryId) params.categoryId = this.data.activeCategoryId;

    try {
      const data = await request<PageArticleListDto>('/api/portal/help/articles', {
        auth: false,
        params,
      });
      const incoming = (data.list ?? []).map(mapArticle);
      const articles = reset ? incoming : [...(this.data.articles as ArticleView[]), ...incoming];
      const total = data.total ?? 0;
      this.setData({
        articles,
        total,
        page: nextPage,
        hasMore: articles.length < total,
        loading: false,
        loadingMore: false,
        error: '',
      });
    } catch (error) {
      if (reset) {
        this.setData({ loading: false, loadingMore: false, error: getErrorMessage(error) });
      } else {
        this.setData({ loadingMore: false });
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadArticles(true);
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    const keyword = e.detail.value ?? '';
    this.setData({ keyword });
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchTimer = null;
      void this.loadArticles(true);
    }, 350);
  },

  onKeywordConfirm() {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    void this.loadArticles(true);
  },

  onKeywordClear() {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    this.setData({ keyword: '' });
    void this.loadArticles(true);
  },

  onCategoryTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const tab = (this.data.categories as CategoryTab[]).find((item) => item.key === key);
    if (!tab) return;
    this.setData({ activeKey: tab.key, activeCategoryId: tab.id });
    void this.loadArticles(true);
  },

  onArticleTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (id) navigateTo(`${ROUTES.article}?id=${id}`);
  },

  onEmptyAction() {
    if (this.data.keyword || this.data.activeKey !== 'all') {
      if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
      this.setData({ keyword: '', activeKey: 'all', activeCategoryId: undefined });
      void this.loadArticles(true);
      return;
    }
    wx.switchTab({ url: '/pages/home/index' });
  },
});
