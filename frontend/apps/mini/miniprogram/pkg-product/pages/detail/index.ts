import { ensureLogin } from '../../../services/auth';
import {
  addCartItem,
  addGuestCartItem,
  applyCartView,
  syncCartBadge,
} from '../../../services/cart';
import {
  ApiError,
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import { trackPageView } from '../../../services/track';
import { previewImages } from '../../../services/upload';
import { getApiBaseUrl } from '../../../config';
import type {
  ArrivalSubscribeResultDto,
  FavoriteDto,
  ProductCardDto,
  ProductDetailDto,
  QuestionDto,
  ReviewSummaryDto,
  SkuDto,
} from '../../../types/api';
import { getProductTagTone } from '../../../utils/constants';
import { formatMoney, yuanToCents } from '../../../utils/format';
import { goCart, goProduct, navigateTo, ROUTES } from '../../../utils/navigate';
import {
  findMatchedSku,
  getInitialSelection,
  getSkuDisplayName,
  isSelectionComplete,
} from '../../../utils/sku';
import { resolveMediaUrl } from '../../../utils/url';

interface SlideView {
  type: 'image' | 'video';
  url: string;
  poster: string;
}

interface TagView {
  label: string;
  tone: string;
}

interface AttributeRow {
  name: string;
  value: string;
}

interface RatingBar {
  star: number;
  count: number;
  percent: number;
}

interface ReviewSummaryView {
  reviewCount: number;
  goodRateText: string;
  withImageCount: number;
  bars: RatingBar[];
}

interface QuestionView {
  id: number;
  content: string;
  userNickname: string;
  answerCount: number;
  firstAnswer: string;
  firstAnswerMerchant: boolean;
}

interface ProductView {
  id: number;
  name: string;
  subtitle: string;
  productNo: string;
  brandName: string;
  categoryName: string;
  categoryId: number;
  mainImage: string;
  images: string[];
  videoUrl: string;
  priceMin: string;
  priceMax: string;
  marketPriceText: string;
  isRange: boolean;
  tags: TagView[];
  serviceTags: string[];
  soldOut: boolean;
  offshelf: boolean;
  attributes: AttributeRow[];
  packingList: string[];
  detailHtml: string;
  detailImages: string[];
  hasDetail: boolean;
  reviewSummary: ReviewSummaryView;
}

function dedupeImages(product: ProductDetailDto): string[] {
  const list: string[] = [];
  const push = (raw?: string) => {
    const url = resolveMediaUrl(raw);
    if (url && !list.includes(url)) list.push(url);
  };
  push(product.mainImage);
  for (const image of product.images ?? []) push(image);
  return list;
}

function formatGoodRate(raw: string | null | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return '0%';
  const normalized = value.includes('.') ? value.replace(/\.?0+$/, '') : value;
  return `${normalized || '0'}%`;
}

function buildReviewSummary(summary: ReviewSummaryDto | null | undefined): ReviewSummaryView {
  const counts = summary?.ratingCounts ?? {};
  const reviewCount = summary?.reviewCount ?? 0;
  let totalRated = 0;
  for (let star = 1; star <= 5; star += 1) totalRated += counts[String(star)] ?? 0;
  const bars: RatingBar[] = [5, 4, 3, 2, 1].map((star) => {
    const count = counts[String(star)] ?? 0;
    return {
      star,
      count,
      percent: totalRated > 0 ? Math.round((count * 100) / totalRated) : 0,
    };
  });
  return {
    reviewCount,
    goodRateText: formatGoodRate(summary?.goodRate),
    withImageCount: summary?.withImageCount ?? 0,
    bars,
  };
}

function sanitizeAndResolveHtml(html: string): string {
  const raw = (html ?? '').trim();
  if (!raw) return '';
  const base = getApiBaseUrl();
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(src|href)=["'](\/(?!\/)[^"']*)["']/gi, (_m, attr: string, path: string) => `${attr}="${base}${path}"`);
}

