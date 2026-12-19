import { ensureLogin, fetchProfile, logout } from '../../services/auth';
import { syncCartBadge } from '../../services/cart';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../services/request';
import {
  clearSession,
  getCachedMember,
  isLoggedIn,
} from '../../services/session';
import type {
  CouponRecordDto,
  MemberProfileDto,
  OrderCountsResponse,
  UnreadCountDto,
} from '../../types/api';
import { maskMobile } from '../../utils/format';
import {
  goActivities,
  goCouponCenter,
  goHelp,
  goOrderList,
  goProductList,
  goService,
  navigateTo,
  ROUTES,
} from '../../utils/navigate';
import { resolveMediaUrl } from '../../utils/url';

interface OrderEntry {
  key: string;
  label: string;
  icon: string;
  status: number;
  afterSale: boolean;
  count: number;
}

interface AssetEntry {
  key: string;
  label: string;
  icon: string;
  value: string;
  url: string;
}

interface ProfileView {
  id: number;
  nickname: string;
  avatar: string;
  initial: string;
  maskedMobile: string;
  level: number;
  points: number;
}

const EMPTY_ORDER_COUNTS: Record<string, number> = {
  '0': 0,
  '1': 0,
  '2': 0,
  '3': 0,
  '4': 0,
  '5': 0,
};

function buildProfileView(member: MemberProfileDto | null): ProfileView | null {
  if (!member) return null;
  const nickname = member.nickname?.trim() || member.maskedMobile || 'Sylvie 会员';
  return {
    id: member.id,
    nickname,
    avatar: resolveMediaUrl(member.avatarUrl),
    initial: Array.from(nickname)[0]?.toUpperCase() ?? 'S',
    maskedMobile: member.maskedMobile || maskMobile(member.mobile),
    level: member.level || 1,
    points: member.pointsBalance ?? 0,
  };
}

function buildOrderEntries(counts: Record<string, number>): OrderEntry[] {
  return [
    { key: 'pay', label: '待付款', icon: 'wallet', status: 0, afterSale: false, count: counts['0'] ?? 0 },
    { key: 'ship', label: '待发货', icon: 'package', status: 1, afterSale: false, count: counts['1'] ?? 0 },
    { key: 'receive', label: '待收货', icon: 'truck', status: 2, afterSale: false, count: counts['2'] ?? 0 },
    { key: 'done', label: '已完成', icon: 'check-circle', status: 3, afterSale: false, count: counts['3'] ?? 0 },
    { key: 'aftersale', label: '售后', icon: 'refresh', status: 5, afterSale: true, count: counts['5'] ?? 0 },
  ];
}

function buildAssetEntries(profile: ProfileView | null, counts: {
  coupons: number;
  favorites: number;
  footprints: number;
}): AssetEntry[] {
  return [
    {
      key: 'points',
      label: '积分',
      icon: 'star',
      value: profile ? String(profile.points) : '0',
      url: ROUTES.points,
    },
    {
      key: 'coupons',
      label: '优惠券',
      icon: 'ticket',
      value: String(counts.coupons),
      url: ROUTES.coupons,
    },
    {
      key: 'favorites',
      label: '收藏',
      icon: 'heart',
      value: String(counts.favorites),
      url: `${ROUTES.collection}?tab=favorites`,
    },
    {
      key: 'footprints',
      label: '足迹',
      icon: 'clock',
      value: String(counts.footprints),
      url: `${ROUTES.collection}?tab=footprints`,
    },
  ];
}

