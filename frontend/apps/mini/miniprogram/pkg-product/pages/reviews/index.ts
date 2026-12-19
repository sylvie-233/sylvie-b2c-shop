import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import { previewImages } from '../../../services/upload';
import type { ReviewDto, ReviewListResponseDto, ReviewSummaryDto } from '../../../types/api';
import { formatDateTime, formatSpecValues } from '../../../utils/format';
import { resolveMediaUrl } from '../../../utils/url';

interface ReviewView {
  id: number;
  productId: number;
  userNickname: string;
  userInitial: string;
  userAvatar: string;
  rating: number;
  stars: Array<{ index: number; filled: boolean }>;
  skuName: string;
  content: string;
  images: string[];
  isAnonymous: boolean;
  appendContent: string;
  appendImages: string[];
  appendAtText: string;
  merchantReply: string;
  repliedAtText: string;
  likeCount: number;
  liked: boolean;
  createdAtText: string;
}

interface FilterOption {
  key: string;
  label: string;
  rating?: number;
  hasImage?: boolean;
}

const FILTERS: FilterOption[] = [
  { key: 'all', label: '全部' },
  { key: 'image', label: '有图', hasImage: true },
  { key: '5', label: '5星', rating: 5 },
  { key: '4', label: '4星', rating: 4 },
  { key: '3', label: '3星', rating: 3 },
  { key: '2', label: '2星', rating: 2 },
  { key: '1', label: '1星', rating: 1 },
];

const PAGE_SIZE = 10;

let currentProductId = 0;

function formatGoodRate(raw: string | null | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return '0%';
  const normalized = value.includes('.') ? value.replace(/\.?0+$/, '') : value;
  return `${normalized || '0'}%`;
}

function buildReviewView(review: ReviewDto): ReviewView {
  const nickname = review.isAnonymous ? '匿名用户' : review.userNickname || '用户';
  const specText = review.skuName || formatSpecValues({});
  return {
    id: review.id,
    productId: review.productId,
    userNickname: nickname,
    userInitial: Array.from(nickname)[0]?.toUpperCase() ?? '用',
    userAvatar: resolveMediaUrl(review.userAvatar),
    rating: review.rating,
    stars: [1, 2, 3, 4, 5].map((index) => ({ index, filled: index <= review.rating })),
    skuName: specText,
    content: review.content || '',
    images: (review.images ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean),
    isAnonymous: Boolean(review.isAnonymous),
    appendContent: review.appendContent || '',
    appendImages: (review.appendImages ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean),
    appendAtText: review.appendAt ? formatDateTime(review.appendAt) : '',
    merchantReply: review.merchantReply || '',
    repliedAtText: review.repliedAt ? formatDateTime(review.repliedAt) : '',
    likeCount: review.likeCount ?? 0,
    liked: Boolean(review.liked),
    createdAtText: formatDateTime(review.createdAt),
  };
}

