import Decimal from 'decimal.js';

export type MoneyInput = string | number;

export interface FormatMoneyOptions {
  /** 是否显示货币符号，默认 true */
  showSymbol?: boolean;
  /** 货币符号，默认 "¥" */
  symbol?: string;
  /** 是否使用千分位，默认 true */
  thousands?: boolean;
  /** 小数位数，默认 2 */
  decimals?: number;
  /** 非法/空值时的兜底文案；默认按符号与位数生成（如 "¥0.00"） */
  fallback?: string;
}

const YUAN_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/**
 * 把元字符串/数字归一化为可交给 Decimal 解析的字符串。
 * 不做任何浮点运算；非法输入直接抛错，避免静默算错钱。
 */
export function normalizeMoneyString(value: MoneyInput): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`无效的金额: ${String(value)}`);
    }
    return String(value);
  }

  if (typeof value !== 'string') {
    throw new Error('无效的金额: 仅支持 string 或 number');
  }

  let trimmed = value.trim();
  if (!YUAN_PATTERN.test(trimmed)) {
    throw new Error(`无效的金额: "${value}"`);
  }
  if (trimmed.startsWith('+')) {
    trimmed = trimmed.slice(1);
  }
  if (trimmed.startsWith('.')) {
    trimmed = `0${trimmed}`;
  } else if (trimmed.startsWith('-.')) {
    trimmed = `-0${trimmed.slice(1)}`;
  }
  if (trimmed.endsWith('.')) {
    trimmed = `${trimmed}0`;
  }
  return trimmed;
}

/**
 * 元 → 整数分（四舍五入 HALF_UP）。
 * 例：yuanToCents('19.99') === 1999；yuanToCents(0.1 + 0.2) 不推荐传浮点计算结果。
 */
export function yuanToCents(value: MoneyInput): number {
  const normalized = normalizeMoneyString(value);
  const cents = new Decimal(normalized).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const result = cents.toNumber();
  if (!Number.isSafeInteger(result)) {
    throw new Error(`金额超出安全整数范围: ${String(value)}`);
  }
  return result;
}

/**
 * 整数分 → 元字符串（固定两位小数，无浮点误差）。
 * 例：centsToYuan(1999) === '19.99'；centsToYuan(-5) === '-0.05'
 */
export function centsToYuan(cents: number): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) {
    throw new Error(`无效的分值: ${String(cents)}`);
  }
  const normalized = new Decimal(cents).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const sign = normalized < 0 ? '-' : '';
  const abs = Math.abs(normalized);
  const yuan = Math.floor(abs / 100);
  const fen = abs % 100;
  return `${sign}${yuan}.${String(fen).padStart(2, '0')}`;
}

/**
 * 解析用户输入的元金额为数字（保留两位小数，HALF_UP）。
 * 非法输入返回 null，便于表单校验。
 */
export function parseYuan(value: MoneyInput | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  try {
    const normalized = normalizeMoneyString(value);
    return new Decimal(normalized).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  } catch {
    return null;
  }
}

/**
 * 格式化金额（输入为元）。
 * 例：formatMoney('1299.9') === '¥1,299.90'；formatMoney('12.3', { showSymbol: false }) === '12.30'
 */
export function formatMoney(
  value: MoneyInput | null | undefined,
  options: FormatMoneyOptions = {},
): string {
  const { showSymbol = true, symbol = '¥', thousands = true, decimals = 2, fallback } = options;

  const safeDecimals = Number.isInteger(decimals) && decimals >= 0 ? decimals : 2;
  const defaultFallback = `${showSymbol ? symbol : ''}${(0).toFixed(safeDecimals)}`;

  if (value === null || value === undefined || value === '') {
    return fallback ?? defaultFallback;
  }

  try {
    const normalized = normalizeMoneyString(value);
    const fixed = new Decimal(normalized)
      .toDecimalPlaces(safeDecimals, Decimal.ROUND_HALF_UP)
      .toFixed(safeDecimals);
    const negative = fixed.startsWith('-');
    const body = negative ? fixed.slice(1) : fixed;
    const [intPart = '0', fracPart = ''] = body.split('.');
    const grouped = thousands ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : intPart;
    const numberText = fracPart ? `${grouped}.${fracPart}` : grouped;
    return `${negative ? '-' : ''}${showSymbol ? symbol : ''}${numberText}`;
  } catch {
    return fallback ?? defaultFallback;
  }
}

/**
 * 格式化分值（输入为整数分）。
 * 例：formatCents(129990) === '¥1,299.90'
 */
export function formatCents(
  cents: number | null | undefined,
  options: FormatMoneyOptions = {},
): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return formatMoney(null, options);
  }
  return formatMoney(centsToYuan(cents), options);
}
