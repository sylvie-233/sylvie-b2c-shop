import { parseYuan, type Tone } from '@sylvie/shared';
import type { ProductSku, SpecDimension } from './types';

/** 已选规格：规格维度名 → 规格值，如 { 颜色: '黑色', 容量: '256GB' }。 */
export type SelectedSpecs = Record<string, string>;

export interface StockMeta {
  label: string;
  tone: Tone;
  available: boolean;
  low: boolean;
}

/** 判断每个规格维度是否都已选择。 */
export function isSelectionComplete(specs: SpecDimension[], selected: SelectedSpecs): boolean {
  return specs.every((dim) => Boolean(selected[dim.name]?.trim()));
}

/**
 * 根据已选规格匹配 SKU：
 * - 有规格维度时必须全部选齐并精确匹配 specValues；
 * - 无规格维度时取首个可用 SKU（或首个 SKU）。
 */
export function findMatchedSku(
  specs: SpecDimension[],
  skus: ProductSku[],
  selected: SelectedSpecs,
): ProductSku | null {
  if (specs.length === 0) {
    return skus.find((sku) => sku.status === 1 && sku.stockAvailable > 0) ?? skus[0] ?? null;
  }
  if (!isSelectionComplete(specs, selected)) return null;
  return (
    skus.find((sku) => specs.every((dim) => sku.specValues[dim.name] === selected[dim.name])) ??
    null
  );
}

/**
 * 计算某个规格值是否可选：
 * 存在任意 SKU 同时满足「该维度取候选值 + 已选的其他维度」且 status=1、stockAvailable>0 才可选。
 */
export function isOptionAvailable(
  specs: SpecDimension[],
  skus: ProductSku[],
  selected: SelectedSpecs,
  dimName: string,
  value: string,
): boolean {
  return skus.some((sku) => {
    if (sku.status !== 1 || sku.stockAvailable <= 0) return false;
    if (sku.specValues[dimName] !== value) return false;
    return specs.every((dim) => {
      if (dim.name === dimName) return true;
      const chosen = selected[dim.name];
      if (!chosen) return true;
      return sku.specValues[dim.name] === chosen;
    });
  });
}

/**
 * 初始选中项：仅当存在唯一可售 SKU 时自动选齐（单规格商品体验更顺滑），
 * 多 SKU 商品保持未选，引导用户主动选择。
 */
export function getInitialSelection(specs: SpecDimension[], skus: ProductSku[]): SelectedSpecs {
  if (specs.length === 0) return {};
  const available = skus.filter((sku) => sku.status === 1 && sku.stockAvailable > 0);
  if (available.length !== 1) return {};
  const only = available[0];
  if (!only) return {};
  const next: SelectedSpecs = {};
  for (const dim of specs) {
    const value = only.specValues[dim.name];
    if (value) next[dim.name] = value;
  }
  return next;
}

/** 生效限购数量（0 表示不限）：活动限购与每人限购同时存在时取更严格者。 */
export function getSkuPurchaseLimit(sku: ProductSku): number {
  const limits = [sku.perUserLimit, sku.activityLimitPerUser].filter(
    (value) => Number.isFinite(value) && value > 0,
  );
  return limits.length > 0 ? Math.min(...limits) : 0;
}

/** 单次可购买上限：min(可用库存, 限购或 99, 99)；不可售时返回 1。 */
export function getSkuMaxQuantity(sku: ProductSku | null): number {
  if (!sku || sku.status !== 1 || sku.stockAvailable <= 0) return 1;
  const limit = getSkuPurchaseLimit(sku);
  return Math.max(1, Math.min(sku.stockAvailable, limit > 0 ? limit : 99, 99));
}

/** 限购提示文案列表。 */
export function getSkuLimitHints(sku: ProductSku | null): string[] {
  if (!sku) return [];
  const hints: string[] = [];
  if (sku.activityLimitPerUser > 0) hints.push(`活动限购 ${sku.activityLimitPerUser} 件`);
  if (sku.perUserLimit > 0) hints.push(`每人限购 ${sku.perUserLimit} 件`);
  return hints;
}

/** 库存文案：>10 有货；1-10 仅剩 N 件；0 或禁用 已售罄。 */
export function getStockMeta(sku: ProductSku | null): StockMeta {
  if (!sku || sku.status !== 1 || sku.stockAvailable <= 0) {
    return { label: '已售罄', tone: 'neutral', available: false, low: false };
  }
  if (sku.stockAvailable <= 10) {
    return {
      label: `仅剩 ${sku.stockAvailable} 件`,
      tone: 'warning',
      available: true,
      low: true,
    };
  }
  return { label: '有货', tone: 'success', available: true, low: false };
}

/** 金额是否大于 0（用于判断会员价/活动价是否生效）。 */
export function isPositiveMoney(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined || value === '') return false;
  const parsed = parseYuan(value);
  return parsed !== null && parsed > 0;
}

/** 把规格对象拼接为展示文本（如「黑色 / 256GB」）。 */
export function formatSpecsText(specValues: Record<string, string> | null | undefined): string {
  if (!specValues) return '';
  return Object.values(specValues)
    .map((value) => String(value).trim())
    .filter(Boolean)
    .join(' / ');
}
