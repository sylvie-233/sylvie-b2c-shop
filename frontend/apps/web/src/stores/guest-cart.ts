import type { QueryClient } from '@tanstack/react-query';
import { apiCall, type ApiClient } from '@sylvie/api-client';
import { centsToYuan, yuanToCents } from '@sylvie/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MergeCartResult } from '@/lib/api-types';
import { getQueryClient } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from './auth';

export interface GuestCartItem {
  skuId: number;
  productId: number;
  productName: string;
  skuName: string;
  /** 规格值（与购物车接口 CartItemDto.specValues 保持一致：属性名 → 属性值） */
  specValues: Record<string, string>;
  imageUrl: string;
  price: string;
  originalPrice: string;
  quantity: number;
  selected: boolean;
}

export type GuestCartInput = Pick<GuestCartItem, 'skuId' | 'productId' | 'productName' | 'price'> &
  Partial<
    Pick<GuestCartItem, 'skuName' | 'specValues' | 'imageUrl' | 'originalPrice' | 'quantity' | 'selected'>
  >;

export interface GuestCartTotals {
  totalCount: number;
  selectedCount: number;
  selectedAmount: string;
}

export interface GuestCartState extends GuestCartTotals {
  items: GuestCartItem[];
  hydrated: boolean;
  addItem: (item: GuestCartInput) => void;
  updateQuantity: (skuId: number, quantity: number) => void;
  toggleSelected: (skuId: number) => void;
  selectAll: (selected?: boolean) => void;
  removeItem: (skuId: number) => void;
  clear: () => void;
  clearSelected: () => void;
}

export const GUEST_CART_MAX_QUANTITY = 99;

function clampQuantity(value: number, fallback = 1): number {
  if (!Number.isFinite(value)) return fallback;
  const int = Math.trunc(value);
  return Math.min(GUEST_CART_MAX_QUANTITY, Math.max(1, int));
}

function toCentsSafe(price: string): number {
  try {
    return Math.max(0, yuanToCents(price));
  } catch {
    return 0;
  }
}

/** 重新计算派生汇总：totalCount/selectedCount 为件数，selectedAmount 为元字符串（整数分累加）。 */
export function computeGuestCartTotals(items: GuestCartItem[]): GuestCartTotals {
  let totalCount = 0;
  let selectedCount = 0;
  let selectedCents = 0;

  for (const item of items) {
    const quantity = clampQuantity(item.quantity, 1);
    totalCount += quantity;
    if (item.selected) {
      selectedCount += quantity;
      selectedCents += toCentsSafe(item.price) * quantity;
    }
  }

  let selectedAmount = '0.00';
  try {
    selectedAmount = centsToYuan(selectedCents);
  } catch {
    selectedAmount = '0.00';
  }

  return { totalCount, selectedCount, selectedAmount };
}

/** 把规格对象拼接为展示文本，如 "曜石黑 / 12GB+256GB"。 */
export function formatSpecValues(specValues: Record<string, string> | null | undefined): string {
  if (!specValues) return '';
  return Object.values(specValues)
    .map((value) => String(value).trim())
    .filter(Boolean)
    .join(' / ');
}

const EMPTY_TOTALS: GuestCartTotals = { totalCount: 0, selectedCount: 0, selectedAmount: '0.00' };

/**
 * 游客购物车（localStorage 持久化，key: sylvie-web-guest-cart）。
 * 登录后由 mergeGuestCart 合并到服务端购物车并清空本地。
 */
