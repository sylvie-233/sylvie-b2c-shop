import type { StatusMeta, Tone } from '@sylvie/shared';

export const orderCountsKey = ['order-counts'] as const;
export const orderLogisticsKey = (orderNo: string) => ['order-logistics', orderNo] as const;
export const dictQueryKey = (code: string) => ['dict', code] as const;

export const ORDER_SOURCE_LABELS: Record<number, string> = {
  0: 'PC 商城',
  1: 'H5 商城',
  2: '小程序',
  3: 'Android 客户端',
  4: 'Windows 客户端',
};

export const PAYMENT_CHANNEL_LABELS: Record<number, string> = {
  0: '未支付',
  1: '微信支付',
  2: '支付宝',
};

export interface AfterSaleTypeMeta {
  label: string;
  tone: Tone;
}

export const AFTER_SALE_TYPE_META: Record<number, AfterSaleTypeMeta> = {
  0: { label: '仅退款', tone: 'info' },
  1: { label: '退货退款', tone: 'warning' },
  2: { label: '换货', tone: 'brand' },
};

export const AFTER_SALE_TYPE_LABELS: Record<number, string> = {
  0: '仅退款',
  1: '退货退款',
  2: '换货',
};

export const INVOICE_TYPE_LABELS: Record<number, string> = {
  1: '个人',
  2: '企业',
};

export const INVOICE_STATUS_META: Record<number, StatusMeta> = {
  0: { label: '待开票', tone: 'warning', color: '#d97706' },
  1: { label: '已开票', tone: 'success', color: '#059669' },
  2: { label: '已红冲', tone: 'danger', color: '#dc2626' },
};

export const OPERATOR_TYPE_LABELS: Record<number, string> = {
  0: '用户',
  1: '管理员',
  2: '系统',
};

export function getAfterSaleTypeMeta(type: number | null | undefined): AfterSaleTypeMeta {
  if (type === 0 || type === 1 || type === 2) return AFTER_SALE_TYPE_META[type];
  return { label: '售后', tone: 'neutral' };
}

export function getOperatorTypeLabel(type: number | null | undefined): string {
  if (type === null || type === undefined) return '';
  return OPERATOR_TYPE_LABELS[type] ?? '';
}

/** 拼接省市区与详细地址。 */
export function joinAddress(
  province: string,
  city: string,
  district: string,
  detail: string,
): string {
  return `${province ?? ''}${city ?? ''}${district ?? ''}${detail ?? ''}`;
}

/** 复制文本到剪贴板（不支持 Clipboard API 时降级 execCommand）。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 降级尝试
  }
  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'readonly');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/** 把规格对象拼接为展示文本。 */
export function formatSpecs(specValues: Record<string, string> | null | undefined): string {
  if (!specValues) return '';
  return Object.values(specValues)
    .map((value) => String(value).trim())
    .filter(Boolean)
    .join(' / ');
}
