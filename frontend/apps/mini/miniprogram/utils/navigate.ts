/** 页面路径与统一跳转工具（subpackage 页面统一使用绝对路径）。 */
export const ROUTES = {
  home: '/pages/home/index',
  category: '/pages/category/index',
  cart: '/pages/cart/index',
  mine: '/pages/mine/index',
  productDetail: '/pkg-product/pages/detail/index',
  search: '/pkg-product/pages/search/index',
  productList: '/pkg-product/pages/list/index',
  reviews: '/pkg-product/pages/reviews/index',
  questions: '/pkg-product/pages/questions/index',
  checkout: '/pkg-order/pages/checkout/index',
  pay: '/pkg-order/pages/pay/index',
  orderList: '/pkg-order/pages/order-list/index',
  orderDetail: '/pkg-order/pages/order-detail/index',
  afterSaleList: '/pkg-order/pages/after-sale-list/index',
  afterSaleDetail: '/pkg-order/pages/after-sale-detail/index',
  afterSaleApply: '/pkg-order/pages/after-sale-apply/index',
  reviewCreate: '/pkg-order/pages/review-create/index',
  login: '/pkg-member/pages/login/index',
  profile: '/pkg-member/pages/profile/index',
  addresses: '/pkg-member/pages/addresses/index',
  addressEdit: '/pkg-member/pages/address-edit/index',
  points: '/pkg-member/pages/points/index',
  coupons: '/pkg-member/pages/coupons/index',
  collection: '/pkg-member/pages/collection/index',
  messages: '/pkg-member/pages/messages/index',
  security: '/pkg-member/pages/security/index',
  couponCenter: '/pkg-marketing/pages/coupon-center/index',
  activities: '/pkg-marketing/pages/activities/index',
  activityDetail: '/pkg-marketing/pages/activity-detail/index',
  announcements: '/pkg-content/pages/announcements/index',
  announcementDetail: '/pkg-content/pages/announcement-detail/index',
  help: '/pkg-content/pages/help/index',
  article: '/pkg-content/pages/article/index',
  topic: '/pkg-content/pages/topic/index',
  service: '/pkg-content/pages/service/index',
  ticketDetail: '/pkg-content/pages/ticket-detail/index',
} as const;

const MAIN_PAGES = [ROUTES.home, ROUTES.category, ROUTES.cart, ROUTES.mine];

export function navigateTo(url: string): void {
  const path = url.split('?')[0] ?? '';
  if (MAIN_PAGES.includes(path as (typeof MAIN_PAGES)[number])) {
    wx.switchTab({ url: path });
    return;
  }
  wx.navigateTo({
    url,
    fail: () => {
      wx.redirectTo({ url });
    },
  });
}

export function goHome(): void {
  wx.switchTab({ url: ROUTES.home });
}

export function goCart(): void {
  wx.switchTab({ url: ROUTES.cart });
}

export function goMine(): void {
  wx.switchTab({ url: ROUTES.mine });
}

export function goProduct(id: number | string): void {
  if (!id) return;
  wx.navigateTo({ url: `${ROUTES.productDetail}?id=${encodeURIComponent(String(id))}` });
}

export function goCategory(categoryId?: number | string | null): void {
  const id = Number(categoryId);
  if (Number.isFinite(id) && id > 0) {
    const app = getApp<IAppOption>();
    app.globalData.pendingCategoryId = id;
  }
  wx.switchTab({ url: ROUTES.category });
}

export function goSearch(keyword?: string): void {
  const suffix = keyword ? `?keyword=${encodeURIComponent(keyword)}` : '';
  wx.navigateTo({ url: `${ROUTES.search}${suffix}` });
}

export function goProductList(params: {
  categoryId?: number | string;
  keyword?: string;
  type?: 'new' | 'hot' | 'forYou';
  sort?: string;
  title?: string;
}): void {
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    pairs.push(`${key}=${encodeURIComponent(String(value))}`);
  }
  const query = pairs.length ? `?${pairs.join('&')}` : '';
  wx.navigateTo({ url: `${ROUTES.productList}${query}` });
}

export function goTopic(code: string): void {
  if (!code) return;
  wx.navigateTo({ url: `${ROUTES.topic}?code=${encodeURIComponent(code)}` });
}

export function goAnnouncement(id: number | string): void {
  wx.navigateTo({ url: `${ROUTES.announcementDetail}?id=${encodeURIComponent(String(id))}` });
}

export function goHelp(): void {
  wx.navigateTo({ url: ROUTES.help });
}

export function goService(orderNo?: string): void {
  const suffix = orderNo ? `?orderNo=${encodeURIComponent(orderNo)}` : '';
  wx.navigateTo({ url: `${ROUTES.service}${suffix}` });
}

export function goOrderList(status?: number): void {
  const suffix = status === undefined ? '' : `?status=${status}`;
  wx.navigateTo({ url: `${ROUTES.orderList}${suffix}` });
}

export function goOrderDetail(orderNo: string, paid?: boolean): void {
  if (!orderNo) return;
  const suffix = paid ? '&paid=1' : '';
  wx.navigateTo({ url: `${ROUTES.orderDetail}?orderNo=${encodeURIComponent(orderNo)}${suffix}` });
}

export function goPay(orderNo: string): void {
  if (!orderNo) return;
  wx.redirectTo({ url: `${ROUTES.pay}?orderNo=${encodeURIComponent(orderNo)}` });
}

export function goCouponCenter(): void {
  wx.navigateTo({ url: ROUTES.couponCenter });
}

export function goActivities(): void {
  wx.navigateTo({ url: ROUTES.activities });
}

export function goActivityDetail(id: number | string): void {
  wx.navigateTo({ url: `${ROUTES.activityDetail}?id=${encodeURIComponent(String(id))}` });
}

export function goLogin(): void {
  wx.navigateTo({ url: ROUTES.login });
}

function copyExternalLink(url: string): void {
  wx.setClipboardData({
    data: url,
    success: () => {
      wx.showToast({ title: '链接已复制，可在浏览器打开', icon: 'none', duration: 2200 });
    },
  });
}

/**
 * 解析运营位跳转：linkType 0不跳转 1商品 2类目 3专题 4外链。
 */
export function navigateByLink(linkType: number | null | undefined, linkValue: string | null | undefined): void {
  const value = (linkValue ?? '').trim();
  if (!value) return;
  switch (linkType) {
    case 1:
      goProduct(value);
      break;
    case 2:
      goCategory(value);
      break;
    case 3:
      goTopic(value);
      break;
    case 4:
      copyExternalLink(value);
      break;
    default:
      break;
  }
}

/** 仅允许站内页面路径用于 redirect 参数。 */
export function sanitizeRedirect(raw: string | null | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return '';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '';
  if (value.startsWith('/pkg-member/pages/login')) return '';
  return value;
}

export function openRedirect(redirect: string): void {
  const target = sanitizeRedirect(redirect);
  if (!target) {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: ROUTES.home });
    return;
  }
  const path = target.split('?')[0] ?? '';
  if (MAIN_PAGES.includes(path as (typeof MAIN_PAGES)[number])) {
    wx.switchTab({ url: path });
    return;
  }
  wx.redirectTo({ url: target, fail: () => wx.navigateBack() });
}
