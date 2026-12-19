/**
 * 业务枚举与展示元数据（label / tone / color）。
 *
 * 说明：
 * - 数值与后端状态码一一对应；后端契约为唯一事实来源，若后端字典调整需同步更新此处。
 * - tone 用于 @sylvie/ui 的 Tag / StatusBadge / Toast 等组件着色；
 * - color 为对应语义主色（十六进制），便于图表、内联样式等不依赖 Tailwind 的场景使用。
 */

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export interface StatusMeta {
  label: string;
  tone: Tone;
  color: string;
}

export interface ExpressCompanyMeta extends StatusMeta {
  /** 快递公司编码（用于接口传参，与后端字典保持一致） */
  code: string;
  /** 客服/查询电话 */
  phone: string;
}

export const DEFAULT_STATUS_META: StatusMeta = {
  label: '未知',
  tone: 'neutral',
  color: '#78716c',
};

/** 订单状态：0待付款 1待发货 2待收货 3已完成 4已取消 5售后中 */
export type OrderStatus = 0 | 1 | 2 | 3 | 4 | 5;

export const ORDER_STATUS: Record<OrderStatus, StatusMeta> = {
  0: { label: '待付款', tone: 'warning', color: '#d97706' },
  1: { label: '待发货', tone: 'info', color: '#2563eb' },
  2: { label: '待收货', tone: 'brand', color: '#ea4a12' },
  3: { label: '已完成', tone: 'success', color: '#059669' },
  4: { label: '已取消', tone: 'neutral', color: '#78716c' },
  5: { label: '售后中', tone: 'danger', color: '#dc2626' },
};

/** 订单支付状态（oms_order.pay_status）：0未支付 1已支付 2已退款 3部分退款 */
export type PayStatus = 0 | 1 | 2 | 3;

export const PAY_STATUS: Record<PayStatus, StatusMeta> = {
  0: { label: '未支付', tone: 'warning', color: '#d97706' },
  1: { label: '已支付', tone: 'success', color: '#059669' },
  2: { label: '已退款', tone: 'brand', color: '#ea4a12' },
  3: { label: '部分退款', tone: 'info', color: '#2563eb' },
};

/** 订单发货状态（oms_order.delivery_status）：0未发货 1已发货 2已签收 */
export type DeliveryStatus = 0 | 1 | 2;

export const DELIVERY_STATUS: Record<DeliveryStatus, StatusMeta> = {
  0: { label: '未发货', tone: 'neutral', color: '#78716c' },
  1: { label: '已发货', tone: 'info', color: '#2563eb' },
  2: { label: '已签收', tone: 'success', color: '#059669' },
};

/** 支付单状态（pay_payment.status）：0待支付 1支付成功 2已关闭 3已退款 4部分退款 */
export type PaymentStatus = 0 | 1 | 2 | 3 | 4;

export const PAYMENT_STATUS: Record<PaymentStatus, StatusMeta> = {
  0: { label: '待支付', tone: 'warning', color: '#d97706' },
  1: { label: '支付成功', tone: 'success', color: '#059669' },
  2: { label: '已关闭', tone: 'neutral', color: '#78716c' },
  3: { label: '已退款', tone: 'brand', color: '#ea4a12' },
  4: { label: '部分退款', tone: 'info', color: '#2563eb' },
};

/** 退款单状态（pay_refund.status）：0待处理 1处理中 2成功 3失败 4已关闭 */
export type RefundStatus = 0 | 1 | 2 | 3 | 4;

export const REFUND_STATUS: Record<RefundStatus, StatusMeta> = {
  0: { label: '待处理', tone: 'warning', color: '#d97706' },
  1: { label: '处理中', tone: 'info', color: '#2563eb' },
  2: { label: '退款成功', tone: 'success', color: '#059669' },
  3: { label: '退款失败', tone: 'danger', color: '#dc2626' },
  4: { label: '已关闭', tone: 'neutral', color: '#78716c' },
};

/** 售后状态：0待审核 1待寄回 2待收货 3退款中 4换货发货 5已完成 6已拒绝 7已关闭 */
export type AfterSaleStatus = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const AFTER_SALE_STATUS: Record<AfterSaleStatus, StatusMeta> = {
  0: { label: '待审核', tone: 'warning', color: '#d97706' },
  1: { label: '待寄回', tone: 'info', color: '#2563eb' },
  2: { label: '待收货', tone: 'brand', color: '#ea4a12' },
  3: { label: '退款中', tone: 'info', color: '#2563eb' },
  4: { label: '换货发货', tone: 'brand', color: '#ea4a12' },
  5: { label: '已完成', tone: 'success', color: '#059669' },
  6: { label: '已拒绝', tone: 'danger', color: '#dc2626' },
  7: { label: '已关闭', tone: 'neutral', color: '#78716c' },
};

/** 活动类型：0限时折扣 1满减 2满赠 3秒杀 4新人专享 */
export type ActivityType = 0 | 1 | 2 | 3 | 4;

