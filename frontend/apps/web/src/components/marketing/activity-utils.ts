import Decimal from 'decimal.js';
import {
  ACTIVITY_TYPE,
  centsToYuan,
  formatMoney,
  yuanToCents,
  type ActivityType,
} from '@sylvie/shared';

export type ActivityPhase = 'upcoming' | 'active' | 'ended';

export interface ReduceTier {
  threshold: string;
  discount: string;
}

export interface GiftTier {
  threshold: string;
  gifts: string[];
  notes: string[];
}

export interface ParsedActivityRule {
  reduceTiers: ReduceTier[];
  giftTiers: GiftTier[];
  freeform: string[];
}

export const ACTIVITY_TYPE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  type: number | undefined;
}> = [
  { value: 'all', label: '全部', type: undefined },
  ...([0, 1, 2, 3, 4] as ActivityType[]).map((type) => ({
    value: String(type),
    label: ACTIVITY_TYPE[type].label,
    type,
  })),
];

export function getActivityPhase(
  startAt: string,
  endAt: string,
  nowMs: number = Date.now(),
): ActivityPhase {
  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  if (Number.isFinite(start) && nowMs < start) return 'upcoming';
  if (Number.isFinite(end) && nowMs > end) return 'ended';
  return 'active';
}

/** 计算活动价相对原价的折扣文案，如 "8.5折"；无法计算或未优惠时返回空字符串 */
export function formatActivityDiscount(activityPrice: string, originalPrice: string): string {
  try {
    const original = new Decimal(yuanToCents(originalPrice));
    const current = new Decimal(yuanToCents(activityPrice));
    if (original.lte(0) || current.gte(original)) return '';
    const zhe = current.div(original).times(10).toDecimalPlaces(1).toString();
    return `${zhe.replace(/\.0$/, '')}折`;
  } catch {
    return '';
  }
}

