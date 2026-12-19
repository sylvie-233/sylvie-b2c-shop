import type { SkuDto, SpecDimensionDto } from '../types/api';
import { formatSpecValues, isPositiveMoney as isPositiveMoneyValue } from './format';

export type SelectedSpecs = Record<string, string>;

export interface StockMeta {
  label: string;
  tone: 'success' | 'warning' | 'neutral';
  available: boolean;
  low: boolean;
}

export interface SpecOptionView {
  value: string;
  selected: boolean;
  available: boolean;
}

export interface SpecDimensionView {
  name: string;
  selectedValue: string;
  values: SpecOptionView[];
}

export function isSelectionComplete(specs: SpecDimensionDto[], selected: SelectedSpecs): boolean {
  return specs.every((dim) => Boolean(selected[dim.name]?.trim()));
}

/** 根据已选规格匹配 SKU；有规格维度时必须选齐并精确匹配。 */
export function findMatchedSku(
  specs: SpecDimensionDto[],
  skus: SkuDto[],
  selected: SelectedSpecs,
): SkuDto | null {
  if (specs.length === 0) {
    return skus.find((sku) => sku.status === 1 && sku.stockAvailable > 0) ?? skus[0] ?? null;
  }
  if (!isSelectionComplete(specs, selected)) return null;
  return (
    skus.find((sku) => specs.every((dim) => sku.specValues[dim.name] === selected[dim.name])) ?? null
  );
}

/** 某规格值是否可选：存在 SKU 同时满足该值与已选其他维度，且上架有库存。 */
export function isOptionAvailable(
  specs: SpecDimensionDto[],
  skus: SkuDto[],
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

/** 初始选中：仅当存在唯一可售 SKU 时自动选齐，其余交给用户主动选择。 */
export function getInitialSelection(specs: SpecDimensionDto[], skus: SkuDto[]): SelectedSpecs {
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

/** 生效限购数量（0 表示不限）：活动限购与每人限购取更严格者。 */
export function getSkuPurchaseLimit(sku: SkuDto | null): number {
  if (!sku) return 0;
  const limits = [sku.perUserLimit, sku.activityLimitPerUser].filter(
    (value) => Number.isFinite(value) && value > 0,
  );
  return limits.length > 0 ? Math.min(...limits) : 0;
}

/** 单次可购买上限：min(可用库存, 限购或 99, 99)；不可售时返回 1。 */
export function getSkuMaxQuantity(sku: SkuDto | null): number {
  if (!sku || sku.status !== 1 || sku.stockAvailable <= 0) return 1;
  const limit = getSkuPurchaseLimit(sku);
  return Math.max(1, Math.min(sku.stockAvailable, limit > 0 ? limit : 99, 99));
}

export function getSkuLimitHints(sku: SkuDto | null): string[] {
  if (!sku) return [];
  const hints: string[] = [];
  if (sku.activityLimitPerUser > 0) hints.push(`活动限购 ${sku.activityLimitPerUser} 件`);
  if (sku.perUserLimit > 0) hints.push(`每人限购 ${sku.perUserLimit} 件`);
  return hints;
}

/** 库存文案：>10 有货；1-10 仅剩 N 件；0 或禁用 已售罄。 */
export function getStockMeta(sku: SkuDto | null): StockMeta {
  if (!sku || sku.status !== 1 || sku.stockAvailable <= 0) {
    return { label: '已售罄', tone: 'neutral', available: false, low: false };
  }
  if (sku.stockAvailable <= 10) {
    return { label: `仅剩 ${sku.stockAvailable} 件`, tone: 'warning', available: true, low: true };
  }
  return { label: '有货', tone: 'success', available: true, low: false };
}

export function isPositiveMoney(value: string | number | null | undefined): boolean {
  return isPositiveMoneyValue(value);
}

export function buildSpecsView(
  specs: SpecDimensionDto[],
  skus: SkuDto[],
  selected: SelectedSpecs,
): SpecDimensionView[] {
  return specs.map((dim) => ({
    name: dim.name,
    selectedValue: selected[dim.name] ?? '',
    values: dim.values.map((value) => ({
      value,
      selected: selected[dim.name] === value,
      available: isOptionAvailable(specs, skus, selected, dim.name, value),
    })),
  }));
}

export function getSkuDisplayName(sku: SkuDto | null): string {
  if (!sku) return '';
  return sku.name || formatSpecValues(sku.specValues) || '标准规格';
}

export function getMissingDimensions(specs: SpecDimensionDto[], selected: SelectedSpecs): string[] {
  return specs.filter((dim) => !selected[dim.name]).map((dim) => dim.name);
}

export function buildSkuSnapshot(specs: SpecDimensionDto[], skus: SkuDto[], selected: SelectedSpecs) {
  const matchedSku = findMatchedSku(specs, skus, selected);
  const stock = getStockMeta(matchedSku);
  const maxQuantity = getSkuMaxQuantity(matchedSku);
  const hints = getSkuLimitHints(matchedSku);
  return {
    matchedSku,
    stock,
    maxQuantity,
    limitHints: hints,
    specsView: buildSpecsView(specs, skus, selected),
    missingDims: getMissingDimensions(specs, selected),
    skuName: formatSpecValues(matchedSku?.specValues) || matchedSku?.name || '',
  };
}
