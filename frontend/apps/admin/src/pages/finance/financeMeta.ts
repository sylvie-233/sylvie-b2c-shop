import { PAYMENT_STATUS, REFUND_STATUS, formatDateTime, type Tone } from '@sylvie/shared';
import type { SelectOption } from '@sylvie/ui';

export interface ChannelMeta {
  label: string;
  tone: Tone;
}

/** 支付/退款/对账渠道（与后端 channel 枚举一致：1 微信；2 支付宝）。 */
export const PAY_CHANNEL_META: Record<number, ChannelMeta> = {
  1: { label: '微信', tone: 'success' },
  2: { label: '支付宝', tone: 'info' },
};

export const PAY_CHANNEL_OPTIONS: SelectOption[] = [
  { label: '全部渠道', value: '' },
  { label: '微信', value: '1' },
  { label: '支付宝', value: '2' },
];

export const IMPORT_CHANNEL_OPTIONS: SelectOption[] = [
  { label: '请选择渠道', value: '' },
  { label: '微信', value: '1' },
  { label: '支付宝', value: '2' },
];

export function channelLabel(channel: number | null | undefined): string {
  if (channel === null || channel === undefined) return '—';
  return PAY_CHANNEL_META[channel]?.label ?? `渠道 ${channel}`;
}

export function channelTone(channel: number | null | undefined): Tone {
  if (channel === null || channel === undefined) return 'neutral';
  return PAY_CHANNEL_META[channel]?.tone ?? 'neutral';
}

/** 交易类型：0 H5/Web；1 JSAPI；2 NATIVE；3 APP */
export const TRADE_TYPE_LABELS: Record<number, string> = {
  0: 'H5/Web',
  1: 'JSAPI',
  2: 'NATIVE',
  3: 'APP',
};

export function tradeTypeLabel(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return TRADE_TYPE_LABELS[value] ?? `类型 ${value}`;
}

export const PAYMENT_STATUS_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  ...([0, 1, 2, 3, 4] as const).map((value) => ({
    label: PAYMENT_STATUS[value].label,
    value: String(value),
  })),
];

export const REFUND_STATUS_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  ...([0, 1, 2, 3, 4] as const).map((value) => ({
    label: REFUND_STATUS[value].label,
    value: String(value),
  })),
];

export function formatDateTimeOrDash(value: string | null | undefined): string {
  if (!value) return '—';
  return formatDateTime(value) || '—';
}

export function isZeroAmount(value: string | null | undefined): boolean {
  if (value === null || value === undefined || value.trim() === '') return true;
  return /^[+-]?0+(?:\.0+)?$/.test(value.trim());
}

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 按 Asia/Shanghai 时区返回指定偏移天数后的 yyyy-MM-dd（offsetDays 为负数表示过去）。 */
export function shanghaiDateValue(offsetDays = 0): string {
  const date = new Date(Date.now() + SHANGHAI_OFFSET_MS + offsetDays * DAY_MS);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** 默认统计区间：含今天在内最近 days 天。 */
export function defaultDateRange(days = 30): { startDate: string; endDate: string } {
  return {
    startDate: shanghaiDateValue(-(days - 1)),
    endDate: shanghaiDateValue(0),
  };
}

/** 计算两个 yyyy-MM-dd 日期相差的自然日天数；格式非法返回 null。 */
export function daysBetween(startDate: string, endDate: string): number | null {
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endDate);
  if (!startMatch || !endMatch) return null;
  const startMs = Date.UTC(
    Number(startMatch[1]),
    Number(startMatch[2]) - 1,
    Number(startMatch[3]),
  );
  const endMs = Date.UTC(Number(endMatch[1]), Number(endMatch[2]) - 1, Number(endMatch[3]));
  return Math.round((endMs - startMs) / DAY_MS);
}

/** 是否为正整数文本（用于 ID 类筛选参数）。 */
export function isPositiveIntegerText(value: string): boolean {
  if (!/^\d+$/.test(value)) return false;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0;
}
