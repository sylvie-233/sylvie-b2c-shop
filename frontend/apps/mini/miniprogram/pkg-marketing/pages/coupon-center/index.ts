import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { CouponAvailableDto } from '../../../types/api';
import { getCouponTypeMeta } from '../../../utils/constants';
import { formatDate, formatDiscountRate, formatMoney, yuanToCents } from '../../../utils/format';

interface CouponView {
  id: number;
  couponName: string;
  type: number;
  typeLabel: string;
  isDiscount: boolean;
  valueText: string;
  valuePrefix: string;
  conditionText: string;
  scopeText: string;
  validityText: string;
  receivedCount: number;
  totalCount: number;
  totalLimited: boolean;
  progress: number;
  soldOut: boolean;
  claimedCount: number;
  perUserLimit: number;
  reachedLimit: boolean;
  claimedOnce: boolean;
  canClaim: boolean;
  buttonLabel: string;
}

interface FilterTab {
  key: string;
  label: string;
  type?: number;
}

const FILTERS: FilterTab[] = [
  { key: 'all', label: '全部' },
  { key: '0', label: '满减券', type: 0 },
  { key: '1', label: '折扣券', type: 1 },
  { key: '2', label: '新人券', type: 2 },
];

function validityText(coupon: CouponAvailableDto): string {
  if (coupon.validType === 1) {
    return coupon.validDays > 0 ? `领取后 ${coupon.validDays} 天内有效` : '领取后立即生效';
  }
  const start = coupon.startAt ? formatDate(coupon.startAt) : '';
  const end = coupon.endAt ? formatDate(coupon.endAt) : '';
  if (start && end) return `${start} 至 ${end}`;
  if (end) return `有效期至 ${end}`;
  if (start) return `${start} 起生效`;
  return '长期有效';
}

function mapCoupon(coupon: CouponAvailableDto, loggedIn: boolean): CouponView {
  const typeMeta = getCouponTypeMeta(coupon.type);
  const isDiscount = coupon.type === 1;
  const minCents = yuanToCents(coupon.minAmount);
  const totalCount = coupon.totalCount ?? 0;
  const receivedCount = coupon.receivedCount ?? 0;
  const totalLimited = totalCount > 0;
  const soldOut = totalLimited && receivedCount >= totalCount;
  const perUserLimit = coupon.perUserLimit ?? 1;
  const claimedCount = loggedIn ? coupon.claimedCount ?? 0 : 0;
  const reachedLimit = loggedIn && claimedCount >= perUserLimit;
  const claimedOnce = loggedIn && claimedCount > 0;
  const canClaim = !soldOut && !reachedLimit;
  const progress = totalLimited
    ? Math.min(100, Math.round((receivedCount / totalCount) * 100))
    : 0;

  let buttonLabel = '立即领取';
  if (soldOut) buttonLabel = '已领完';
  else if (reachedLimit) buttonLabel = '已领取';
  else if (claimedOnce) buttonLabel = `继续领取`;

  return {
    id: coupon.id,
    couponName: coupon.name || '优惠券',
    type: coupon.type,
    typeLabel: typeMeta.label,
    isDiscount,
    valueText: isDiscount
      ? formatDiscountRate(coupon.discountRate) || '折扣'
      : formatMoney(coupon.amount, { showSymbol: false, thousands: false }).replace(/\.00$/, ''),
    valuePrefix: isDiscount ? '' : '¥',
    conditionText: minCents > 0 ? `满 ¥${formatMoney(coupon.minAmount, { showSymbol: false })} 可用` : '无门槛',
    scopeText: coupon.scopeText || '全场通用',
    validityText: validityText(coupon),
    receivedCount,
    totalCount,
    totalLimited,
    progress,
    soldOut,
    claimedCount,
    perUserLimit,
    reachedLimit,
    claimedOnce,
    canClaim,
    buttonLabel,
  };
}

Page({
  data: {
    loading: true,
    error: '',
    loggedIn: false,
    coupons: [] as CouponView[],
    filtered: [] as CouponView[],
    filters: FILTERS,
    activeKey: 'all',
    claimingId: 0,
  },

  onLoad() {
    this.setData({ loggedIn: isLoggedIn() });
    void this.loadCoupons(true);
  },

  onShow() {
    const loggedIn = isLoggedIn();
    if (loggedIn !== this.data.loggedIn) {
      this.setData({ loggedIn });
      void this.loadCoupons(false);
    }
  },

  onPullDownRefresh() {
    void this.loadCoupons(false).finally(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    return {
      title: 'Sylvie 领券中心',
      path: '/pkg-marketing/pages/coupon-center/index?from=share',
    };
  },

  applyFilter(coupons: CouponView[], activeKey: string): CouponView[] {
    const tab = FILTERS.find((item) => item.key === activeKey) ?? FILTERS[0];
    if (!tab || tab.type === undefined) return coupons;
    return coupons.filter((item) => item.type === tab.type);
  },

  async loadCoupons(showSkeleton: boolean) {
    const loggedIn = isLoggedIn();
    if (showSkeleton) this.setData({ loading: true, error: '', loggedIn });
    try {
      const list = await request<CouponAvailableDto[]>('/api/portal/coupons/available');
      const coupons = (list ?? []).map((coupon) => mapCoupon(coupon, loggedIn));
      this.setData({
        loggedIn,
        coupons,
        filtered: this.applyFilter(coupons, this.data.activeKey),
        loading: false,
        error: '',
      });
    } catch (error) {
      if (showSkeleton || !this.data.coupons.length) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadCoupons(true);
  },

  onFilterTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const coupons = this.data.coupons as CouponView[];
    this.setData({
      activeKey: key,
      filtered: this.applyFilter(coupons, key),
    });
  },

  async onClaimTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id || this.data.claimingId) return;
    const coupons = this.data.coupons as CouponView[];
    const target = coupons.find((item) => item.id === id);
    if (!target || !target.canClaim) return;
    if (!isLoggedIn()) {
      ensureLogin();
      return;
    }
    this.setData({ claimingId: id });
    try {
      await request<unknown>(`/api/portal/coupons/${id}/claim`, { method: 'POST' });
      showSuccess('领取成功');
      await this.loadCoupons(false);
    } catch (error) {
      showError(error);
      await this.loadCoupons(false);
    } finally {
      this.setData({ claimingId: 0 });
    }
  },

  onEmptyAction() {
    if (this.data.activeKey !== 'all') {
      const coupons = this.data.coupons as CouponView[];
      this.setData({ activeKey: 'all', filtered: coupons });
      return;
    }
    wx.switchTab({ url: '/pages/home/index' });
  },
});
