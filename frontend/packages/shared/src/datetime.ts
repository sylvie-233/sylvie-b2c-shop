export type DateInput = string | number | Date | null | undefined;

export type TimeZoneInput = string | number | Date;

export interface FormatOptions {
  /** 展示时区，默认 Asia/Shanghai（与后端业务时区一致） */
  timeZone?: string;
}

export interface FormatDateTimeOptions extends FormatOptions {
  withSeconds?: boolean;
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  totalMs: number;
}

export const DEFAULT_TIME_ZONE = 'Asia/Shanghai';

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(input: DateInput): Date | null {
  if (input === null || input === undefined || input === '') return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface DateParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
}

function getDateParts(date: Date, timeZone: string): DateParts {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  return {
    year: map.year ?? '0000',
    month: map.month ?? '00',
    day: map.day ?? '00',
    hour: map.hour ?? '00',
    minute: map.minute ?? '00',
    second: map.second ?? '00',
  };
}

/**
 * 格式化为 "YYYY-MM-DD HH:mm"（可选带秒），默认按 Asia/Shanghai 展示。
 * 非法/空输入返回空字符串。
 */
export function formatDateTime(input: DateInput, options: FormatDateTimeOptions = {}): string {
  const date = toDate(input);
  if (!date) return '';
  const { timeZone = DEFAULT_TIME_ZONE, withSeconds = false } = options;
  const p = getDateParts(date, timeZone);
  const time = withSeconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
  return `${p.year}-${p.month}-${p.day} ${time}`;
}

/**
 * 格式化为 "YYYY-MM-DD"，默认按 Asia/Shanghai 展示。
 * 非法/空输入返回空字符串。
 */
export function formatDate(input: DateInput, options: FormatOptions = {}): string {
  const date = toDate(input);
  if (!date) return '';
  const { timeZone = DEFAULT_TIME_ZONE } = options;
  const p = getDateParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** 把剩余毫秒拆分为天/时/分/秒；负数按 0 处理，向上取整到秒。 */
export function splitCountdown(remainingMs: number): CountdownParts {
  const safeMs = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0;
  const totalSeconds = Math.ceil(safeMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, totalSeconds, totalMs: safeMs };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * 格式化倒计时文本。
 * 小于 1 天返回 "HH:mm:ss"；超过 1 天返回 "X天 HH:mm:ss"（showDays 为 true 时始终带天）。
 */
export function formatCountdown(remainingMs: number, options: { showDays?: boolean } = {}): string {
  const { days, hours, minutes, seconds } = splitCountdown(remainingMs);
  const hms = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  return days > 0 || options.showDays ? `${days}天 ${hms}` : hms;
}

/**
 * 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前；未来返回 "N 分钟后" 等；超过 7 天返回日期。
 */
export function relativeTime(input: DateInput, now: TimeZoneInput = Date.now()): string {
  const date = toDate(input);
  if (!date) return '';
  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(nowDate.getTime())) return formatDate(date);

  const diffMs = date.getTime() - nowDate.getTime();
  const abs = Math.abs(diffMs);
  const future = diffMs > 0;

  if (abs < 60_000) return future ? '片刻后' : '刚刚';

  const minutes = Math.floor(abs / 60_000);
  if (minutes < 60) return future ? `${minutes} 分钟后` : `${minutes} 分钟前`;

  const hours = Math.floor(abs / 3_600_000);
  if (hours < 24) return future ? `${hours} 小时后` : `${hours} 小时前`;

  const days = Math.floor(abs / DAY_MS);
  if (days < 7) return future ? `${days} 天后` : `${days} 天前`;

  return formatDate(date);
}
