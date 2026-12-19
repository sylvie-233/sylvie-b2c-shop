import { APP_CONFIG } from '../config';
import type {
  CartCountDto,
  CartItemDto,
  CartView,
  MergeCartResult,
} from '../types/api';
import { EVENTS, events } from '../utils/events';
import { centsToYuan, yuanToCents } from '../utils/format';
import { request } from './request';
import { getSession, isLoggedIn } from './session';

const GUEST_CART_KEY = 'sylvie_mini_guest_cart_v1';

export interface GuestCartItem {
  skuId: number;
  productId: number;
  productName: string;
  skuName: string;
  specValues: Record<string, string>;
  imageUrl: string;
  price: string;
  originalPrice: string;
  quantity: number;
  selected: boolean;
  addedAt: number;
}

export type GuestCartInput = Pick<GuestCartItem, 'skuId' | 'productId' | 'productName' | 'price'> &
  Partial<
    Pick<
      GuestCartItem,
      'skuName' | 'specValues' | 'imageUrl' | 'originalPrice' | 'quantity' | 'selected'
    >
  >;

export interface CartLine {
  key: string;
  itemId: number | null;
  skuId: number;
  isGuest: boolean;
  productId: number;
  productName: string;
  skuName: string;
  specText: string;
  specValues: Record<string, string>;
  imageUrl: string;
  price: string;
  originalPrice: string;
  quantity: number;
  selected: boolean;
  subtotal: string;
  maxQuantity: number;
  valid: boolean;
  invalidReason: string;
}

export interface GuestCartSummary {
  totalQuantity: number;
  selectedCount: number;
  selectedAmount: string;
  allSelected: boolean;
  invalidCount: number;
}

let guestCache: GuestCartItem[] | null = null;

function clampQuantity(value: number, max = APP_CONFIG.guestCartMaxQuantity): number {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 1;
  return Math.min(Math.max(1, safe), max);
}

function readGuestCart(): GuestCartItem[] {
  if (guestCache) return guestCache;
  try {
    const raw = wx.getStorageSync(GUEST_CART_KEY);
    if (Array.isArray(raw)) {
      guestCache = raw
        .filter((item): item is GuestCartItem => Boolean(item && typeof item.skuId === 'number'))
        .map((item) => ({
          ...item,
          quantity: clampQuantity(item.quantity ?? 1),
          selected: item.selected !== false,
          specValues: item.specValues ?? {},
          addedAt: item.addedAt ?? Date.now(),
        }));
      return guestCache;
    }
  } catch {
    // 忽略本地存储异常
  }
  guestCache = [];
  return guestCache;
}

function writeGuestCart(items: GuestCartItem[]): void {
  guestCache = items;
  try {
    wx.setStorageSync(GUEST_CART_KEY, items);
  } catch {
    // 存储满或异常时只保留内存态
  }
}

export function getGuestCart(): GuestCartItem[] {
  return readGuestCart();
}

export function computeGuestSummary(items: GuestCartItem[]): GuestCartSummary {
  let totalQuantity = 0;
  let selectedCount = 0;
  let selectedCents = 0;
  let invalidCount = 0;
  for (const item of items) {
    const qty = clampQuantity(item.quantity);
    totalQuantity += qty;
    if (item.selected) {
      selectedCount += qty;
      selectedCents += Math.max(0, yuanToCents(item.price)) * qty;
    }
    if (!item.skuId || !item.productId) invalidCount += 1;
  }
  return {
    totalQuantity,
    selectedCount,
    selectedAmount: centsToYuan(selectedCents),
    allSelected: items.length > 0 && items.every((item) => item.selected),
    invalidCount,
  };
}

export function addGuestCartItem(input: GuestCartInput): GuestCartItem[] {
  const items = [...readGuestCart()];
  const quantity = clampQuantity(input.quantity ?? 1);
  const index = items.findIndex((item) => item.skuId === input.skuId);
  if (index >= 0) {
    const existing = items[index] as GuestCartItem;
    items[index] = {
      ...existing,
      productId: input.productId ?? existing.productId,
      productName: input.productName || existing.productName,
      skuName: input.skuName ?? existing.skuName,
      specValues: input.specValues ?? existing.specValues,
      imageUrl: input.imageUrl ?? existing.imageUrl,
      price: input.price || existing.price,
      originalPrice: input.originalPrice ?? existing.originalPrice,
      quantity: clampQuantity(existing.quantity + quantity),
      selected: input.selected === false ? existing.selected : true,
    };
  } else {
    if (items.length >= APP_CONFIG.guestCartMaxItems) {
      throw new Error('购物车商品已达上限，请先清理部分商品');
    }
    items.unshift({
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
      addedAt: Date.now(),
    });
  }
  writeGuestCart(items);
  events.emit(EVENTS.CART_CHANGED, computeGuestSummary(items));
  return items;
}

export function updateGuestQuantity(skuId: number, quantity: number): GuestCartItem[] {
  const items = readGuestCart().map((item) =>
    item.skuId === skuId ? { ...item, quantity: clampQuantity(quantity) } : item,
  );
  writeGuestCart(items);
  events.emit(EVENTS.CART_CHANGED, computeGuestSummary(items));
  return items;
}

export function toggleGuestSelected(skuId: number, selected?: boolean): GuestCartItem[] {
  const items = readGuestCart().map((item) =>
    item.skuId === skuId ? { ...item, selected: selected ?? !item.selected } : item,
  );
  writeGuestCart(items);
  events.emit(EVENTS.CART_CHANGED, computeGuestSummary(items));
  return items;
}

export function toggleGuestSelectAll(selected: boolean): GuestCartItem[] {
  const items = readGuestCart().map((item) => ({ ...item, selected }));
  writeGuestCart(items);
  events.emit(EVENTS.CART_CHANGED, computeGuestSummary(items));
  return items;
}

