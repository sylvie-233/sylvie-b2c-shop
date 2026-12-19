import { getErrorMessage, request, showToast } from '../../../services/request';
import { trackPageView } from '../../../services/track';
import type {
  BrandDto,
  CategoryAttributeDto,
  PageProductCardDto,
  ProductCardDto,
} from '../../../types/api';
import { yuanToCents } from '../../../utils/format';
import { goSearch } from '../../../utils/navigate';

type SortKey = 'default' | 'sales' | 'priceAsc' | 'priceDesc' | 'newest';

const PAGE_SIZE = 20;
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/;

interface BrandView {
  id: number;
  name: string;
  selected: boolean;
}

interface AttrValueView {
  value: string;
  selected: boolean;
}

interface AttrFilterView {
  id: number;
  name: string;
  values: AttrValueView[];
}

interface LoadParams {
  page: number;
  size: number;
  sort: SortKey;
  keyword?: string;
  categoryId?: number;
  brandId?: number;
  minPrice?: string;
  maxPrice?: string;
  attrs?: string;
}

let brandList: BrandDto[] = [];
let attributeList: CategoryAttributeDto[] = [];
let brandsLoaded = false;
let attrsLoaded = false;
let tracked = false;

function cloneAttrs(source: Record<number, string[]>): Record<number, string[]> {
  const next: Record<number, string[]> = {};
  for (const [key, values] of Object.entries(source)) {
    next[Number(key)] = [...values];
  }
  return next;
}

function serializeAttrs(attrs: Record<number, string[]>): string {
  const parts: string[] = [];
  for (const id of Object.keys(attrs).map(Number).sort((a, b) => a - b)) {
    for (const value of attrs[id] ?? []) {
      if (value.trim()) parts.push(`${id}:${value}`);
    }
  }
  return parts.join(',');
}

function buildBrandViews(selectedId: number): BrandView[] {
  return brandList.map((brand) => ({
    id: brand.id,
    name: brand.name,
    selected: brand.id === selectedId,
  }));
}

function buildAttrViews(draftAttrs: Record<number, string[]>): AttrFilterView[] {
  return [...attributeList]
    .filter((attr) => attr.isFilter && (attr.values ?? []).length > 0)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id - b.id)
    .map((attr) => ({
      id: attr.id,
      name: attr.name,
      values: (attr.values ?? [])
        .slice()
        .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id - b.id)
        .map((item) => ({
          value: item.value,
          selected: (draftAttrs[attr.id] ?? []).includes(item.value),
        })),
    }));
}

function normalizeSort(raw: string | undefined): SortKey {
  if (raw === 'sales' || raw === 'priceAsc' || raw === 'priceDesc' || raw === 'newest') {
    return raw;
  }
  return 'default';
}