Page({
  data: {
    loading: true,
    loadingMore: false,
    error: '',
    refreshing: false,
    reviews: [] as ReviewView[],
    total: 0,
    page: 1,
    hasMore: false,
    summary: null as ReviewSummaryDto | null,
    goodRateText: '0%',
    filters: FILTERS,
    activeFilter: 'all',
    sort: 'newest',
    loggedIn: false,
    appendVisible: false,
    appendReviewId: 0,
    appendContent: '',
    appendImages: [] as string[],
    appendSubmitting: false,
    likeBusyId: 0,
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options?.productId ?? 0);
    currentProductId = Number.isFinite(id) && id > 0 ? Math.trunc(id) : 0;
    if (!currentProductId) {
      this.setData({ loading: false, error: '商品信息缺失' });
      return;
    }
    void this.loadReviews(true);
  },

  onShow() {
    this.setData({ loggedIn: isLoggedIn() });
  },

  onPullDownRefresh() {
    void this.loadReviews(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadReviews(false);
    }
  },

  buildQuery(page: number): Record<string, string | number | boolean> {
    const active = FILTERS.find((item) => item.key === this.data.activeFilter) ?? FILTERS[0];
    const query: Record<string, string | number | boolean> = {
      page,
      size: PAGE_SIZE,
      sort: this.data.sort,
    };
    if (active?.rating) query.rating = active.rating;
    if (active?.hasImage) query.hasImage = true;
    return query;
  },

  async loadReviews(reset: boolean) {
    if (!currentProductId) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ loadingMore: true });
    }

    try {
      const data = await request<ReviewListResponseDto>(
        `/api/portal/products/${currentProductId}/reviews`,
        { params: this.buildQuery(nextPage) },
      );
      const incoming = (data.page?.list ?? []).map(buildReviewView);
      const reviews = reset ? incoming : [...(this.data.reviews as ReviewView[]), ...incoming];
      const total = data.page?.total ?? 0;
      this.setData({
        reviews,
        total,
        page: nextPage,
        hasMore: reviews.length < total,
        summary: data.summary ?? null,
        goodRateText: formatGoodRate(data.summary?.goodRate),
        loading: false,
        loadingMore: false,
        error: '',
        loggedIn: isLoggedIn(),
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
    void this.loadReviews(true);
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/home/index' });
  },

  onFilterTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? '');
    if (!key || key === this.data.activeFilter) return;
    this.setData({ activeFilter: key });
    void this.loadReviews(true);
  },

  onSortToggle() {
    const next = this.data.sort === 'newest' ? 'imagesFirst' : 'newest';
    this.setData({ sort: next });
    void this.loadReviews(true);
  },

  onPreviewImage(e: WechatMiniprogram.TouchEvent) {
    const reviewId = Number(e.currentTarget.dataset.id ?? 0);
    const index = Number(e.currentTarget.dataset.index ?? 0);
    const isAppend = e.currentTarget.dataset.append === '1';
    const review = (this.data.reviews as ReviewView[]).find((item) => item.id === reviewId);
    if (!review) return;
    previewImages(isAppend ? review.appendImages : review.images, index);
  },

  async onLikeTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id || this.data.likeBusyId) return;
    if (!ensureLogin()) return;
    this.setData({ likeBusyId: id });
    try {
      const result = await request<{ liked: boolean; likeCount: number }>(
        `/api/portal/reviews/${id}/like`,
        { method: 'POST' },
      );
      const reviews = (this.data.reviews as ReviewView[]).map((item) =>
        item.id === id
          ? { ...item, liked: Boolean(result.liked), likeCount: result.likeCount ?? 0 }
          : item,
      );
      this.setData({ reviews });
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ likeBusyId: 0 });
    }
  },

  onAppendTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    if (!ensureLogin()) return;
    this.setData({
      appendVisible: true,
      appendReviewId: id,
      appendContent: '',
      appendImages: [],
      appendSubmitting: false,
    });
  },

  noop() {
    // 阻止点击弹层内容冒泡到遮罩
  },

  onAppendClose() {
    if (this.data.appendSubmitting) return;
    this.setData({ appendVisible: false });
  },

  onAppendContentInput(e: WechatMiniprogram.Input) {
    this.setData({ appendContent: e.detail.value });
  },

  onAppendImagesChange(e: WechatMiniprogram.CustomEvent<{ images: string[] }>) {
    this.setData({ appendImages: e.detail?.images ?? [] });
  },

  async onAppendSubmit() {
    if (this.data.appendSubmitting) return;
    const id = this.data.appendReviewId;
    const content = String(this.data.appendContent ?? '').trim();
    const images = this.data.appendImages as string[];
    if (!id) return;
    if (!content) {
      showToast('请填写追评内容');
      return;
    }
    if (content.length > 500) {
      showToast('追评内容不能超过 500 字');
      return;
    }
    if (images.length > 9) {
      showToast('追评图片最多 9 张');
      return;
    }
    this.setData({ appendSubmitting: true });
    try {
      await request<ReviewDto>(`/api/portal/reviews/${id}/append`, {
        method: 'POST',
        data: { content, images },
      });
      this.setData({ appendSubmitting: false, appendVisible: false });
      showSuccess('追评成功');
      void this.loadReviews(true);
    } catch (error) {
      this.setData({ appendSubmitting: false });
      showError(error);
    }
  },
});
