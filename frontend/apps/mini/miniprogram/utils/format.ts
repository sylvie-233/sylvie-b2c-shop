/**
 * 展示层格式化工具：金额只在整数“分”上做运算，禁止浮点直接相加。
 * 时间统一按 Asia/Shanghai 展示，与后端业务时区一致。
 */

export interface FormatMoneyOptions {
  showSymbol?: boolean;
  symbol?: string;
  thousands?: boolean;
  decimals?: number;
  fallback?: string;
}

const YUAN_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

function normalizeMoney(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  let text = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : value.trim();
  if (!text || !YUAN_PATTERN.test(text)) return null;
  if (text.startsWith('+')) text = text.slice(1);
  if (text.startsWith('.')) text = `0${text}`;
  else if (text.startsWith('-.')) text = `-0${text.slice(1)}`;
  if (text.endsWith('.')) text = `${text}0`;
  return text;
}

/** 元字符串 → 整数分（四舍五入到分，HALF_UP）。非法输入返回 0。 */
export function yuanToCents(value: string | number | null | undefined): number {
  const text = normalizeMoney(value);
  if (!text) return 0;
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const [intPartRaw, fracRaw = ''] = body.split('.');
  const intPart = intPartRaw || '0';
  const frac = (fracRaw + '000').slice(0, 3);
  let cents = Number(intPart) * 100 + Number(frac.slice(0, 2));
  if (Number(frac[2]) >= 5) cents += 1;
  if (!Number.isSafeInteger(cents)) return 0;
  return negative ? -cents : cents;
}

/** 整数分 → 元字符串（固定两位小数）。 */
export function centsToYuan(cents: number): string {
  const safe = Math.round(Number.isFinite(cents) ? cents : 0);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const yuan = Math.floor(abs / 100);
  const fen = abs % 100;
  return `${sign}${yuan}.${String(fen).padStart(2, '0')}`;
}

/** 格式化金额（输入为元字符串/数字）。 */
export function formatMoney(
  value: string | number | null | undefined,
  options: FormatMoneyOptions = {},
): string {
  const { showSymbol = true, symbol = '¥', thousands = true, decimals = 2, fallback } = options;
  const safeDecimals = Number.isInteger(decimals) && decimals >= 0 ? decimals : 2;
  const defaultFallback = `${showSymbol ? symbol : ''}${(0).toFixed(safeDecimals)}`;
  const text = normalizeMoney(value);
  if (!text) return fallback ?? defaultFallback;

  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const [intRaw, fracRaw = ''] = body.split('.');
  const intPart = intRaw || '0';
  const fracPadded = fracRaw + '0'.repeat(safeDecimals + 1);
  let frac = fracPadded.slice(0, safeDecimals);
  if (Number(fracPadded[safeDecimals]) >= 5) {
    const bumped = String(Number(fracPadded.slice(0, safeDecimals) || '0') + 1).padStart(safeDecimals, '0');
    if (safeDecimals === 0 || bumped.length > safeDecimals) {
      const nextInt = (Number(intPart) + 1).toString();
      frac = safeDecimals === 0 ? '' : '0'.repeat(safeDecimals);
      const groupedNext = thousands ? nextInt.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : nextInt;
      return `${negative ? '-' : ''}${showSymbol ? symbol : ''}${groupedNext}${safeDecimals ? `.${frac}` : ''}`;
    }
    frac = bumped;
  }

  const grouped = thousands ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : intPart;
  const numberText = safeDecimals > 0 ? `${grouped}.${frac}` : grouped;
  return `${negative ? '-' : ''}${showSymbol ? symbol : ''}${numberText}`;
}

/** 金额（元）是否大于 0。 */
export function isPositiveMoney(value: string | number | null | undefined): boolean {
  return yuanToCents(value) > 0;
}

