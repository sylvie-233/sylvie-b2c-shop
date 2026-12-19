import { ensureLogin } from '../../../services/auth';
import { getErrorMessage, request, showToast } from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { CouponRecordDto } from '../../../types/api';
import { COUPON_RECORD_STATUS, getCouponTypeMeta } from '../../../utils/constants';
import { formatDate, formatDiscountRate, formatMoney, yuanToCents } from '../../../utils/format';
import { goCouponCenter } from '../../../utils/navigate';

interface CouponView {
  id: number;
  couponName: string;
  type: number;
  typeLabel: string;
  valueText: string;
  valuePrefix: string;
  conditionText: string;
  scopeText: string;
  validEndText: string;
  status: number;
  statusLabel: string;
  statusTone: string;
  canUse: boolean;
}

interface TabView {
  key: string;
  label: string;
  status: number;
  count: number;
}

const STATUS_TABS: Array<{ key: string; label: string; status: number }> = [
  { key: '0', label: '未使用', status: 0 },
  { key: '1', label: '已使用', status: 1 },
  { key: '2', label: '已过期', status: 2 },
  { key: '3', label: '已作废', status: 3 },
];

let loginPrompted = false;
let inited = false;

function mapCoupon(record: CouponRecordDto): CouponView {
  const typeMeta = getCouponTypeMeta(record.couponType);
  const statusMeta = COUPON_RECORD_STATUS[record.status] ?? {
    label: '未知',
    tone: 'neutral',
  };
  const minCents = yuanToCents(record.minAmount);
  const conditionText = minCents > 0 ? `满 ¥${formatMoney(record.minAmount, { showSymbol: false })} 可用` : '无门槛';
  const discountText = formatDiscountRate(record.discountRate);
  return {
    id: record.id,
    couponName: record.couponName || '优惠券',
    type: record.couponType,
    typeLabel: typeMeta.label,
    valueText: record.couponType === 1 ? discountText || '折扣' : formatMoney(record.amount, { showSymbol: false, thousands: false }).replace(/\.00$/, ''),
    valuePrefix: record.couponType === 1 ? '' : '¥',
    conditionText,
    scopeText: record.scopeText || '全场通用',
    validEndText: record.validEndAt ? formatDate(record.validEndAt) : '',
    status: record.status,
    statusLabel: statusMeta.label,
    statusTone: statusMeta.tone,
    canUse: record.status === 0,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    coupons: [] as CouponView[],
    filtered: [] as CouponView[],
    tabs: STATUS_TABS.map((tab) => ({ ...tab, count: 0 })) as TabView[],
    activeKey: '0',
    activeStatus: 0,
  },

  onLoad() {
    inited = false;
    loginPrompted = false;
  },

  onShow() {
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (!inited || this.data.needLogin) {
      inited = true;
      this.setData({ needLogin: false });
      void this.loadCoupons(true);
    } else {
      void this.loadCoupons(false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadCoupons(false).finally(() => wx.stopPullDownRefresh());
  },

  async loadCoupons(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const list = await request<CouponRecordDto[]>('/api/portal/coupons/my');
      const coupons = (list ?? []).map(mapCoupon);
      const tabs = STATUS_TABS.map((tab) => ({
        ...tab,
        count: coupons.filter((item) => item.status === tab.status).length,
      }));
      let active = tabs.find((tab) => tab.key === this.data.activeKey);
      if (!active) {
        active = tabs[0];
      }
      const activeStatus = active?.status ?? 0;
      this.setData({
        coupons,
        tabs,
        activeKey: String(activeStatus),
        activeStatus,
        filtered: coupons.filter((item) => item.status === activeStatus),
        loading: false,
        error: '',
      });
    } catch (error) {
      if (showSkeleton) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadCoupons(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? '0');
    if (key === this.data.activeKey) return;
    const tab = (this.data.tabs as TabView[]).find((item) => item.key === key);
    if (!tab) return;
    const coupons = this.data.coupons as CouponView[];
    this.setData({
      activeKey: key,
      activeStatus: tab.status,
      filtered: coupons.filter((item) => item.status === tab.status),
    });
  },

  onUseTap() {
    wx.switchTab({ url: '/pages/home/index' });
  },

  onGoCenter() {
    goCouponCenter();
  },

  onEmptyAction() {
    if (this.data.activeStatus === 0) {
      goCouponCenter();
      return;
    }
    const coupons = this.data.coupons as CouponView[];
    this.setData({
      activeKey: '0',
      activeStatus: 0,
      filtered: coupons.filter((item) => item.status === 0),
    });
  },
});