export function removeGuestItems(skuIds: number[]): GuestCartItem[] {
  const removeSet = new Set(skuIds);
  const items = readGuestCart().filter((item) => !removeSet.has(item.skuId));
  writeGuestCart(items);
  events.emit(EVENTS.CART_CHANGED, computeGuestSummary(items));
  return items;
}

export function clearGuestCart(): void {
  writeGuestCart([]);
  events.emit(EVENTS.CART_CHANGED, computeGuestSummary([]));
}

export function mapGuestToCartLine(item: GuestCartItem): CartLine {
  const specText =
    Object.values(item.specValues ?? {})
      .map((value) => String(value).trim())
      .filter(Boolean)
      .join(' / ') ||
    item.skuName ||
    '';
  const cents = Math.max(0, yuanToCents(item.price)) * clampQuantity(item.quantity);
  return {
    key: `guest-${item.skuId}`,
    itemId: null,
    skuId: item.skuId,
    isGuest: true,
    productId: item.productId,
    productName: item.productName,
    skuName: item.skuName || specText,
    specText,
    specValues: item.specValues ?? {},
    imageUrl: item.imageUrl,
    price: item.price,
    originalPrice: item.originalPrice || item.price,
    quantity: clampQuantity(item.quantity),
    selected: item.selected,
    subtotal: centsToYuan(cents),
    maxQuantity: APP_CONFIG.guestCartMaxQuantity,
    valid: Boolean(item.skuId && item.productId),
    invalidReason: '',
  };
}

export function mapServerToCartLine(item: CartItemDto): CartLine {
  const specText =
    Object.values(item.specValues ?? {})
      .map((value) => String(value).trim())
      .filter(Boolean)
      .join(' / ') ||
    item.skuName ||
    '';
  return {
    key: `server-${item.id}`,
    itemId: item.id,
    skuId: item.skuId,
    isGuest: false,
    productId: item.productId,
    productName: item.productName,
    skuName: item.skuName || specText,
    specText,
    specValues: item.specValues ?? {},
    imageUrl: item.imageUrl,
    price: item.effectivePrice,
    originalPrice: item.originalPrice || item.price,
    quantity: item.quantity,
    selected: item.selected,
    subtotal: item.subtotal,
    maxQuantity: Math.max(1, item.maxQuantity || 1),
    valid: item.valid,
    invalidReason: item.invalidReason ?? '',
  };
}

function setBadge(count: number): void {
  const app = getApp<IAppOption>();
  if (app?.globalData) app.globalData.cartCount = count;
  try {
    if (count > 0) {
      wx.setTabBarBadge({ index: 2, text: count > 99 ? '99+' : String(count) });
    } else {
      wx.removeTabBarBadge({ index: 2 });
    }
  } catch {
    // 非 tab 页面调用可能失败，回到 tab 页 onShow 时会再次同步
  }
}

export function setCartBadgeCount(count: number): void {
  setBadge(Math.max(0, Math.trunc(count || 0)));
  events.emit(EVENTS.CART_CHANGED, { count });
}

/** 同步底部购物车角标：登录取服务端数量，游客取本地件数。 */
export async function syncCartBadge(): Promise<number> {
  if (!isLoggedIn()) {
    const count = computeGuestSummary(readGuestCart()).totalQuantity;
    setBadge(count);
    return count;
  }
  try {
    const data = await request<CartCountDto>('/api/portal/cart/count');
    setBadge(data.count ?? 0);
    return data.count ?? 0;
  } catch {
    return getApp<IAppOption>()?.globalData?.cartCount ?? 0;
  }
}

// ===================== 服务端购物车 API =====================

export function fetchCart(): Promise<CartView> {
  return request<CartView>('/api/portal/cart');
}

export function addCartItem(skuId: number, quantity: number): Promise<CartView> {
  return request<CartView>('/api/portal/cart/items', {
    method: 'POST',
    data: { skuId, quantity },
  });
}

export function updateCartItem(
  id: number,
  payload: { quantity?: number; selected?: boolean },
): Promise<CartView> {
  return request<CartView>(`/api/portal/cart/items/${id}`, { method: 'PUT', data: payload });
}

export function deleteCartItem(id: number): Promise<CartView> {
  return request<CartView>(`/api/portal/cart/items/${id}`, { method: 'DELETE' });
}

export function selectAllCartItems(selected: boolean): Promise<CartView> {
  return request<CartView>('/api/portal/cart/select-all', { method: 'POST', data: { selected } });
}

export function removeCartItems(ids: number[]): Promise<CartView> {
  return request<CartView>('/api/portal/cart/remove', { method: 'POST', data: { ids } });
}

export function clearCart(onlyInvalid = false): Promise<CartView> {
  return request<CartView>('/api/portal/cart/clear', {
    method: 'POST',
    data: { onlyInvalid },
  });
}

export function applyCartView(view: CartView): void {
  const count = view.summary?.totalQuantity ?? 0;
  setBadge(count);
  events.emit(EVENTS.CART_CHANGED, { view, count });
}

/** 登录后合并游客购物车；无本地商品时不发请求。 */
export async function mergeGuestCartIfNeeded(): Promise<MergeCartResult | null> {
  if (!isLoggedIn()) return null;
  const items = readGuestCart();
  if (items.length === 0) return null;

  const result = await request<MergeCartResult>('/api/portal/cart/merge', {
    method: 'POST',
    data: { items: items.map((item) => ({ skuId: item.skuId, quantity: item.quantity })) },
  });
  clearGuestCart();
  if (result.cart) {
    applyCartView(result.cart);
  } else {
    await syncCartBadge();
  }
  return result;
}

export function isUsingGuestCart(): boolean {
  return !getSession();
}
