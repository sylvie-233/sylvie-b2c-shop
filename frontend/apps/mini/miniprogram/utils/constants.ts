/**
 * 业务枚举与展示元数据，与 @sylvie/shared/constants 保持一致（后端状态码为唯一事实来源）。
 * tone 对应 WXSS 中的 tag--{tone} 语义类。
 */
export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export interface StatusMeta {
  label: string;
  tone: Tone;
  color: string;
}

export const DEFAULT_STATUS_META: StatusMeta = {
  label: '未知',
  tone: 'neutral',
  color: '#71717a',
};

/** 订单状态：0待付款 1待发货 2待收货 3已完成 4已取消 5售后中 */
export const ORDER_STATUS: Record<number, StatusMeta> = {
  0: { label: '待付款', tone: 'warning', color: '#d97706' },
  1: { label: '待发货', tone: 'info', color: '#2563eb' },
  2: { label: '待收货', tone: 'brand', color: '#ea4a12' },
  3: { label: '已完成', tone: 'success', color: '#059669' },
  4: { label: '已取消', tone: 'neutral', color: '#71717a' },
  5: { label: '售后中', tone: 'danger', color: '#dc2626' },
};

export const ORDER_TABS: Array<{ key: string; label: string; status?: number }> = [
  { key: 'all', label: '全部' },
  { key: '0', label: '待付款', status: 0 },
  { key: '1', label: '待发货', status: 1 },
  { key: '2', label: '待收货', status: 2 },
  { key: '3', label: '已完成', status: 3 },
  { key: '5', label: '售后', status: 5 },
];

/** 支付状态：0未支付 1已支付 2已退款 3部分退款 */
export const PAY_STATUS: Record<number, StatusMeta> = {
  0: { label: '未支付', tone: 'warning', color: '#d97706' },
  1: { label: '已支付', tone: 'success', color: '#059669' },
  2: { label: '已退款', tone: 'brand', color: '#ea4a12' },
  3: { label: '部分退款', tone: 'info', color: '#2563eb' },
};

/** 支付单状态：0待支付 1支付成功 2已关闭 3已退款 4部分退款 */
export const PAYMENT_STATUS: Record<number, StatusMeta> = {
  0: { label: '待支付', tone: 'warning', color: '#d97706' },
  1: { label: '支付成功', tone: 'success', color: '#059669' },
  2: { label: '已关闭', tone: 'neutral', color: '#71717a' },
  3: { label: '已退款', tone: 'brand', color: '#ea4a12' },
  4: { label: '部分退款', tone: 'info', color: '#2563eb' },
};

/** 售后状态：0待审核 1待寄回 2待收货 3退款中 4换货发货 5已完成 6已拒绝 7已关闭 */
export const AFTER_SALE_STATUS: Record<number, StatusMeta> = {
  0: { label: '待审核', tone: 'warning', color: '#d97706' },
  1: { label: '待寄回', tone: 'info', color: '#2563eb' },
  2: { label: '待收货', tone: 'brand', color: '#ea4a12' },
  3: { label: '退款中', tone: 'info', color: '#2563eb' },
  4: { label: '换货发货', tone: 'brand', color: '#ea4a12' },
  5: { label: '已完成', tone: 'success', color: '#059669' },
  6: { label: '已拒绝', tone: 'danger', color: '#dc2626' },
  7: { label: '已关闭', tone: 'neutral', color: '#71717a' },
};

export const AFTER_SALE_TYPES: Record<number, { label: string; tone: Tone }> = {
  0: { label: '仅退款', tone: 'info' },
  1: { label: '退货退款', tone: 'warning' },
  2: { label: '换货', tone: 'brand' },
};

export const INVOICE_TYPES: Record<number, string> = {
  1: '个人',
  2: '企业',
};

