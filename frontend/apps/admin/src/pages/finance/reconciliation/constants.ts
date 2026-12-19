import type { StatusMeta, Tone } from '@sylvie/shared';
import type { SelectOption } from '@sylvie/ui';

/** 对账单状态：0 处理中；1 已完成；2 失败 */
export const BILL_STATUS: Record<number, StatusMeta> = {
  0: { label: '处理中', tone: 'warning', color: '#d97706' },
  1: { label: '已完成', tone: 'success', color: '#059669' },
  2: { label: '失败', tone: 'danger', color: '#dc2626' },
};

export const BILL_STATUS_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  ...Object.entries(BILL_STATUS).map(([value, meta]) => ({ label: meta.label, value })),
];

export interface DiffTypeMeta {
  label: string;
  tone: Tone;
}

/** 差异类型：0 长款；1 短款；2 金额不一致 */
export const DIFF_TYPE_META: Record<number, DiffTypeMeta> = {
  0: { label: '长款', tone: 'warning' },
  1: { label: '短款', tone: 'danger' },
  2: { label: '金额不一致', tone: 'info' },
};

export function diffTypeLabel(diffType: number, diffTypeText?: string | null): string {
  const text = diffTypeText?.trim();
  if (text) return text;
  return DIFF_TYPE_META[diffType]?.label ?? `类型 ${diffType}`;
}

export function diffTypeTone(diffType: number): Tone {
  return DIFF_TYPE_META[diffType]?.tone ?? 'neutral';
}

/** 差异处理状态：0 待处理；1 已处理；2 已忽略 */
export const DIFF_STATUS: Record<number, StatusMeta> = {
  0: { label: '待处理', tone: 'warning', color: '#d97706' },
  1: { label: '已处理', tone: 'success', color: '#059669' },
  2: { label: '已忽略', tone: 'neutral', color: '#78716c' },
};

export const DIFF_STATUS_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  ...Object.entries(DIFF_STATUS).map(([value, meta]) => ({ label: meta.label, value })),
];
