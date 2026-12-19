import type { components } from '@sylvie/api-client';
import {
  EXPRESS_COMPANIES,
  EXPRESS_COMPANY_MAP,
  formatDateTime,
  getOrderStatusMeta,
  yuanToCents,
  type Tone,
} from '@sylvie/shared';

export type AdminOrderItemDto = components['schemas']['AdminOrderItemDto'];
export type AdminOrderDetailDto = components['schemas']['AdminOrderDetailDto'];

export interface PayMethodMeta {
  label: string;
  tone: Tone;
}

/** 订单支付方式：0 未支付；1 微信；2 支付宝 */
export const PAY_METHOD_META: Record<number, PayMethodMeta> = {
  0: { label: '未支付', tone: 'neutral' },
  1: { label: '微信支付', tone: 'success' },
  2: { label: '支付宝', tone: 'info' },
};

/** 订单来源：0 PC；1 H5；2 小程序；3 Android；4 Windows */
export const ORDER_SOURCE_LABELS: Record<number, string> = {
  0: 'PC 商城',
  1: 'H5 商城',
  2: '微信小程序',
  3: 'Android App',
  4: 'Windows 客户端',
};

/** 发票类型：0 未申请；1 个人；2 企业 */
export const INVOICE_TYPE_LABELS: Record<number, string> = {
  0: '未申请',
  1: '个人',
  2: '企业',
};

export const EXPRESS_COMPANY_OPTIONS = [
  { value: '', label: '请选择快递公司' },
  ...EXPRESS_COMPANIES.map((company) => ({ value: company.code, label: company.label })),
];

/** 为历史/自定义快递公司追加下拉选项，避免回显时丢失原值。 */
export function buildExpressCompanyOptions(extra?: { code?: string; name?: string } | null) {
  const options: Array<{ value: string; label: string }> = EXPRESS_COMPANIES.map((company) => ({
    value: company.code,
    label: company.label,
  }));
  if (extra?.code && !options.some((option) => option.value === extra.code)) {
    options.push({ value: extra.code, label: extra.name || extra.code });
  }
  return [{ value: '', label: '请选择快递公司' }, ...options];
}

export function getPayMethodMeta(method: number | null | undefined): PayMethodMeta {
  if (method === null || method === undefined) return PAY_METHOD_META[0];
  return PAY_METHOD_META[method] ?? { label: `支付方式 ${method}`, tone: 'neutral' };
}

export function getOrderSourceLabel(source: number | null | undefined): string {
  if (source === null || source === undefined) return '—';
  return ORDER_SOURCE_LABELS[source] ?? `来源 ${source}`;
}

export function getInvoiceTypeLabel(type: number | null | undefined): string {
  if (type === null || type === undefined) return '未申请';
  return INVOICE_TYPE_LABELS[type] ?? `类型 ${type}`;
}

export function getExpressCompanyName(
  code: string | null | undefined,
  fallbackName?: string,
): string {
  if (code && EXPRESS_COMPANY_MAP[code]) return EXPRESS_COMPANY_MAP[code].label;
  return fallbackName || code || '';
}

export function formatTimeOrDash(value?: string | null): string {
  return value ? formatDateTime(value) : '—';
}

/** 金额是否大于 0（通过整数分解析，避免浮点判断）。 */
export function isPositiveAmount(value?: string | null): boolean {
  if (!value) return false;
  try {
    return yuanToCents(value) > 0;
  } catch {
    return false;
  }
}

/** 两张金额字符串是否相等（按整数分比较）。 */
export function isSameAmount(a?: string | null, b?: string | null): boolean {
  try {
    return yuanToCents(a ?? '0') === yuanToCents(b ?? '0');
  } catch {
    return false;
  }
}

/** 操作方：0 用户；1 管理员；2 系统 */
export function getOperatorTypeLabel(operatorType: number | null | undefined): string {
  if (operatorType === 0) return '用户';
  if (operatorType === 1) return '管理员';
  if (operatorType === 2) return '系统';
  return '其他';
}

/** 异常订单：已支付但状态仍为待付款，或已取消/关闭但存在已支付未退款。 */
export function isAbnormalOrder(order: { orderStatus: number; payStatus: number }): boolean {
  const paid = order.payStatus === 1 || order.payStatus === 3;
  return paid && (order.orderStatus === 0 || order.orderStatus === 4);
}

export function orderStatusLabel(status: number | null | undefined): string {
  return getOrderStatusMeta(status).label;
}