export const useGuestCartStore = create<GuestCartState>()(
  persist(
    (set) => ({
      items: [],
      ...EMPTY_TOTALS,
      hydrated: false,

      addItem: (input) =>
        set((state) => {
          const quantity = clampQuantity(input.quantity ?? 1);
          const existingIndex = state.items.findIndex((item) => item.skuId === input.skuId);
          let items: GuestCartItem[];

          if (existingIndex >= 0) {
            const existing = state.items[existingIndex]!;
            const merged: GuestCartItem = {
              ...existing,
              productId: input.productId ?? existing.productId,
              productName: input.productName || existing.productName,
              skuName: input.skuName ?? existing.skuName,
              specValues: input.specValues ?? existing.specValues,
              imageUrl: input.imageUrl ?? existing.imageUrl,
              price: input.price || existing.price,
              originalPrice: input.originalPrice ?? existing.originalPrice,
              quantity: Math.min(GUEST_CART_MAX_QUANTITY, existing.quantity + quantity),
              selected: input.selected === false ? existing.selected : true,
            };
            items = state.items.map((item, index) => (index === existingIndex ? merged : item));
          } else {
            const next: GuestCartItem = {
              skuId: input.skuId,
              productId: input.productId,
              productName: input.productName,
              skuName: input.skuName ?? '',
              specValues: input.specValues ?? {},
              imageUrl: input.imageUrl ?? '',
              price: input.price,
              originalPrice: input.originalPrice ?? '',
              quantity,
              selected: input.selected ?? true,
            };
            items = [...state.items, next];
          }

          return { items, ...computeGuestCartTotals(items) };
        }),

      updateQuantity: (skuId, quantity) =>
        set((state) => {
          const nextQuantity = clampQuantity(quantity);
          const items = state.items.map((item) =>
            item.skuId === skuId ? { ...item, quantity: nextQuantity } : item,
          );
          return { items, ...computeGuestCartTotals(items) };
        }),

      toggleSelected: (skuId) =>
        set((state) => {
          const items = state.items.map((item) =>
            item.skuId === skuId ? { ...item, selected: !item.selected } : item,
          );
          return { items, ...computeGuestCartTotals(items) };
        }),

      selectAll: (selected = true) =>
        set((state) => {
          const items = state.items.map((item) => ({ ...item, selected }));
          return { items, ...computeGuestCartTotals(items) };
        }),

      removeItem: (skuId) =>
        set((state) => {
          const items = state.items.filter((item) => item.skuId !== skuId);
          return { items, ...computeGuestCartTotals(items) };
        }),

      clear: () => set({ items: [], ...EMPTY_TOTALS }),

      clearSelected: () =>
        set((state) => {
          const items = state.items.filter((item) => !item.selected);
          return { items, ...computeGuestCartTotals(items) };
        }),
    }),
    {
      name: 'sylvie-web-guest-cart',
      skipHydration: true,
      partialize: (state) => ({ items: state.items }),
      merge: (persistedState, currentState) => {
        const saved = persistedState as { items?: unknown } | null | undefined;
        const items = Array.isArray(saved?.items) ? (saved.items as GuestCartItem[]) : [];
        return {
          ...currentState,
          items,
          ...computeGuestCartTotals(items),
        };
      },
    },
  ),
);

/**
 * 登录后合并游客购物车：
 * - 未登录或本地无商品时直接返回 null，不发请求；
 * - 成功后清空本地购物车并 invalidate ['cart'] / ['cart-count']；
 * - 失败时抛出 ApiError，本地购物车保持不变，由调用方提示。
 */
export async function mergeGuestCart(
  apiClient: ApiClient,
  queryClient?: QueryClient,
): Promise<MergeCartResult | null> {
  const accessToken = useAuthStore.getState().accessToken;
  if (!accessToken) return null;

  const items = useGuestCartStore.getState().items;
  if (items.length === 0) return null;

  const result = await apiCall(
    apiClient.POST('/api/portal/cart/merge', {
      body: {
        items: items.map((item) => ({ skuId: item.skuId, quantity: item.quantity })),
      },
    }),
  );

  useGuestCartStore.getState().clear();

  const client = queryClient ?? getQueryClient();
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.cart }),
    client.invalidateQueries({ queryKey: queryKeys.cartCount }),
  ]);

  return result;
}