/** 紧凑金额：去掉多余的 .00，用于优惠券面额等。 */
export function formatCompactMoney(value: string | number | null | undefined): string {
  return formatMoney(value, { showSymbol: false, thousands: false }).replace(/\.00$/, '');
}

function toDate(input: string | number | Date | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

function shanghaiParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  return {
    year: String(shifted.getUTCFullYear()),
    month: String(shifted.getUTCMonth() + 1).padStart(2, '0'),
    day: String(shifted.getUTCDate()).padStart(2, '0'),
    hour: String(shifted.getUTCHours()).padStart(2, '0'),
    minute: String(shifted.getUTCMinutes()).padStart(2, '0'),
    second: String(shifted.getUTCSeconds()).padStart(2, '0'),
  };
}

/** YYYY-MM-DD */
export function formatDate(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '';
  const p = shanghaiParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** YYYY-MM-DD HH:mm（可选秒） */
export function formatDateTime(
  input: string | number | Date | null | undefined,
  withSeconds = false,
): string {
  const date = toDate(input);
  if (!date) return '';
  const p = shanghaiParts(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}${withSeconds ? `:${p.second}` : ''}`;
}

/** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前，超过 7 天显示日期。 */
export function relativeTime(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '';
  const diff = Date.now() - date.getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  if (abs < 60_000) return future ? '片刻后' : '刚刚';
  const minutes = Math.floor(abs / 60_000);
  if (minutes < 60) return future ? `${minutes} 分钟后` : `${minutes} 分钟前`;
  const hours = Math.floor(abs / 3_600_000);
  if (hours < 24) return future ? `${hours} 小时后` : `${hours} 小时前`;
  const days = Math.floor(abs / 86_400_000);
  if (days < 7) return future ? `${days} 天后` : `${days} 天前`;
  return formatDate(date);
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  totalMs: number;
}

export function splitCountdown(remainingMs: number): CountdownParts {
  const safeMs = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0;
  const totalSeconds = Math.ceil(safeMs / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalSeconds,
    totalMs: safeMs,
  };
}

/** 倒计时文本：超过 1 天显示 "X天 HH:mm:ss"，否则 "HH:mm:ss"。 */
export function formatCountdown(remainingMs: number): string {
  const { days, hours, minutes, seconds } = splitCountdown(remainingMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hms = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return days > 0 ? `${days}天 ${hms}` : hms;
}

export function remainingMs(target: string | number | Date | null | undefined): number {
  const date = toDate(target);
  if (!date) return 0;
  return Math.max(0, date.getTime() - Date.now());
}

/** 拼接规格值（对象顺序即规格顺序），如 "曜石黑 / 12GB+256GB"。 */
export function formatSpecValues(specValues: Record<string, string> | null | undefined): string {
  if (!specValues) return '';
  return Object.values(specValues)
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join(' / ');
}

export function formatSales(count: number | null | undefined): string {
  if (!Number.isFinite(count) || !count || count <= 0) return '0';
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1).replace(/\.0$/, '')}万+`;
  }
  return String(Math.trunc(count)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 折扣率（如 0.85）→ "8.5折"。 */
export function formatDiscountRate(rate: string | null | undefined): string {
  if (!rate) return '';
  const value = Number(rate);
  if (!Number.isFinite(value) || value <= 0 || value >= 1) return '';
  const zhe = Math.round(value * 100) / 10;
  return `${String(zhe).replace(/\.0$/, '')}折`;
}

/** 简单 UUID v4（用于下单 Idempotency-Key）。 */
export function createUuid(): string {
  const bytes: number[] = [];
  for (let i = 0; i < 16; i += 1) bytes.push(Math.floor(Math.random() * 256));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function maskMobile(mobile: string | null | undefined): string {
  const value = (mobile ?? '').trim();
  if (value.length < 7) return value;
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}

export function debounce<T extends (...args: never[]) => void>(fn: T, wait = 300): T {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return function debounced(this: unknown, ...args: Parameters<T>) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, wait);
  } as T;
}
