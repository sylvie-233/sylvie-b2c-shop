import type { StatusMeta, Tone } from '@sylvie/shared';
import type { SelectOption } from '@sylvie/ui';

/** 发票状态：0 待开票；1 已开票；2 已红冲 */
export const INVOICE_STATUS: Record<number, StatusMeta> = {
  0: { label: '待开票', tone: 'warning', color: '#d97706' },
  1: { label: '已开票', tone: 'success', color: '#059669' },
  2: { label: '已红冲', tone: 'neutral', color: '#78716c' },
};

export const INVOICE_STATUS_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  ...Object.entries(INVOICE_STATUS).map(([value, meta]) => ({ label: meta.label, value })),
];

export interface InvoiceTypeMeta {
  label: string;
  tone: Tone;
}

/** 发票类型：1 个人；2 企业 */
export const INVOICE_TYPE_META: Record<number, InvoiceTypeMeta> = {
  1: { label: '个人', tone: 'neutral' },
  2: { label: '企业', tone: 'info' },
};

export function invoiceTypeLabel(type: number): string {
  return INVOICE_TYPE_META[type]?.label ?? `类型 ${type}`;
}

export function invoiceTypeTone(type: number): Tone {
  return INVOICE_TYPE_META[type]?.tone ?? 'neutral';
}

export const INVOICE_TYPE_OPTIONS: SelectOption[] = [
  { label: '个人', value: '1' },
  { label: '企业', value: '2' },
];
