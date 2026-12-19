import { ApiError, getErrorMessage, request } from '../../../services/request';
import type { FloorRenderDto, ProductCardDto, TopicResponse } from '../../../types/api';
import {
  goAnnouncement,
  goProductList,
  navigateByLink,
} from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface BannerView {
  id: number;
  title: string;
  image: string;
  linkType: number;
  linkValue: string;
}

interface NavView {
  title: string;
  icon: string;
  hasIcon: boolean;
  linkType: number;
  linkValue: string;
}

interface AnnouncementView {
  id: number;
  title: string;
  isTop: boolean;
}

interface TopicFloorView {
  id: number;
  type: number;
  title: string;
  name: string;
  banners: BannerView[];
  navItems: NavView[];
  products: ProductCardDto[];
  announcements: AnnouncementView[];
}

interface TopicView {
  code: string;
  title: string;
  cover: string;
  hasCover: boolean;
  shareTitle: string;
  shareDesc: string;
  floors: TopicFloorView[];
}

let currentCode = '';

function isImagePath(value: string): boolean {
  return /^(https?:\/\/|\/)/i.test((value ?? '').trim());
}

function mapFloor(floor: FloorRenderDto): TopicFloorView {
  return {
    id: floor.id,
    type: floor.type,
    title: floor.title || '',
    name: floor.name || '',
    banners: (floor.banners ?? []).map((banner) => ({
      id: banner.id,
      title: banner.title || '',
      image: resolveMediaUrl(banner.imageUrl),
      linkType: banner.linkType,
      linkValue: banner.linkValue || '',
    })),
    navItems: (floor.navItems ?? []).map((item) => ({
      title: item.title || '',
      icon: isImagePath(item.icon) ? resolveMediaUrl(item.icon) : '',
      hasIcon: isImagePath(item.icon),
      linkType: item.linkType,
      linkValue: item.linkValue || '',
    })),
    products: floor.products ?? [],
    announcements: (floor.announcements ?? []).map((item) => ({
      id: item.id,
      title: item.title || '',
      isTop: Boolean(item.isTop),
    })),
  };
}

Page({
  data: {
    loading: true,
    error: '',
    notFound: false,
    view: null as TopicView | null,
  },

  onLoad(options: Record<string, string | undefined>) {
    currentCode = (options?.code ?? '').trim();
    if (!currentCode) {
      this.setData({ loading: false, notFound: true });
      return;
    }
    void this.loadTopic(true);
  },

  onPullDownRefresh() {
    if (!currentCode) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadTopic(false).finally(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    const view = this.data.view as TopicView | null;
    return {
      title: view?.shareTitle || view?.title || 'Sylvie 精选专题',
      path: `/pkg-content/pages/topic/index?code=${encodeURIComponent(currentCode)}&from=share`,
      imageUrl: view?.cover || '',
    };
  },

  onShareTimeline() {
    const view = this.data.view as TopicView | null;
    return {
      title: view?.shareTitle || view?.title || 'Sylvie 精选专题',
      query: `code=${encodeURIComponent(currentCode)}&from=share`,
      imageUrl: view?.cover || '',
    };
  },

  async loadTopic(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const data = await request<TopicResponse>(
        `/api/portal/topics/${encodeURIComponent(currentCode)}`,
        { auth: false },
      );
      const floors = (data.floors ?? [])
        .filter((floor) => floor.type === 0 || floor.type === 1 || floor.type === 3 || floor.type === 4)
        .map(mapFloor);
      const view: TopicView = {
        code: data.code || currentCode,
        title: data.title || '精选专题',
        cover: resolveMediaUrl(data.coverUrl),
        hasCover: Boolean(data.coverUrl),
        shareTitle: data.shareTitle || data.title || 'Sylvie 精选专题',
        shareDesc: data.shareDesc || '',
        floors,
      };
      this.setData({ view, loading: false, error: '', notFound: false });
      try {
        wx.setNavigationBarTitle({ title: view.title });
      } catch {
        // 忽略标题设置异常
      }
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
    void this.loadTopic(true);
  },

  onGoAll() {
    goProductList({ title: '全部商品' });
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

  onAnnouncementTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (id) goAnnouncement(id);
  },

  onFloorMoreTap() {
    goProductList({ sort: 'default', title: '专题商品' });
  },
});