Page({
  data: {
    loggedIn: false,
    loading: false,
    refreshing: false,
    profile: null as ProfileView | null,
    orders: buildOrderEntries(EMPTY_ORDER_COUNTS),
    assets: buildAssetEntries(null, { coupons: 0, favorites: 0, footprints: 0 }),
    unreadCount: 0,
  },

  onLoad() {
    this.syncFromCache();
  },

  onShow() {
    void syncCartBadge();
    const logged = isLoggedIn();
    this.setData({ loggedIn: logged });
    this.syncFromCache();
    if (logged) {
      void this.loadDashboard(true);
    } else {
      this.resetStats();
    }
  },

  onPullDownRefresh() {
    const logged = isLoggedIn();
    if (!logged) {
      wx.stopPullDownRefresh();
      return;
    }
    this.setData({ refreshing: true });
    void this.loadDashboard(false).finally(() => {
      this.setData({ refreshing: false });
      wx.stopPullDownRefresh();
    });
  },

  syncFromCache() {
    if (!isLoggedIn()) {
      this.setData({ profile: null });
      return;
    }
    const cached = getCachedMember();
    if (cached) {
      const profile = buildProfileView(cached);
      this.setData({ profile });
      this.updateAssetValues(profile, null);
    }
  },

  resetStats() {
    this.setData({
      profile: null,
      orders: buildOrderEntries(EMPTY_ORDER_COUNTS),
      assets: buildAssetEntries(null, { coupons: 0, favorites: 0, footprints: 0 }),
      unreadCount: 0,
    });
  },

  updateAssetValues(
    profile: ProfileView | null,
    counts: { coupons: number; favorites: number; footprints: number } | null,
  ) {
    const current = counts ?? {
      coupons: Number(this.data.assets?.[1]?.value ?? 0) || 0,
      favorites: Number(this.data.assets?.[2]?.value ?? 0) || 0,
      footprints: Number(this.data.assets?.[3]?.value ?? 0) || 0,
    };
    this.setData({ assets: buildAssetEntries(profile, current) });
  },

  async loadDashboard(soft: boolean) {
    if (!isLoggedIn()) return;
    if (!soft) this.setData({ loading: true });

    const results = await Promise.allSettled([
      fetchProfile(),
      request<OrderCountsResponse>('/api/portal/orders/counts'),
      request<UnreadCountDto>('/api/portal/member/messages/unread-count'),
      request<CouponRecordDto[]>('/api/portal/coupons/my', { params: { status: 0 } }),
      request<{ total: number }>('/api/portal/member/favorites', { params: { page: 1, size: 1 } }),
      request<{ total: number }>('/api/portal/member/footprints', { params: { page: 1, size: 1 } }),
    ]);

    if (!isLoggedIn()) {
      this.resetStats();
      this.setData({ loggedIn: false, loading: false });
      return;
    }

    const [profileRes, countsRes, unreadRes, couponsRes, favoritesRes, footprintsRes] = results;

    const profile = profileRes.status === 'fulfilled'
      ? buildProfileView(profileRes.value)
      : buildProfileView(getCachedMember());
    const statusMap =
      countsRes.status === 'fulfilled' && countsRes.value?.status
        ? countsRes.value.status
        : EMPTY_ORDER_COUNTS;
    const afterSaleCount =
      countsRes.status === 'fulfilled' ? countsRes.value?.afterSale ?? statusMap['5'] ?? 0 : 0;
    const mergedCounts = { ...EMPTY_ORDER_COUNTS, ...statusMap, '5': afterSaleCount };

    const unread =
      unreadRes.status === 'fulfilled' ? unreadRes.value?.count ?? 0 : this.data.unreadCount;
    const couponCount =
      couponsRes.status === 'fulfilled' && Array.isArray(couponsRes.value)
        ? couponsRes.value.length
        : Number(this.data.assets?.[1]?.value ?? 0) || 0;
    const favoriteCount =
      favoritesRes.status === 'fulfilled' ? favoritesRes.value?.total ?? 0 : Number(this.data.assets?.[2]?.value ?? 0) || 0;
    const footprintCount =
      footprintsRes.status === 'fulfilled' ? footprintsRes.value?.total ?? 0 : Number(this.data.assets?.[3]?.value ?? 0) || 0;

    this.setData({
      profile,
      orders: buildOrderEntries(mergedCounts),
      assets: buildAssetEntries(profile, {
        coupons: couponCount,
        favorites: favoriteCount,
        footprints: footprintCount,
      }),
      unreadCount: unread,
      loading: false,
    });

    const profileError = profileRes.status === 'rejected';
    if (profileError && soft === false) {
      showToast(getErrorMessage(profileRes.reason));
    }
  },

  requireLoginAction(): boolean {
    if (this.data.loggedIn) return true;
    ensureLogin();
    return false;
  },

  onHeaderTap() {
    if (!this.requireLoginAction()) return;
    navigateTo(ROUTES.profile);
  },

  onLoginTap() {
    ensureLogin();
  },

  onOrdersAll() {
    if (!this.requireLoginAction()) return;
    goOrderList();
  },

  onOrderTap(e: WechatMiniprogram.TouchEvent) {
    const status = Number(e.currentTarget.dataset.status ?? -1);
    const afterSale = e.currentTarget.dataset.afterSale;
    if (!this.requireLoginAction()) return;
    if (afterSale) {
      wx.navigateTo({ url: ROUTES.afterSaleList });
      return;
    }
    if (status >= 0) goOrderList(status);
  },

  onAssetTap(e: WechatMiniprogram.TouchEvent) {
    const url = String(e.currentTarget.dataset.url ?? '');
    if (!url) return;
    if (!this.requireLoginAction()) return;
    navigateTo(url);
  },

  onToolTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? '');
    switch (key) {
      case 'addresses':
        if (this.requireLoginAction()) navigateTo(ROUTES.addresses);
        break;
      case 'messages':
        if (this.requireLoginAction()) navigateTo(ROUTES.messages);
        break;
      case 'security':
        if (this.requireLoginAction()) navigateTo(ROUTES.security);
        break;
      case 'coupons':
        if (this.requireLoginAction()) navigateTo(ROUTES.coupons);
        break;
      case 'couponCenter':
        goCouponCenter();
        break;
      case 'activities':
        goActivities();
        break;
      case 'announcements':
        navigateTo(ROUTES.announcements);
        break;
      case 'help':
        goHelp();
        break;
      case 'service':
        goService();
        break;
      case 'search':
        goProductList({ title: '全部商品' });
        break;
      default:
        break;
    }
  },

  async onLogoutTap() {
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '退出登录',
        content: '确定要退出当前账号吗？',
        confirmText: '退出',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    try {
      await logout();
      clearSession();
      this.setData({ loggedIn: false });
      this.resetStats();
      showSuccess('已退出登录');
    } catch (error) {
      showError(error);
    }
  },
});