/** 计算活动节省金额（元字符串，保留两位）；无法计算或无优惠时返回空字符串 */
export function formatActivitySavings(activityPrice: string, originalPrice: string): string {
  try {
    const diff = yuanToCents(originalPrice) - yuanToCents(activityPrice);
    if (diff <= 0) return '';
    return formatMoney(centsToYuan(diff), { showSymbol: false, thousands: false });
  } catch {
    return '';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickValue(source: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function toMoneyText(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return formatMoney(String(value), { showSymbol: false, thousands: false }).replace(/\.00$/, '');
  }
  if (typeof value === 'string') {
    const raw = value.trim();
    if (!raw) return '';
    const cleaned = raw.replace(/^[¥￥]\s*/, '').replace(/\s*元$/, '');
    try {
      return formatMoney(cleaned, { showSymbol: false, thousands: false }).replace(/\.00$/, '');
    } catch {
      return raw;
    }
  }
  return '';
}

function toNumberOrInfinity(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    try {
      return yuanToCents(value) / 100;
    } catch {
      const parsed = Number(value.replace(/[^\d.]/g, ''));
      return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
    }
  }
  return Number.POSITIVE_INFINITY;
}

function describeUnknown(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function splitGiftText(text: string): string[] {
  return text
    .split(/[、,，;；\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function extractGiftNames(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (typeof value === 'string') return splitGiftText(value);
  if (typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) {
    return value.flatMap((item) => extractGiftNames(item));
  }
  if (isRecord(value)) {
    const name = pickValue(value, ['name', 'giftName', 'title', 'label', 'productName']);
    const quantity = pickValue(value, ['quantity', 'qty', 'count', 'num']);
    const base = name !== undefined ? extractGiftNames(name) : [];
    if (base.length === 0) {
      const nested = pickValue(value, ['gifts', 'giftList', 'items']);
      if (nested !== undefined) return extractGiftNames(nested);
      return [describeUnknown(value)];
    }
    if (quantity !== undefined && typeof quantity === 'number' && quantity > 1) {
      return base.map((item) => `${item} ×${quantity}`);
    }
    return base;
  }
  return [describeUnknown(value)];
}

const THRESHOLD_KEYS = [
  'threshold',
  'thresholdAmount',
  'minAmount',
  'min',
  'amount',
  'condition',
  'full',
  'over',
];
const DISCOUNT_KEYS = ['discount', 'discountAmount', 'reduce', 'deduct', 'minus', 'value', 'off'];
const GIFT_KEYS = [
  'gifts',
  'giftList',
  'giftNames',
  'gift',
  'giftName',
  'items',
  'products',
  'name',
  'title',
  'reward',
  'rewards',
  'description',
  'desc',
  'content',
];

function collectReduceTiers(input: unknown, tiers: ReduceTier[]): void {
  if (Array.isArray(input)) {
    for (const item of input) collectReduceTiers(item, tiers);
    return;
  }
  if (!isRecord(input)) return;
  const nested = pickValue(input, ['tiers', 'rules', 'levels', 'items', 'list']);
  if (Array.isArray(nested)) {
    for (const item of nested) collectReduceTiers(item, tiers);
    return;
  }
  const thresholdRaw = pickValue(input, THRESHOLD_KEYS);
  const discountRaw = pickValue(input, DISCOUNT_KEYS);
  const threshold = toMoneyText(thresholdRaw);
  const discount = toMoneyText(discountRaw);
  if (threshold && discount) {
    tiers.push({ threshold, discount });
  }
}

function collectGiftTiers(input: unknown, tiers: GiftTier[]): void {
  if (Array.isArray(input)) {
    for (const item of input) collectGiftTiers(item, tiers);
    return;
  }
  if (!isRecord(input)) return;

  const nested = pickValue(input, ['tiers', 'rules', 'levels', 'list']);
  if (Array.isArray(nested)) {
    for (const item of nested) collectGiftTiers(item, tiers);
    return;
  }

  const giftRaw = pickValue(input, GIFT_KEYS);
  const thresholdRaw = pickValue(input, THRESHOLD_KEYS);
  const gifts = extractGiftNames(giftRaw);
  const threshold = toMoneyText(thresholdRaw);

  if (gifts.length === 0 && threshold === '') {
    return;
  }

  const notes: string[] = [];
  const noteRaw = input.note ?? input.remark ?? input.tip;
  if (typeof noteRaw === 'string' && noteRaw.trim()) notes.push(noteRaw.trim());
  const limitRaw = pickValue(input, ['limit', 'stock', 'quantityLimit']);
  if (limitRaw !== undefined) {
    const limitText = typeof limitRaw === 'number' ? String(limitRaw) : String(limitRaw).trim();
    if (limitText) notes.push(`限量 ${limitText} 份`);
  }

  if (gifts.length === 0) {
    const fallback = describeUnknown(input);
    if (fallback) tiers.push({ threshold, gifts: [fallback], notes });
    return;
  }
  tiers.push({ threshold, gifts, notes });
}

/**
 * 解析活动 ruleJson：
 * - 满减：JSON 数组（或含 tiers/rules 的对象），每项含 threshold + discount；
 * - 满赠：JSON 数组/对象，兼容 { threshold, gift/gifts }、{ gifts: [...] } 等常见结构；
 * - 无法解析或结构不识别时保留原文到 freeform 便于兜底展示。
 */
export function parseActivityRule(ruleJson: string | null | undefined): ParsedActivityRule {
  const result: ParsedActivityRule = { reduceTiers: [], giftTiers: [], freeform: [] };
  const raw = (ruleJson ?? '').trim();
  if (!raw) return result;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    result.freeform.push(raw);
    return result;
  }

  collectReduceTiers(parsed, result.reduceTiers);
  result.reduceTiers.sort(
    (a, b) => toNumberOrInfinity(a.threshold) - toNumberOrInfinity(b.threshold),
  );

  collectGiftTiers(parsed, result.giftTiers);
  result.giftTiers.sort(
    (a, b) => toNumberOrInfinity(a.threshold) - toNumberOrInfinity(b.threshold),
  );

  if (result.reduceTiers.length === 0 && result.giftTiers.length === 0) {
    result.freeform.push(raw);
  }

  return result;
}
