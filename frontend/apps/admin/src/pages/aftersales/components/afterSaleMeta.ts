import { EXPRESS_COMPANIES, getAfterSaleStatusMeta, yuanToCents, type Tone } from '@sylvie/shared';

export interface AfterSaleTypeMeta {
  label: string;
  tone: Tone;
}

/** 售后类型：0 仅退款；1 退货退款；2 换货 */
export const AFTER_SALE_TYPE_META: Record<number, AfterSaleTypeMeta> = {
  0: { label: '仅退款', tone: 'info' },
  1: { label: '退货退款', tone: 'warning' },
  2: { label: '换货', tone: 'brand' },
};

export const AFTER_SALE_TYPE_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: '0', label: '仅退款' },
  { value: '1', label: '退货退款' },
  { value: '2', label: '换货' },
];

export const AFTER_SALE_STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '待审核' },
  { value: '1', label: '待寄回' },
  { value: '2', label: '待收货' },
  { value: '3', label: '退款中' },
  { value: '4', label: '换货发货' },
  { value: '5', label: '已完成' },
  { value: '6', label: '已拒绝' },
  { value: '7', label: '已关闭' },
];

/** 换货发货的快递公司下拉（接口接收公司名称，故 value 即 label） */
export const EXCHANGE_COMPANY_OPTIONS = [
  { value: '', label: '请选择快递公司' },
  ...EXPRESS_COMPANIES.map((company) => ({ value: company.label, label: company.label })),
];

export function getAfterSaleTypeMeta(type: number | null | undefined): AfterSaleTypeMeta {
  if (type === null || type === undefined) return { label: '未知类型', tone: 'neutral' };
  return AFTER_SALE_TYPE_META[type] ?? { label: `类型 ${type}`, tone: 'neutral' };
}

/** 操作方：0 用户；1 管理员；2 系统 */
export function getOperatorTypeLabel(operatorType: number | null | undefined): string {
  if (operatorType === 0) return '用户';
  if (operatorType === 1) return '管理员';
  if (operatorType === 2) return '系统';
  return '其他';
}

export function isPositiveAmount(value?: string | null): boolean {
  if (!value) return false;
  try {
    return yuanToCents(value) > 0;
  } catch {
    return false;
  }
}

/** 审核剩余时限文案（用于列表与详情）。 */
export function describeRemainingHours(remainingHours: number, overdue: boolean): string {
  if (overdue || remainingHours <= 0) {
    return `已超时 ${Math.abs(remainingHours).toFixed(1)} 小时`;
  }
  return `剩余 ${remainingHours.toFixed(1)} 小时`;
}

export function statusLabel(status: number | null | undefined): string {
  return getAfterSaleStatusMeta(status).label;
}