Page({
  data: {
    loading: true,
    loadingMore: false,
    error: '',
    keyword: '',
    categoryId: 0,
    title: '',
    sort: 'default' as SortKey,
    products: [] as ProductCardDto[],
    total: 0,
    page: 1,
    hasMore: false,
    appliedBrandId: 0,
    appliedMinPrice: '',
    appliedMaxPrice: '',
    appliedAttrs: {} as Record<number, string[]>,
    filterTags: [] as string[],
    filterCount: 0,
    filterVisible: false,
    draftBrandId: 0,
    draftMinPrice: '',
    draftMaxPrice: '',
    draftAttrs: {} as Record<number, string[]>,
    brands: [] as BrandView[],
    attributes: [] as AttrFilterView[],
    brandsLoading: false,
    attrsLoading: false,
    filterError: '',
    showBackTop: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    tracked = false;
    brandsLoaded = false;
    attrsLoaded = false;
    brandList = [];
    attributeList = [];

    const keyword = (options?.keyword ?? '').trim().slice(0, 50);
    const categoryIdRaw = Number(options?.categoryId ?? 0);
    const categoryId = Number.isFinite(categoryIdRaw) && categoryIdRaw > 0 ? Math.trunc(categoryIdRaw) : 0;
    const title = (options?.title ?? '').trim();
    const sort = normalizeSort(options?.sort);

    this.setData({ keyword, categoryId, title, sort });
    const navTitle = keyword ? keyword : title || '商品列表';
    try {
      wx.setNavigationBarTitle({ title: navTitle });
    } catch {
      // 忽略标题设置异常
    }
    void this.loadProducts(true);
  },

  onShow() {
    if (!tracked) {
      tracked = true;
      trackPageView({ route: 'pkg-product/pages/list/index', options: { keyword: this.data.keyword } });
    }
  },

  onPullDownRefresh() {
    void this.loadProducts(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadProducts(false);
    }
  },

  buildParams(page: number): LoadParams {
    const params: LoadParams = {
      page,
      size: PAGE_SIZE,
      sort: this.data.sort as SortKey,
    };
    if (this.data.keyword) params.keyword = this.data.keyword;
    if (this.data.categoryId) params.categoryId = this.data.categoryId;
    if (this.data.appliedBrandId) params.brandId = this.data.appliedBrandId;
    if (this.data.appliedMinPrice) params.minPrice = this.data.appliedMinPrice;
    if (this.data.appliedMaxPrice) params.maxPrice = this.data.appliedMaxPrice;
    const attrs = serializeAttrs(this.data.appliedAttrs as Record<number, string[]>);
    if (attrs) params.attrs = attrs;
    return params;
  },

  async loadProducts(reset: boolean) {
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) {
      this.setData({ loading: true, error: '', showBackTop: false });
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    } else {
      this.setData({ loadingMore: true });
    }

    try {
      const data = await request<PageProductCardDto>('/api/portal/products', {
        auth: false,
        params: this.buildParams(nextPage) as unknown as Record<string, string | number | undefined>,
      });
      const incoming = data.list ?? [];
      const products = reset ? incoming : [...(this.data.products as ProductCardDto[]), ...incoming];
      const total = data.total ?? 0;
      this.setData({
        products,
        total,
        page: nextPage,
        hasMore: products.length < total,
        loading: false,
        loadingMore: false,
        error: '',
        showBackTop: nextPage >= 5 || this.data.showBackTop,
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
    void this.loadProducts(true);
  },

  onSortTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? '');
    let next: SortKey = 'default';
    if (key === 'sales') next = 'sales';
    else if (key === 'newest') next = 'newest';
    else if (key === 'price') {
      const current = this.data.sort as SortKey;
      next = current === 'priceAsc' ? 'priceDesc' : 'priceAsc';
    }
    if (next === this.data.sort) return;
    this.setData({ sort: next, page: 1 });
    void this.loadProducts(true);
  },

  onSearchTap() {
    goSearch(this.data.keyword || undefined);
  },

  onBackTop() {
    wx.pageScrollTo({ scrollTop: 0, duration: 280 });
  },

  onGoHome() {
    wx.switchTab({ url: '/pages/home/index' });
  },

  onEmptyAction() {
    if (this.data.filterCount > 0) {
      this.resetAppliedFilters();
      return;
    }
    if (this.data.keyword) {
      goSearch(this.data.keyword);
      return;
    }
    wx.switchTab({ url: '/pages/home/index' });
  },

  async loadFilterOptions() {
    const tasks: Array<Promise<void>> = [];
    if (!brandsLoaded) {
      this.setData({ brandsLoading: true });
      tasks.push(
        request<BrandDto[]>('/api/portal/brands', { auth: false })
          .then((list) => {
            brandList = list ?? [];
            brandsLoaded = true;
            this.setData({
              brands: buildBrandViews(this.data.draftBrandId as number),
              brandsLoading: false,
            });
          })
          .catch((error) => {
            this.setData({ brandsLoading: false, filterError: getErrorMessage(error) });
          }),
      );
    }
    if (this.data.categoryId && !attrsLoaded) {
      this.setData({ attrsLoading: true });
      tasks.push(
        request<CategoryAttributeDto[]>(`/api/portal/categories/${this.data.categoryId}/attributes`, {
          auth: false,
        })
          .then((list) => {
            attributeList = list ?? [];
            attrsLoaded = true;
            this.setData({
              attributes: buildAttrViews(this.data.draftAttrs as Record<number, string[]>),
              attrsLoading: false,
            });
          })
          .catch((error) => {
            this.setData({ attrsLoading: false, filterError: getErrorMessage(error) });
          }),
      );
    }
    if (tasks.length) await Promise.all(tasks);
  },

  onOpenFilter() {
    this.setData({
      filterVisible: true,
      draftBrandId: this.data.appliedBrandId,
      draftMinPrice: this.data.appliedMinPrice,
      draftMaxPrice: this.data.appliedMaxPrice,
      draftAttrs: cloneAttrs(this.data.appliedAttrs as Record<number, string[]>),
      brands: brandsLoaded ? buildBrandViews(this.data.appliedBrandId as number) : [],
      attributes: attrsLoaded
        ? buildAttrViews(cloneAttrs(this.data.appliedAttrs as Record<number, string[]>))
        : [],
      filterError: '',
    });
    void this.loadFilterOptions();
  },

  onCloseFilter() {
    this.setData({ filterVisible: false });
  },

  noop() {
    // 阻止点击弹层内容冒泡
  },

  onDraftBrandTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    const next = this.data.draftBrandId === id ? 0 : id;
    this.setData({ draftBrandId: next, brands: buildBrandViews(next) });
  },

  onDraftAttrTap(e: WechatMiniprogram.TouchEvent) {
    const attrId = Number(e.currentTarget.dataset.attrId ?? 0);
    const value = String(e.currentTarget.dataset.value ?? '');
    if (!attrId || !value) return;
    const draftAttrs = cloneAttrs(this.data.draftAttrs as Record<number, string[]>);
    const current = draftAttrs[attrId] ?? [];
    draftAttrs[attrId] = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    if (draftAttrs[attrId].length === 0) delete draftAttrs[attrId];
    this.setData({ draftAttrs, attributes: buildAttrViews(draftAttrs) });
  },

  onDraftMinInput(e: WechatMiniprogram.Input) {
    this.setData({ draftMinPrice: e.detail.value ?? '' });
  },

  onDraftMaxInput(e: WechatMiniprogram.Input) {
    this.setData({ draftMaxPrice: e.detail.value ?? '' });
  },

  onResetDraft() {
    this.setData({
      draftBrandId: 0,
      draftMinPrice: '',
      draftMaxPrice: '',
      draftAttrs: {},
      brands: brandsLoaded ? buildBrandViews(0) : [],
      attributes: attrsLoaded ? buildAttrViews({}) : [],
    });
  },

  buildFilterTags(
    brandId: number,
    minPrice: string,
    maxPrice: string,
    attrs: Record<number, string[]>,
  ): { tags: string[]; count: number } {
    const tags: string[] = [];
    let count = 0;
    if (brandId) {
      const brand = brandList.find((item) => item.id === brandId);
      if (brand) tags.push(brand.name);
      count += 1;
    }
    if (minPrice || maxPrice) {
      if (minPrice && maxPrice) tags.push(`¥${minPrice} - ¥${maxPrice}`);
      else if (minPrice) tags.push(`¥${minPrice} 以上`);
      else tags.push(`¥${maxPrice} 以下`);
      count += 1;
    }
    for (const [key, values] of Object.entries(attrs)) {
      const attr = attributeList.find((item) => item.id === Number(key));
      for (const value of values) {
        tags.push(attr ? `${attr.name}：${value}` : value);
        count += 1;
      }
    }
    return { tags, count };
  },

  resetAppliedFilters() {
    this.setData({
      appliedBrandId: 0,
      appliedMinPrice: '',
      appliedMaxPrice: '',
      appliedAttrs: {},
      filterTags: [],
      filterCount: 0,
    });
    void this.loadProducts(true);
  },

  onApplyFilter() {
    const min = String(this.data.draftMinPrice ?? '').trim();
    const max = String(this.data.draftMaxPrice ?? '').trim();
    if (min && !PRICE_PATTERN.test(min)) {
      showToast('请输入正确的最低价');
      return;
    }
    if (max && !PRICE_PATTERN.test(max)) {
      showToast('请输入正确的最高价');
      return;
    }
    if (min && max && yuanToCents(min) > yuanToCents(max)) {
      showToast('最低价不能高于最高价');
      return;
    }
    const attrs = cloneAttrs(this.data.draftAttrs as Record<number, string[]>);
    const brandId = Number(this.data.draftBrandId) || 0;
    const { tags, count } = this.buildFilterTags(brandId, min, max, attrs);
    this.setData({
      filterVisible: false,
      appliedBrandId: brandId,
      appliedMinPrice: min,
      appliedMaxPrice: max,
      appliedAttrs: attrs,
      filterTags: tags,
      filterCount: count,
      page: 1,
    });
    void this.loadProducts(true);
  },
});
