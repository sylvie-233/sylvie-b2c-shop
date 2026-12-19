import type { SelectOption } from '@sylvie/ui';

export const SORT_OPTIONS: SelectOption[] = [
  { label: '按销售额（默认）', value: 'amount' },
  { label: '按销量', value: 'sales' },
];

export const LIMIT_OPTIONS: SelectOption[] = [
  { label: '10 条', value: '10' },
  { label: '20 条', value: '20' },
  { label: '50 条', value: '50' },
  { label: '100 条', value: '100' },
];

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

/** 图表坐标轴金额缩写：≥1 万显示为 x.x万。 */
export function formatAxisMoney(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '';
  if (Math.abs(num) >= 10000) return `¥${(num / 10000).toFixed(1)}万`;
  return `¥${Math.round(num)}`;
}

export function toChartNumber(raw: string): number {
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : 0;
}

/** 截断长文本用于图表类目标签。 */
export function truncateText(text: string, maxLength: number): string {
  const normalized = text.trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}…`;
}

/** 转义 HTML，避免图表 tooltip 中出现用户可控标签。 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