export const INVOICE_STATUS: Record<number, StatusMeta> = {
  0: { label: '待开票', tone: 'warning', color: '#d97706' },
  1: { label: '已开票', tone: 'success', color: '#059669' },
  2: { label: '已红冲', tone: 'danger', color: '#dc2626' },
};

export const PAYMENT_CHANNEL_LABELS: Record<number, string> = {
  0: '未支付',
  1: '微信支付',
  2: '支付宝',
};

/** 活动类型：0限时折扣 1满减 2满赠 3秒杀 4新人专享 */
export const ACTIVITY_TYPE: Record<number, StatusMeta> = {
  0: { label: '限时折扣', tone: 'brand', color: '#ea4a12' },
  1: { label: '满减', tone: 'danger', color: '#dc2626' },
  2: { label: '满赠', tone: 'success', color: '#059669' },
  3: { label: '秒杀', tone: 'warning', color: '#d97706' },
  4: { label: '新人专享', tone: 'info', color: '#2563eb' },
};

export const ACTIVITY_FILTER_TABS: Array<{ label: string; type?: number }> = [
  { label: '全部' },
  { label: '限时折扣', type: 0 },
  { label: '满减', type: 1 },
  { label: '满赠', type: 2 },
  { label: '秒杀', type: 3 },
  { label: '新人专享', type: 4 },
];

/** 优惠券类型：0满减券 1折扣券 2新人券 */
export const COUPON_TYPE: Record<number, StatusMeta> = {
  0: { label: '满减券', tone: 'danger', color: '#dc2626' },
  1: { label: '折扣券', tone: 'brand', color: '#ea4a12' },
  2: { label: '新人券', tone: 'info', color: '#2563eb' },
};

/** 优惠券记录状态：0未使用 1已使用 2已过期 3已作废 */
export const COUPON_RECORD_STATUS: Record<number, StatusMeta> = {
  0: { label: '未使用', tone: 'brand', color: '#ea4a12' },
  1: { label: '已使用', tone: 'neutral', color: '#71717a' },
  2: { label: '已过期', tone: 'neutral', color: '#71717a' },
  3: { label: '已作废', tone: 'danger', color: '#dc2626' },
};

export const REVIEW_RATING: Record<number, string> = {
  1: '非常差',
  2: '较差',
  3: '一般',
  4: '满意',
  5: '非常满意',
};

export function getMeta(
  map: Record<number, StatusMeta>,
  key: number | null | undefined,
  fallbackLabel?: string,
): StatusMeta {
  if (key === null || key === undefined) return { ...DEFAULT_STATUS_META, label: fallbackLabel ?? DEFAULT_STATUS_META.label };
  return map[key] ?? { ...DEFAULT_STATUS_META, label: fallbackLabel ?? DEFAULT_STATUS_META.label };
}

export function getOrderStatusMeta(status: number | null | undefined): StatusMeta {
  return getMeta(ORDER_STATUS, status);
}

export function getAfterSaleStatusMeta(status: number | null | undefined): StatusMeta {
  return getMeta(AFTER_SALE_STATUS, status);
}

export function getAfterSaleTypeMeta(type: number | null | undefined): { label: string; tone: Tone } {
  if (type === 0 || type === 1 || type === 2) {
    return AFTER_SALE_TYPES[type] as { label: string; tone: Tone };
  }
  return { label: '售后', tone: 'neutral' };
}

export function getActivityTypeMeta(type: number | null | undefined): StatusMeta {
  return getMeta(ACTIVITY_TYPE, type, '活动');
}

export function getCouponTypeMeta(type: number | null | undefined): StatusMeta {
  return getMeta(COUPON_TYPE, type, '优惠券');
}

export function getProductTagTone(tag: string): Tone {
  const tones: Record<string, Tone> = {
    新品: 'brand',
    新品首发: 'brand',
    热销: 'danger',
    秒杀: 'danger',
    限时: 'warning',
    限时特惠: 'warning',
    包邮: 'info',
  };
  return tones[tag] ?? 'neutral';
}
