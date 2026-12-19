import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { CreateReviewRequest, OrderDetailDto, OrderItemDetailDto } from '../../../types/api';
import { REVIEW_RATING } from '../../../utils/constants';
import { formatSpecValues } from '../../../utils/format';
import { ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface ItemView {
  id: number;
  productName: string;
  specText: string;
  image: string;
  quantity: number;
  reviewed: boolean;
  eligible: boolean;
}

let pageOrderNo = '';
let pageItemId = 0;
let pageItem: OrderItemDetailDto | null = null;
let loginPrompted = false;

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    orderNo: '',
    item: null as ItemView | null,
    stars: [1, 2, 3, 4, 5].map((value) => ({ value, active: value <= 5 })),
    rating: 5,
    ratingLabel: REVIEW_RATING[5] ?? '非常满意',
    content: '',
    images: [] as string[],
    anonymous: false,
    submitting: false,
    formError: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    loginPrompted = false;
    pageOrderNo = (options?.orderNo ?? '').trim();
    const itemId = Number(options?.orderItemId ?? 0);
    pageItemId = Number.isFinite(itemId) && itemId > 0 ? Math.trunc(itemId) : 0;
    pageItem = null;
    this.setData({ orderNo: pageOrderNo });
    if (!pageOrderNo || !pageItemId) {
      this.setData({ loading: false, error: '订单商品信息缺失' });
    }
  },

  onShow() {
    if (!pageOrderNo || !pageItemId) return;
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (this.data.needLogin || !pageItem) {
      this.setData({ needLogin: false });
      void this.loadData();
    }
  },

  async loadData() {
    this.setData({ loading: true, error: '' });
    try {
      const order = await request<OrderDetailDto>(
        `/api/portal/orders/${encodeURIComponent(pageOrderNo)}`,
      );
      const item = (order.items ?? []).find((entry) => entry.id === pageItemId) ?? null;
      if (!item) {
        this.setData({ loading: false, error: '订单商品不存在' });
        return;
      }
      pageItem = item;
      const eligible =
        order.orderStatus === 3 &&
        !item.reviewed &&
        (item.refundedQty ?? 0) < item.quantity;
      const view: ItemView = {
        id: item.id,
        productName: item.productName || '',
        specText: formatSpecValues(item.specValues) || item.skuName || '',
        image: resolveMediaUrl(item.imageUrl),
        quantity: item.quantity,
        reviewed: Boolean(item.reviewed),
        eligible,
      };
      this.setData({ loading: false, item: view });
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  onRetry() {
    void this.loadData();
  },

  onGoLogin() {
    ensureLogin();
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.redirectTo({ url: `${ROUTES.orderDetail}?orderNo=${encodeURIComponent(pageOrderNo)}` });
  },

  onRatingTap(e: WechatMiniprogram.TouchEvent) {
    const rating = Number(e.currentTarget.dataset.rating ?? 5);
    if (rating < 1 || rating > 5) return;
    this.setData({
      rating,
      stars: [1, 2, 3, 4, 5].map((value) => ({ value, active: value <= rating })),
      ratingLabel: REVIEW_RATING[rating] ?? '',
      formError: '',
    });
  },

  onContentInput(e: WechatMiniprogram.Input) {
    this.setData({ content: e.detail.value ?? '', formError: '' });
  },

  onImagesChange(e: WechatMiniprogram.CustomEvent<{ images: string[] }>) {
    this.setData({ images: e.detail?.images ?? [], formError: '' });
  },

  onAnonymousToggle() {
    this.setData({ anonymous: !this.data.anonymous });
  },

  async onSubmit() {
    if (this.data.submitting || !pageItem) return;
    const rating = Number(this.data.rating) || 0;
    const content = String(this.data.content ?? '').trim();
    const images = this.data.images as string[];
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      showToast('请选择 1-5 星评分');
      return;
    }
    if (content.length > 500) {
      showToast('评价内容不能超过 500 字');
      return;
    }
    if (images.length > 9) {
      showToast('评价图片最多 9 张');
      return;
    }
    const body: CreateReviewRequest = {
      orderItemId: pageItem.id,
      rating,
      content,
      images,
      isAnonymous: Boolean(this.data.anonymous),
    };
    this.setData({ submitting: true, formError: '' });
    try {
      const result = await request<{ id: number; message: string }>('/api/portal/reviews', {
        method: 'POST',
        data: body,
      });
      this.setData({ submitting: false });
      showSuccess(result?.message || '评价成功');
      setTimeout(() => {
        if (getCurrentPages().length > 1) wx.navigateBack();
        else wx.redirectTo({ url: `${ROUTES.orderDetail}?orderNo=${encodeURIComponent(pageOrderNo)}` });
      }, 500);
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ submitting: false, formError: message });
      showError(error);
    }
  },
});