function buildProductView(product: ProductDetailDto): ProductView {
  const images = dedupeImages(product);
  const tags: TagView[] = (product.tags ?? [])
    .filter(Boolean)
    .slice(0, 3)
    .map((label) => ({ label, tone: getProductTagTone(label) }));
  if (tags.length === 0) {
    if (product.isNew) tags.push({ label: '新品', tone: 'brand' });
    if (product.isHot) tags.push({ label: '热销', tone: 'danger' });
  }

  const rows: AttributeRow[] = [];
  if (product.productNo) rows.push({ name: '商品编号', value: product.productNo });
  if (product.brandName) rows.push({ name: '品牌', value: product.brandName });
  if (product.categoryName) rows.push({ name: '类目', value: product.categoryName });
  for (const attr of product.attributes ?? []) {
    if (attr.name && attr.value) rows.push({ name: attr.name, value: attr.value });
  }

  const packingList = (product.attributes ?? [])
    .filter((attr) => attr.name.includes('包装'))
    .flatMap((attr) => attr.value.split(/[、,，\n]/))
    .map((item) => item.trim())
    .filter(Boolean);

  const detailHtml = sanitizeAndResolveHtml(product.detailHtml);
  const detailImages = (product.detailImages ?? [])
    .map((url) => resolveMediaUrl(url))
    .filter(Boolean);
  const marketCents = yuanToCents(product.marketPrice);
  const priceMinCents = yuanToCents(product.priceMin);

  return {
    id: product.id,
    name: product.name || '',
    subtitle: product.subtitle || '',
    productNo: product.productNo || '',
    brandName: product.brandName || '',
    categoryName: product.categoryName || '',
    categoryId: product.categoryId ?? 0,
    mainImage: images[0] ?? '',
    images,
    videoUrl: resolveMediaUrl(product.videoUrl),
    priceMin: product.priceMin || '0.00',
    priceMax: product.priceMax || product.priceMin || '0.00',
    marketPriceText: marketCents > priceMinCents && marketCents > 0 ? formatMoney(product.marketPrice) : '',
    isRange: yuanToCents(product.priceMax) > priceMinCents,
    tags,
    serviceTags: (product.serviceTags ?? []).filter(Boolean),
    soldOut: Boolean(product.soldOut),
    offshelf: product.status !== 1,
    attributes: rows,
    packingList,
    detailHtml,
    detailImages,
    hasDetail: Boolean(detailHtml) || detailImages.length > 0,
    reviewSummary: buildReviewSummary(product.reviewSummary),
  };
}

function buildQuestionViews(list: QuestionDto[]): QuestionView[] {
  return list.slice(0, 2).map((item) => {
    const answer = (item.answers ?? [])[0];
    return {
      id: item.id,
      content: item.content || '',
      userNickname: item.isAnonymous ? '匿名用户' : item.userNickname || '用户',
      answerCount: item.answerCount ?? (item.answers ?? []).length,
      firstAnswer: answer?.content || '',
      firstAnswerMerchant: Boolean(answer?.isMerchant),
    };
  });
}

let pageProductId = 0;
let pageShareOptions: Record<string, string | undefined> = {};
let pageTracked = false;

