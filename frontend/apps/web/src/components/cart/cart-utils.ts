import { centsToYuan, yuanToCents } from '@sylvie/shared';
import type { ApiSchemas } from '@/lib/api-types';

export type CartView = ApiSchemas['CartView'];
export type CartItemDto = ApiSchemas['CartItemDto'];
export type CartSummaryDto = ApiSchemas['CartSummaryDto'];

function toCents(value: string): number {
  try {
    return Math.max(0, yuanToCents(value));
  } catch {
    return 0;
  }
}

/** 由购物车明细重新计算汇总（与后端口径一致：金额只统计有效且选中的行；selectedCount 为有效选中行数）。 */
export function summarizeCartItems(
  items: CartItemDto[],
  freeShippingThreshold: string,
): CartSummaryDto {
  let totalQuantity = 0;
  let selectedValidLines = 0;
  let selectedCents = 0;
  let validCount = 0;
  let invalidCount = 0;

  for (const item of items) {
    const quantity = Number.isFinite(item.quantity) ? Math.max(0, Math.trunc(item.quantity)) : 0;
    totalQuantity += quantity;
    if (!item.valid) {
      invalidCount += 1;
      continue;
    }
    validCount += 1;
    if (item.selected) {
      selectedValidLines += 1;
      selectedCents += toCents(item.effectivePrice) * quantity;
    }
  }

  const thresholdCents = toCents(freeShippingThreshold);
  return {
    totalQuantity,
    selectedCount: selectedValidLines,
    selectedGoodsAmount: centsToYuan(selectedCents),
    freeShippingThreshold,
    gapToFreeShipping: centsToYuan(Math.max(0, thresholdCents - selectedCents)),
    allSelected: validCount > 0 && selectedValidLines === validCount,
    validCount,
    invalidCount,
  };
}

/** 本地乐观更新某行数量/选中状态，并重算小计与汇总。 */
export function patchCartItem(
  view: CartView,
  itemId: number,
  patch: { quantity?: number; selected?: boolean },
): CartView {
  const items = view.items.map((item) => {
    if (item.id !== itemId) return item;
    const quantity = patch.quantity ?? item.quantity;
    const selected = patch.selected ?? item.selected;
    return {
      ...item,
      quantity,
      selected,
      subtotal: centsToYuan(toCents(item.effectivePrice) * Math.max(0, quantity)),
    };
  });
  return {
    items,
    summary: summarizeCartItems(items, view.summary.freeShippingThreshold),
  };
}

/** 本地乐观移除某行并重算汇总（用于删除撤销前的即时反馈）。 */
export function removeCartItem(view: CartView, itemId: number): CartView {
  const items = view.items.filter((item) => item.id !== itemId);
  return {
    items,
    summary: summarizeCartItems(items, view.summary.freeShippingThreshold),
  };
}

/** 本地乐观设置全选状态并重算汇总。 */
export function selectAllCartItems(view: CartView, selected: boolean): CartView {
  const items = view.items.map((item) => (item.valid ? { ...item, selected } : item));
  return {
    items,
    summary: summarizeCartItems(items, view.summary.freeShippingThreshold),
  };
}

/** 已选有效商品件数（数量之和）。 */
export function countSelectedQuantity(view: CartView): number {
  return view.items.reduce(
    (sum, item) => sum + (item.valid && item.selected ? Math.max(0, item.quantity) : 0),
    0,
  );
}

export function calcGapToFreeShipping(selectedAmount: string, threshold: string): string {
  const gap = Math.max(0, toCents(threshold) - toCents(selectedAmount));
  return centsToYuan(gap);
}

export function productSubtotal(price: string, quantity: number): string {
  return centsToYuan(toCents(price) * Math.max(0, quantity));
}
