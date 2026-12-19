/**
 * TanStack Query key 工厂（稳定引用，供后续页面代理复用）。
 *
 * 约定：
 * - 全站单例资源使用 `as const` 元组，便于精确 invalidate；
 * - 列表/详情资源把筛选参数放进 key，参数调用方尽量传原始对象。
 */
export const queryKeys = {
  // 购物车
  cartCount: ['cart-count'] as const,
  cart: ['cart'] as const,

  // 订单
  orders: (params?: unknown) => ['orders', params] as const,
  order: (orderNo: string) => ['order', orderNo] as const,

  // 商品与类目
  products: (params?: unknown) => ['products', params] as const,
  product: (id: number | string) => ['product', id] as const,
  recommendations: (type: 'new' | 'hot' | 'forYou', limit: number) =>
    ['products', 'recommend', type, limit] as const,
  categories: ['categories'] as const,
  category: (id: number | string) => ['category', id] as const,

  // 首页与内容
  homeFloors: ['home', 'floors'] as const,
  topic: (code: string) => ['topic', code] as const,
  announcements: ['announcements'] as const,
  announcement: (id: number | string) => ['announcement', id] as const,
  helpArticles: (params?: unknown) => ['help', params] as const,
  helpArticle: (id: number | string) => ['help', id] as const,

  // 营销
  couponsAvailable: ['coupons', 'available'] as const,
  activities: (params?: unknown) => ['activities', params] as const,
  activity: (id: number | string) => ['activity', id] as const,

  // 会员中心
  memberProfile: ['member', 'profile'] as const,
  memberAddresses: ['member', 'addresses'] as const,
  memberPoints: (params?: unknown) => ['member', 'points', params] as const,
  memberCoupons: (params?: unknown) => ['member', 'coupons', params] as const,
  memberFavorites: (params?: unknown) => ['member', 'favorites', params] as const,
  memberFootprints: (params?: unknown) => ['member', 'footprints', params] as const,
  memberMessages: (params?: unknown) => ['member', 'messages', params] as const,

  // 售后
  afterSales: (params?: unknown) => ['after-sales', params] as const,
  afterSale: (no: string) => ['after-sales', no] as const,

  // 客服工单
  ticketDetail: (ticketNo: string) => ['portal', 'tickets', ticketNo] as const,
} as const;

export type QueryKeys = typeof queryKeys;