Page({
  data: {
    loading: true,
    error: '',
    notFound: false,
    product: null as ProductDetailDto | null,
    view: null as ProductView | null,
    slides: [] as SlideView[],
    currentSlide: 0,
    popupVisible: false,
    popupAction: 'cart' as 'cart' | 'buy' | 'select',
    popupConfirmText: '加入购物车',
    selectedSkuId: 0,
    selectedQuantity: 1,
    selectedSummary: '请选择规格',
    hasSelectedSku: false,
    favorited: false,
    favoriteBusy: false,
    arrivalSubscribed: false,
    subscribing: false,
    questions: [] as QuestionView[],
    questionTotal: 0,
    recommendations: [] as ProductCardDto[],
    cartCount: 0,
  },

  onLoad(options: Record<string, string | undefined>) {
    pageTracked = false;
    pageShareOptions = options ?? {};
    const id = Number(options?.id ?? 0);
    pageProductId = Number.isFinite(id) && id > 0 ? Math.trunc(id) : 0;
    if (!pageProductId) {
      this.setData({ loading: false, notFound: true });
      return;
    }
    void this.loadDetail(true);
  },

  onShow() {
    void syncCartBadge().then((count) => {
      this.setData({ cartCount: count });
    });
    if (!pageTracked && pageProductId > 0) {
      pageTracked = true;
      trackPageView({
        route: 'pkg-product/pages/detail/index',
        options: pageShareOptions,
        productId: pageProductId,
      });
    }
  },

  async loadDetail(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const product = await request<ProductDetailDto>(`/api/portal/products/${pageProductId}`, {
        auth: false,
      });
      const view = buildProductView(product);
      const slideList: SlideView[] = [];
      if (view.videoUrl) {
        slideList.push({ type: 'video', url: view.videoUrl, poster: view.mainImage });
      }
      view.images.forEach((url) => slideList.push({ type: 'image', url, poster: '' }));

      let selectedSkuId = 0;
      const selectedQuantity = 1;
      let selectedSummary = '请选择规格';
      let hasSelectedSku = false;
      const specs = product.specs ?? [];
      const skus = product.skus ?? [];
      const initial = getInitialSelection(specs, skus);
      let matched: SkuDto | null = null;
      if (specs.length === 0) {
        matched = findMatchedSku(specs, skus, {});
      } else if (isSelectionComplete(specs, initial)) {
        matched = findMatchedSku(specs, skus, initial);
      }
      if (matched) {
        selectedSkuId = matched.id;
        hasSelectedSku = true;
        selectedSummary = getSkuDisplayName(matched);
      }
      if (specs.length === 0 && !matched) {
        selectedSummary = '请选择规格';
      }

      this.setData({
        product,
        view,
        slides: slideList,
        currentSlide: 0,
        loading: false,
        error: '',
        notFound: false,
        selectedSkuId,
        selectedQuantity,
        selectedSummary,
        hasSelectedSku,
        arrivalSubscribed: false,
      });

      try {
        wx.setNavigationBarTitle({ title: product.name || '商品详情' });
      } catch {
        // 忽略标题设置异常
      }

      void this.loadFavoriteState();
      void this.loadQuestions();
      void this.loadRecommendations();
      if (isLoggedIn()) this.recordFootprint();
    } catch (error) {
      const notFound = error instanceof ApiError && (error.status === 404 || error.code === 30001);
      this.setData({
        loading: false,
        notFound,
        error: notFound ? '' : getErrorMessage(error),
      });
    }
  },

  recordFootprint() {
    void request<null>('/api/portal/member/footprints', {
      method: 'POST',
      data: { productId: pageProductId },
    }).catch(() => undefined);
  },

  async loadFavoriteState() {
    if (!isLoggedIn()) {
      this.setData({ favorited: false });
      return;
    }
    try {
      const data = await request<{ list: FavoriteDto[] }>('/api/portal/member/favorites', {
        params: { page: 1, size: 100 },
      });
      const favorited = (data.list ?? []).some((item) => item.productId === pageProductId);
      this.setData({ favorited });
    } catch {
      // 收藏状态加载失败不阻塞主流程
    }
  },

  async loadQuestions() {
    try {
      const data = await request<{ list: QuestionDto[]; total: number }>(
        `/api/portal/products/${pageProductId}/questions`,
        { auth: false, params: { page: 1, size: 2 } },
      );
      this.setData({
        questions: buildQuestionViews(data.list ?? []),
        questionTotal: data.total ?? 0,
      });
    } catch {
      // 问答加载失败静默忽略
    }
  },

  async loadRecommendations() {
    try {
      const list = await request<ProductCardDto[]>('/api/portal/products/recommend', {
        auth: false,
        params: { type: 'hot', limit: 9 },
      });
      this.setData({
        recommendations: (list ?? []).filter((item) => item.id !== pageProductId).slice(0, 8),
      });
    } catch {
      // 推荐位加载失败静默忽略
    }
  },

  onRetry() {
    if (!pageProductId) return;
    void this.loadDetail(true);
  },

  onGoAll() {
    navigateTo(ROUTES.productList);
  },

  onGoHome() {
    wx.switchTab({ url: ROUTES.home });
  },

  onGoCart() {
    goCart();
  },

  onGoCategory() {
    const view = this.data.view as ProductView | null;
    if (!view?.categoryId) {
      wx.switchTab({ url: ROUTES.category });
      return;
    }
    const app = getApp<IAppOption>();
    if (app?.globalData) app.globalData.pendingCategoryId = view.categoryId;
    wx.switchTab({ url: ROUTES.category });
  },

  onSlideChange(e: WechatMiniprogram.SwiperChange) {
    this.setData({ currentSlide: Number(e.detail.current ?? 0) });
  },

  onPreviewSlide(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index ?? 0);
    const slides = this.data.slides as SlideView[];
    const slide = slides[index];
    if (!slide || slide.type !== 'image') return;
    const view = this.data.view as ProductView | null;
    if (!view) return;
    const imageIndex = slides.slice(0, index).filter((item) => item.type === 'image').length;
    previewImages(view.images, imageIndex);
  },

  openPopup(action: 'cart' | 'buy' | 'select') {
    const product = this.data.product as ProductDetailDto | null;
    if (!product) return;
    if (product.status !== 1) {
      showToast('商品已下架');
      return;
    }
    this.setData({
      popupVisible: true,
      popupAction: action,
      popupConfirmText:
        action === 'buy' ? '立即购买' : action === 'cart' ? '加入购物车' : '确定',
    });
  },

  onOpenSku() {
    this.openPopup('select');
  },

  onAddCartTap() {
    this.openPopup('cart');
  },

  onBuyTap() {
    this.openPopup('buy');
  },

  onArrivalTap() {
    this.openPopup('select');
  },

  onPopupClose() {
    this.setData({ popupVisible: false });
  },

  persistSelection(sku: SkuDto, quantity: number) {
    const summary = getSkuDisplayName(sku) || '默认规格';
    this.setData({
      selectedSkuId: sku.id,
      selectedQuantity: Math.max(1, quantity),
      selectedSummary: summary,
      hasSelectedSku: true,
    });
  },

  async onPopupConfirm(e: WechatMiniprogram.CustomEvent<{ sku: SkuDto; quantity: number }>) {
    const sku = e.detail?.sku;
    const quantity = Number(e.detail?.quantity ?? 1);
    if (!sku) return;
    const action = this.data.popupAction;
    this.persistSelection(sku, quantity);
    this.setData({ popupVisible: false });

    if (action === 'select') return;
    if (action === 'cart') {
      await this.addToCart(sku, quantity);
      return;
    }
    if (action === 'buy') {
      this.buyNow(sku, quantity);
    }
  },

  async onPopupArrival(e: WechatMiniprogram.CustomEvent<{ sku: SkuDto }>) {
    const sku = e.detail?.sku;
    this.setData({ popupVisible: false });
    if (!sku) return;
    if (!ensureLogin()) return;
    await this.subscribeArrival(sku.id);
  },

  async subscribeArrival(skuId: number) {
    if (this.data.subscribing || !pageProductId) return;
    this.setData({ subscribing: true });
    try {
      const result = await request<ArrivalSubscribeResultDto>(
        `/api/portal/products/${pageProductId}/arrival-subscribe`,
        { method: 'POST', data: { skuId } },
      );
      this.setData({ arrivalSubscribed: true });
      showSuccess(result?.subscribed === false ? '已订阅到货提醒' : '已订阅到货提醒');
      if (result?.message) {
        setTimeout(() => showToast(result.message), 1600);
      }
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ subscribing: false });
    }
  },

  async addToCart(sku: SkuDto, quantity: number) {
    const product = this.data.product as ProductDetailDto | null;
    const view = this.data.view as ProductView | null;
    if (!product || !view) return;
    const skuName = getSkuDisplayName(sku);
    const imageRaw = sku.imageUrl || product.mainImage || view.mainImage;

    if (!isLoggedIn()) {
      try {
        addGuestCartItem({
          skuId: sku.id,
          productId: product.id,
          productName: product.name,
          skuName,
          specValues: sku.specValues ?? {},
          imageUrl: imageRaw,
          price: sku.effectivePrice,
          originalPrice: sku.marketPrice || sku.price,
          quantity,
        });
        const count = await syncCartBadge();
        this.setData({ cartCount: count });
        showSuccess('已加入购物车');
      } catch (error) {
        showError(error);
      }
      return;
    }

    try {
      const cart = await addCartItem(sku.id, quantity);
      applyCartView(cart);
      const count = cart.summary?.totalQuantity ?? cart.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
      this.setData({ cartCount: count });
      showSuccess('已加入购物车');
    } catch (error) {
      showError(error);
      void this.loadDetail(false);
    }
  },

  buyNow(sku: SkuDto, quantity: number) {
    const url = `${ROUTES.checkout}?skuId=${sku.id}&quantity=${quantity}`;
    if (!ensureLogin()) {
      const app = getApp<IAppOption>();
      if (app?.globalData) app.globalData.pendingRedirect = url;
      return;
    }
    navigateTo(url);
  },

  async onFavoriteTap() {
    if (!ensureLogin()) return;
    if (this.data.favoriteBusy || !pageProductId) return;
    this.setData({ favoriteBusy: true });
    try {
      if (this.data.favorited) {
        await request<unknown>(`/api/portal/member/favorites/${pageProductId}`, {
          method: 'DELETE',
        });
        this.setData({ favorited: false });
        showSuccess('已取消收藏');
      } else {
        await request<unknown>(`/api/portal/member/favorites/${pageProductId}`, {
          method: 'POST',
        });
        this.setData({ favorited: true });
        showSuccess('已收藏');
      }
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ favoriteBusy: false });
    }
  },

  onGoReviews() {
    if (!pageProductId) return;
    wx.navigateTo({ url: `${ROUTES.reviews}?productId=${pageProductId}` });
  },

  onGoQuestions() {
    if (!pageProductId) return;
    wx.navigateTo({ url: `${ROUTES.questions}?productId=${pageProductId}` });
  },

  onAskTap() {
    if (!pageProductId) return;
    wx.navigateTo({ url: `${ROUTES.questions}?productId=${pageProductId}&focus=1` });
  },

  onRecommendTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (id) goProduct(id);
  },

  onShareAppMessage() {
    const view = this.data.view as ProductView | null;
    return {
      title: view?.name || 'Sylvie 商城',
      path: `/pkg-product/pages/detail/index?id=${pageProductId}&from=share`,
      imageUrl: view?.mainImage || '',
    };
  },

  onShareTimeline() {
    const view = this.data.view as ProductView | null;
    return {
      title: view?.name || 'Sylvie 商城',
      query: `id=${pageProductId}&from=share`,
      imageUrl: view?.mainImage || '',
    };
  },
});
