import { request, getErrorMessage } from '../../services/request';
import { syncCartBadge } from '../../services/cart';
import { trackPageView } from '../../services/track';
import type {
  FloorRenderDto,
  HomeAnnouncementDto,
  HomeFloorsResponse,
  ProductCardDto,
  TopicRefDto,
} from '../../types/api';
import { goAnnouncement, goProductList, goSearch, navigateByLink } from '../../utils/navigate';
import { resolveMediaUrl } from '../../utils/url';

const HOME_CACHE_KEY = 'sylvie_mini_home_cache_v1';
const HOME_CACHE_TTL = 10 * 60 * 1000;

interface BannerView {
  id: number;
  title: string;
  image: string;
  linkType: number;
  linkValue: string;
  tone: string;
}

interface NavView {
  title: string;
  icon: string;
  hasIcon: boolean;
  linkType: number;
  linkValue: string;
}

interface TopicView {
  code: string;
  title: string;
  subtitle: string;
  image: string;
}

interface FloorView {
  id: number;
  type: number;
  title: string;
  name: string;
  subtitle: string;
  banners: BannerView[];
  navItems: NavView[];
  topic: TopicView | null;
  products: ProductCardDto[];
  moreSort: string;
  moreLabel: string;
}

interface AnnouncementView {
  id: number;
  title: string;
  isTop: boolean;
}

interface HomeData {
  floors: FloorView[];
  announcements: AnnouncementView[];
  recommendations: ProductCardDto[];
  updatedAt: number;
}

const BANNER_TONES = ['sunrise', 'ocean', 'violet', 'ember'];

function isImagePath(value: string): boolean {
  return /^(https?:\/\/|\/)/i.test((value ?? '').trim());
}

function resolveMoreSort(floor: FloorRenderDto): { sort: string; label: string } {
  const text = `${floor.title ?? ''} ${floor.name ?? ''}`;
  if (text.includes('新品')) return { sort: 'newest', label: '查看全部' };
  if (text.includes('热销') || text.includes('热卖')) return { sort: 'sales', label: '查看全部' };
  return { sort: 'default', label: '查看全部' };
}

function mapFloor(floor: FloorRenderDto): FloorView {
  const more = resolveMoreSort(floor);
  return {
    id: floor.id,
    type: floor.type,
    title: floor.title || '',
    name: floor.name || '',
    subtitle: floor.subtitle || '',
    banners: (floor.banners ?? []).map((banner, index) => ({
      id: banner.id,
      title: banner.title || '',
      image: resolveMediaUrl(banner.imageUrl),
      linkType: banner.linkType,
      linkValue: banner.linkValue || '',
      tone: BANNER_TONES[index % BANNER_TONES.length] ?? 'sunrise',
    })),
    navItems: (floor.navItems ?? []).map((item) => ({
      title: item.title || '',
      icon: isImagePath(item.icon) ? resolveMediaUrl(item.icon) : '',
      hasIcon: isImagePath(item.icon),
      linkType: item.linkType,
      linkValue: item.linkValue || '',
    })),
    topic: floor.topic ? mapTopic(floor.topic) : null,
    products: floor.products ?? [],
    moreSort: more.sort,
    moreLabel: more.label,
  };
}

function mapTopic(topic: TopicRefDto): TopicView {
  return {
    code: topic.code || '',
    title: topic.title || '',
    subtitle: topic.subtitle || '',
    image: resolveMediaUrl(topic.image),
  };
}

function toAnnouncementViews(
  list: HomeAnnouncementDto[] | undefined,
  fallback: HomeAnnouncementDto[] | undefined,
): AnnouncementView[] {
  const source = list && list.length > 0 ? list : fallback ?? [];
  return source.slice(0, 6).map((item) => ({
    id: item.id,
    title: item.title || '',
    isTop: Boolean(item.isTop),
  }));
}

function buildHomeData(response: HomeFloorsResponse, recommendations: ProductCardDto[]): HomeData {
  const floorAnnouncements = response.floors.find((floor) => floor.type === 4)?.announcements ?? [];
  const top = toAnnouncementViews(response.announcements, floorAnnouncements);
  const hasTop = top.length > 0;
  const floors = response.floors
    .filter((floor) => (hasTop ? floor.type !== 4 : true))
    .map(mapFloor);
  return {
    floors,
    announcements: top,
    recommendations: recommendations ?? [],
    updatedAt: Date.now(),
  };
}