export const ACTIVITY_TYPE: Record<ActivityType, StatusMeta> = {
  0: { label: '限时折扣', tone: 'brand', color: '#ea4a12' },
  1: { label: '满减', tone: 'danger', color: '#dc2626' },
  2: { label: '满赠', tone: 'success', color: '#059669' },
  3: { label: '秒杀', tone: 'warning', color: '#d97706' },
  4: { label: '新人专享', tone: 'info', color: '#2563eb' },
};

/** 优惠券类型：0满减券 1折扣券 2新人券 */
export type CouponType = 0 | 1 | 2;

export const COUPON_TYPE: Record<CouponType, StatusMeta> = {
  0: { label: '满减券', tone: 'danger', color: '#dc2626' },
  1: { label: '折扣券', tone: 'brand', color: '#ea4a12' },
  2: { label: '新人券', tone: 'info', color: '#2563eb' },
};

/** 评价星级：1~5 星 */
export type ReviewRating = 1 | 2 | 3 | 4 | 5;

export const REVIEW_RATING: Record<ReviewRating, StatusMeta> = {
  1: { label: '非常差', tone: 'danger', color: '#dc2626' },
  2: { label: '较差', tone: 'warning', color: '#d97706' },
  3: { label: '一般', tone: 'neutral', color: '#78716c' },
  4: { label: '满意', tone: 'success', color: '#059669' },
  5: { label: '非常满意', tone: 'success', color: '#059669' },
};

/** 常用快递公司（编码与名称可由后台字典覆盖，此处为前端默认预设） */
export const EXPRESS_COMPANIES = [
  { code: 'SF', label: '顺丰速运', phone: '95338', tone: 'neutral', color: '#1c1917' },
  { code: 'ZTO', label: '中通快递', phone: '95311', tone: 'neutral', color: '#2563eb' },
  { code: 'YTO', label: '圆通速递', phone: '95554', tone: 'neutral', color: '#ea4a12' },
  { code: 'STO', label: '申通快递', phone: '95543', tone: 'neutral', color: '#d97706' },
  { code: 'YD', label: '韵达快递', phone: '95546', tone: 'neutral', color: '#059669' },
  { code: 'EMS', label: 'EMS', phone: '11183', tone: 'neutral', color: '#047857' },
  { code: 'JD', label: '京东物流', phone: '950616', tone: 'neutral', color: '#dc2626' },
  { code: 'JT', label: '极兔速递', phone: '956025', tone: 'neutral', color: '#c23a0e' },
  { code: 'HTKY', label: '百世快递', phone: '95320', tone: 'neutral', color: '#2563eb' },
  { code: 'DBL', label: '德邦快递', phone: '95353', tone: 'neutral', color: '#44403c' },
  { code: 'YZPY', label: '邮政快递包裹', phone: '11183', tone: 'neutral', color: '#047857' },
  { code: 'UC', label: '优速快递', phone: '95324', tone: 'neutral', color: '#0f766e' },
] as const satisfies readonly ExpressCompanyMeta[];

export type ExpressCompanyCode = (typeof EXPRESS_COMPANIES)[number]['code'];

export const EXPRESS_COMPANY_MAP: Record<string, ExpressCompanyMeta> = Object.fromEntries(
  EXPRESS_COMPANIES.map((company) => [company.code, company]),
);

export function getStatusMeta<K extends string | number>(
  map: Partial<Record<K, StatusMeta>>,
  key: K | null | undefined,
): StatusMeta {
  if (key === null || key === undefined) return DEFAULT_STATUS_META;
  return map[key] ?? DEFAULT_STATUS_META;
}

export function getOrderStatusMeta(status: number | null | undefined): StatusMeta {
  return getStatusMeta(ORDER_STATUS, status as OrderStatus | null | undefined);
}

export function getPayStatusMeta(status: number | null | undefined): StatusMeta {
  return getStatusMeta(PAY_STATUS, status as PayStatus | null | undefined);
}

export function getDeliveryStatusMeta(status: number | null | undefined): StatusMeta {
  return getStatusMeta(DELIVERY_STATUS, status as DeliveryStatus | null | undefined);
}

export function getAfterSaleStatusMeta(status: number | null | undefined): StatusMeta {
  return getStatusMeta(AFTER_SALE_STATUS, status as AfterSaleStatus | null | undefined);
}

export function getActivityTypeMeta(type: number | null | undefined): StatusMeta {
  return getStatusMeta(ACTIVITY_TYPE, type as ActivityType | null | undefined);
}

export function getCouponTypeMeta(type: number | null | undefined): StatusMeta {
  return getStatusMeta(COUPON_TYPE, type as CouponType | null | undefined);
}

export function getReviewRatingMeta(rating: number | null | undefined): StatusMeta {
  return getStatusMeta(REVIEW_RATING, rating as ReviewRating | null | undefined);
}

export function getExpressCompanyMeta(code: string | null | undefined): ExpressCompanyMeta {
  if (code) {
    const matched = EXPRESS_COMPANY_MAP[code];
    if (matched) return matched;
  }
  return {
    code: code ?? '',
    label: code || '未知快递',
    phone: '',
    tone: 'neutral',
    color: DEFAULT_STATUS_META.color,
  };
}