function readCache(): HomeData | null {
  try {
    const raw = wx.getStorageSync(HOME_CACHE_KEY) as HomeData | string | null;
    if (!raw || typeof raw !== 'object') return null;
    if (!Array.isArray(raw.floors)) return null;
    if (!raw.updatedAt || Date.now() - raw.updatedAt > HOME_CACHE_TTL) return null;
    return raw;
  } catch {
    return null;
  }
}

function writeCache(data: HomeData): void {
  try {
    wx.setStorageSync(HOME_CACHE_KEY, data);
  } catch {
    // 缓存失败不影响展示
  }
}

Page({
  data: {
    loading: true,
    refreshing: false,
    error: '',
    floors: [] as FloorView[],
    announcements: [] as AnnouncementView[],
    recommendations: [] as ProductCardDto[],
    usingCache: false,
  },

  onLoad() {
    const cached = readCache();
    if (cached) {
      this.setData({
        floors: cached.floors,
        announcements: cached.announcements,
        recommendations: cached.recommendations,
        loading: false,
        usingCache: true,
      });
    }
    void this.loadHome(!cached);
  },

  onShow() {
    trackPageView({ route: 'pages/home/index' });
    void syncCartBadge();
  },

  onPullDownRefresh() {
    this.setData({ refreshing: true });
    void this.loadHome(false).finally(() => {
      this.setData({ refreshing: false });
      wx.stopPullDownRefresh();
    });
  },

  onShareAppMessage() {
    return {
      title: 'Sylvie 商城 · 精选科技好物',
      path: '/pages/home/index?from=share',
    };
  },

  async loadHome(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const [home, recommendations] = await Promise.all([
        request<HomeFloorsResponse>('/api/portal/home/floors', { auth: false }),
        request<ProductCardDto[]>('/api/portal/products/recommend', {
          auth: false,
          params: { type: 'forYou', limit: 12 },
        }).catch(() => [] as ProductCardDto[]),
      ]);
      const data = buildHomeData(home, recommendations);
      writeCache(data);
      this.setData({
        floors: data.floors,
        announcements: data.announcements,
        recommendations: data.recommendations,
        loading: false,
        error: '',
        usingCache: false,
      });
    } catch (error) {
      const cached = readCache();
      if (cached) {
        this.setData({
          floors: cached.floors,
          announcements: cached.announcements,
          recommendations: cached.recommendations,
          loading: false,
          usingCache: true,
          error: '',
        });
        return;
      }
      this.setData({
        loading: false,
        error: getErrorMessage(error),
      });
    }
  },

  onRetry() {
    void this.loadHome(true);
  },

  onSearchTap() {
    goSearch();
  },

  onAnnouncementTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (id) goAnnouncement(id);
  },

  onBannerTap(e: WechatMiniprogram.TouchEvent) {
    const linkType = Number(e.currentTarget.dataset.linkType ?? 0);
    const linkValue = String(e.currentTarget.dataset.linkValue ?? '');
    navigateByLink(linkType, linkValue);
  },

  onNavTap(e: WechatMiniprogram.TouchEvent) {
    const linkType = Number(e.currentTarget.dataset.linkType ?? 0);
    const linkValue = String(e.currentTarget.dataset.linkValue ?? '');
    navigateByLink(linkType, linkValue);
  },

  onTopicTap(e: WechatMiniprogram.TouchEvent) {
    const code = String(e.currentTarget.dataset.code ?? '');
    if (!code) return;
    wx.navigateTo({ url: `/pkg-content/pages/topic/index?code=${encodeURIComponent(code)}` });
  },

  onFloorMoreTap(e: WechatMiniprogram.TouchEvent) {
    const sort = String(e.currentTarget.dataset.sort ?? 'default');
    const title = String(e.currentTarget.dataset.title ?? '');
    goProductList({ sort, title: title || '全部商品' });
  },

  onGoAll() {
    goProductList({ title: '全部商品' });
  },

});
