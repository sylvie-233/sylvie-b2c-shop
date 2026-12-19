'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatMoney, yuanToCents, centsToYuan} from '@sylvie/shared';
import {
  Button,
  Checkbox,
  ConfirmDialog,
  Icon,
  PriceText,
  QuantityStepper,
  Skeleton,
  Spinner,
  useToast,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import { getCartRecordedPrice } from '@/lib/cart-price';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import {
  computeGuestCartTotals,
  formatSpecValues,
  GUEST_CART_MAX_QUANTITY,
  mergeGuestCart,
  useGuestCartStore,
  type GuestCartItem,
} from '@/stores/guest-cart';
import {
  calcGapToFreeShipping,
  countSelectedQuantity,
  patchCartItem,
  productSubtotal,
  removeCartItem,
  selectAllCartItems,
  type CartItemDto,
  type CartView,
} from './cart-utils';

const GUEST_FREE_SHIPPING_THRESHOLD = '99.00';

interface CartLine {
  key: string;
  /** 服务端购物车项 ID；游客行为 null */
  itemId: number | null;
  skuId: number;
  isGuest: boolean;
  productId: number;
  productName: string;
  subtitle: string;
  skuName: string;
  specText: string;
  imageUrl: string;
  price: string;
  originalPrice: string;
  activityPrice: string | null;
  quantity: number;
  selected: boolean;
  subtotal: string;
  maxQuantity: number;
  valid: boolean;
  invalidReason: string;
}

function mapServerLine(item: CartItemDto): CartLine {
  return {
    key: `server-${item.id}`,
    itemId: item.id,
    skuId: item.skuId,
    isGuest: false,
    productId: item.productId,
    productName: item.productName,
    subtitle: item.subtitle ?? '',
    skuName: item.skuName ?? '',
    specText: formatSpecValues(item.specValues) || item.skuName || '',
    imageUrl: item.imageUrl ?? '',
    price: item.effectivePrice,
    originalPrice: item.originalPrice || item.price,
    activityPrice: item.activityPrice ?? null,
    quantity: item.quantity,
    selected: item.selected,
    subtotal: item.subtotal || productSubtotal(item.effectivePrice, item.quantity),
    maxQuantity: Math.max(1, item.maxQuantity || 1),
    valid: item.valid,
    invalidReason: item.invalidReason ?? '',
  };
}

function mapGuestLine(item: GuestCartItem): CartLine {
  return {
    key: `guest-${item.skuId}`,
    itemId: null,
    skuId: item.skuId,
    isGuest: true,
    productId: item.productId,
    productName: item.productName,
    subtitle: '',
    skuName: item.skuName ?? '',
    specText: formatSpecValues(item.specValues) || item.skuName || '',
    imageUrl: item.imageUrl ?? '',
    price: item.price,
    originalPrice: item.originalPrice || item.price,
    activityPrice: null,
    quantity: item.quantity,
    selected: item.selected,
    subtotal: productSubtotal(item.price, item.quantity),
    maxQuantity: GUEST_CART_MAX_QUANTITY,
    valid: true,
    invalidReason: '',
  };
}

function truncateText(text: string, max = 14): string {
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : text;
}

function CartSkeleton() {
  return (
    <div className="shop-container py-6 md:py-8" role="status" aria-live="polite" aria-label="购物车加载中">
      <Skeleton className="h-7 w-28" />
      <Skeleton className="mt-2.5 h-4 w-48" />
      <div className="mt-6 space-y-3">
        {[0, 1, 2].map((row) => (
          <div key={row} className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs">
            <div className="flex items-start gap-4">
              <Skeleton className="mt-1 h-5 w-5" radius="sm" />
              <Skeleton className="h-24 w-24 shrink-0" radius="xl" />
              <div className="flex-1 space-y-2.5">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
                <Skeleton className="h-6 w-28" radius="md" />
                <div className="flex items-center justify-between pt-2">
                  <Skeleton className="h-8 w-28" radius="lg" />
                  <Skeleton className="h-8 w-16" radius="lg" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">正在加载购物车…</span>
    </div>
  );
}

function safeCents(value: string): number {
  try {
    return Math.max(0, yuanToCents(value));
  } catch {
    return 0;
  }
}

function FreeShippingHint({
  selectedAmount,
  threshold,
  gapToFreeShipping,
  compact = false,
}: {
  selectedAmount: string;
  threshold: string;
  gapToFreeShipping: string;
  compact?: boolean;
}) {
  const gapCents = safeCents(gapToFreeShipping);
  const thresholdCents = safeCents(threshold);
  const selectedCents = safeCents(selectedAmount);
  const pct =
    thresholdCents > 0 ? Math.min(100, Math.floor((selectedCents * 100) / thresholdCents)) : 100;
  const reached = gapCents <= 0;

  if (compact) {
    return (
      <p className="flex items-center gap-1 text-[11px] leading-4 text-ink-500">
        <Icon
          name={reached ? 'check-circle' : 'truck'}
          size={13}
          className={reached ? 'text-success-600' : 'text-brand-500'}
        />
        {reached
          ? `已满 ${formatMoney(threshold)} 享包邮`
          : `再买 ${formatMoney(gapToFreeShipping)} 即可包邮`}
      </p>
    );
  }

  return (
    <div className="rounded-xl bg-brand-50/70 px-3.5 py-3">
      <div className="flex items-center gap-2 text-xs leading-5 text-ink-700">
        <Icon
          name={reached ? 'check-circle' : 'truck'}
          size={15}
          className={reached ? 'text-success-600' : 'text-brand-500'}
        />
        {reached ? (
          <span>
            已满 <span className="font-semibold text-ink-900">{formatMoney(threshold)}</span>
            ，享受包邮优惠
          </span>
        ) : (
          <span>
            再买 <span className="font-semibold text-brand-600">{formatMoney(gapToFreeShipping)}</span>{' '}
            即可享包邮（满 {formatMoney(threshold)}）
          </span>
        )}
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="包邮进度"
      >
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500',
            reached ? 'bg-success-500' : 'bg-brand-500',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function CartPageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const authHydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isLoggedIn = Boolean(accessToken);

  const guestHydrated = useGuestCartStore((state) => state.hydrated);
  const guestItems = useGuestCartStore((state) => state.items);
  const guestTotalCount = useGuestCartStore((state) => state.totalCount);
  const guestSelectedQty = useGuestCartStore((state) => state.selectedCount);
  const guestSelectedAmount = useGuestCartStore((state) => state.selectedAmount);
  const guestUpdateQuantity = useGuestCartStore((state) => state.updateQuantity);
  const guestToggleSelected = useGuestCartStore((state) => state.toggleSelected);
  const guestSelectAll = useGuestCartStore((state) => state.selectAll);
  const guestRemoveItem = useGuestCartStore((state) => state.removeItem);
  const guestClear = useGuestCartStore((state) => state.clear);

  const ready = authHydrated && guestHydrated;

  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const mergingRef = useRef(false);
  const mergeAttemptedRef = useRef(false);

  const [rowBusy, setRowBusy] = useState<Record<number, boolean>>({});
  const [selectAllBusy, setSelectAllBusy] = useState(false);
  const [clearing, setClearing] = useState<'all' | 'invalid' | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const cartQuery = useQuery({
    queryKey: queryKeys.cart,
    queryFn: () => apiCall(portalClient.GET('/api/portal/cart')),
    enabled: ready && isLoggedIn,
  });
  const serverCart = cartQuery.data;

  const runMerge = useCallback(async () => {
    if (mergingRef.current) return;
    mergingRef.current = true;
    setMerging(true);
    setMergeError(null);
    try {
      const result = await mergeGuestCart(portalClient, queryClient);
      if (result) {
        queryClient.setQueryData(queryKeys.cart, result.cart);
        if (result.mergedCount > 0) {
          toast.success(`已将 ${result.mergedCount} 件游客购物车商品合并到账户`);
        }
        if (result.skipped.length > 0) {
          const reasons = Array.from(
            new Set(result.skipped.map((item) => item.reason).filter(Boolean)),
          );
          toast.warning(
            `有 ${result.skipped.length} 件商品未能合并${reasons.length ? `：${reasons.join('；')}` : ''}`,
          );
        }
      }
    } catch (error) {
      const message = getErrorMessage(error);
      setMergeError(message);
      toast.error(`合并游客购物车失败：${message}`);
    } finally {
      mergingRef.current = false;
      setMerging(false);
    }
  }, [queryClient, toast]);

  useEffect(() => {
    if (!ready || !isLoggedIn || guestItems.length === 0 || mergeAttemptedRef.current) return;
    mergeAttemptedRef.current = true;
    void runMerge();
  }, [ready, isLoggedIn, guestItems.length, runMerge]);

  const serverLines = (serverCart?.items ?? []).map(mapServerLine);
  const guestLines = guestItems.map(mapGuestLine);
  const lines = isLoggedIn ? serverLines : guestLines;

  const serverSummary = serverCart?.summary;
  const selectedQuantity =
    isLoggedIn && serverCart ? countSelectedQuantity(serverCart) : guestSelectedQty;
  const selectedAmount =
    isLoggedIn && serverCart ? serverCart.summary.selectedGoodsAmount : guestSelectedAmount;
  const freeShippingThreshold =
    isLoggedIn && serverCart ? serverCart.summary.freeShippingThreshold : GUEST_FREE_SHIPPING_THRESHOLD;
  const gapToFreeShipping =
    isLoggedIn && serverCart
      ? serverCart.summary.gapToFreeShipping
      : calcGapToFreeShipping(guestSelectedAmount, GUEST_FREE_SHIPPING_THRESHOLD);
  const validCount = isLoggedIn && serverSummary ? serverSummary.validCount : guestItems.length;
  const invalidCount = isLoggedIn && serverSummary ? serverSummary.invalidCount : 0;
  const selectedValidLines =
    isLoggedIn && serverSummary
      ? serverSummary.selectedCount
      : guestItems.filter((item) => item.selected).length;
  const allSelected =
    isLoggedIn && serverSummary
      ? serverSummary.allSelected
      : guestItems.length > 0 && guestItems.every((item) => item.selected);
  const someSelected = selectedValidLines > 0 && !allSelected;

  const totalItems = isLoggedIn ? (serverCart?.summary.totalQuantity ?? 0) : guestTotalCount;
  const canCheckout = selectedQuantity > 0 && validCount > 0 && !merging;
  const hasGuestItems = guestItems.length > 0;
  const pendingMergeStart = isLoggedIn && hasGuestItems && !mergeAttemptedRef.current;
  const showLoading =
    !ready ||
    (isLoggedIn && cartQuery.isPending) ||
    (isLoggedIn && (merging || pendingMergeStart) && lines.length === 0);

  const setRowPending = (id: number, busy: boolean) => {
    setRowBusy((prev) => {
      if (busy) return { ...prev, [id]: true };
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const commitItemUpdate = async (
    itemId: number,
    patch: { quantity?: number; selected?: boolean },
  ) => {
    if (!serverCart || rowBusy[itemId]) return;
    const current = queryClient.getQueryData<CartView>(queryKeys.cart) ?? serverCart;
    const snapshot = current;
    queryClient.setQueryData(queryKeys.cart, patchCartItem(current, itemId, patch));
    setRowPending(itemId, true);
    try {
      const updated = await apiCall(
        portalClient.PUT('/api/portal/cart/items/{id}', {
          params: { path: { id: itemId } },
          body: patch,
        }),
      );
      queryClient.setQueryData(queryKeys.cart, updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.cartCount });
    } catch (error) {
      queryClient.setQueryData(queryKeys.cart, snapshot);
      toast.error(getErrorMessage(error));
      void cartQuery.refetch();
    } finally {
      setRowPending(itemId, false);
    }
  };

  const handleToggleSelected = (line: CartLine) => {
    if (!line.valid) return;
    if (!isLoggedIn || line.itemId === null) {
      guestToggleSelected(line.skuId);
      return;
    }
    if (rowBusy[line.itemId]) return;
    void commitItemUpdate(line.itemId, { selected: !line.selected });
  };

  const handleQuantityChange = (line: CartLine, nextValue: number) => {
    if (!line.valid) return;
    const max = Math.max(1, line.maxQuantity);
    const next = Math.min(max, Math.max(1, Math.trunc(nextValue)));
    if (next === line.quantity) return;
    if (!isLoggedIn || line.itemId === null) {
      guestUpdateQuantity(line.skuId, next);
      return;
    }
    if (rowBusy[line.itemId]) return;
    void commitItemUpdate(line.itemId, { quantity: next });
  };

  const showGuestUndoToast = (line: CartLine, snapshot: GuestCartItem) => {
    let toastId = '';
    toastId = toast.show({
      tone: 'info',
      duration: 5000,
      message: (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0">已删除「{truncateText(line.productName)}」</span>
          <button
            type="button"
            className="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold text-brand-600 underline underline-offset-2 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            onClick={() => {
              toast.dismiss(toastId);
              const currentItems = useGuestCartStore.getState().items;
              const items = [...currentItems.filter((item) => item.skuId !== snapshot.skuId), snapshot];
              useGuestCartStore.setState({ items, ...computeGuestCartTotals(items) });
              toast.success('已恢复商品');
            }}
          >
            撤销
          </button>
        </div>
      ),
    });
  };

  const showServerUndoToast = (line: CartLine) => {
    let undoing = false;
    const toastId = toast.show({
      tone: 'info',
      duration: 5000,
      message: (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0">已删除「{truncateText(line.productName)}」</span>
          <button
            type="button"
            className="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold text-brand-600 underline underline-offset-2 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            onClick={(event) => {
              if (undoing) return;
              undoing = true;
              const button = event.currentTarget;
              button.disabled = true;
              void (async () => {
                try {
                  const updated = await apiCall(
                    portalClient.POST('/api/portal/cart/items', {
                      body: { skuId: line.skuId, quantity: line.quantity },
                    }),
                  );
                  queryClient.setQueryData(queryKeys.cart, updated);
                  void queryClient.invalidateQueries({ queryKey: queryKeys.cartCount });
                  toast.dismiss(toastId);
                  toast.success('已恢复商品');
                } catch (error) {
                  undoing = false;
                  button.disabled = false;
                  toast.error(getErrorMessage(error));
                }
              })();
            }}
          >
            撤销
          </button>
        </div>
      ),
    });
  };

  const handleRemoveLine = (line: CartLine) => {
    if (!isLoggedIn || line.itemId === null) {
      const snapshot = guestItems.find((item) => item.skuId === line.skuId);
      if (!snapshot) return;
      guestRemoveItem(line.skuId);
      showGuestUndoToast(line, snapshot);
      return;
    }
    if (!serverCart || rowBusy[line.itemId]) return;
    const itemId = line.itemId;
    const current = queryClient.getQueryData<CartView>(queryKeys.cart) ?? serverCart;
    const snapshot = current;
    queryClient.setQueryData(queryKeys.cart, removeCartItem(current, itemId));
    setRowPending(itemId, true);
    void (async () => {
      try {
        const updated = await apiCall(
          portalClient.DELETE('/api/portal/cart/items/{id}', {
            params: { path: { id: itemId } },
          }),
        );
        queryClient.setQueryData(queryKeys.cart, updated);
        void queryClient.invalidateQueries({ queryKey: queryKeys.cartCount });
        showServerUndoToast(line);
      } catch (error) {
        queryClient.setQueryData(queryKeys.cart, snapshot);
        toast.error(getErrorMessage(error));
        void cartQuery.refetch();
      } finally {
        setRowPending(itemId, false);
      }
    })();
  };

  const handleSelectAll = async (nextSelected: boolean) => {
    if (!isLoggedIn) {
      guestSelectAll(nextSelected);
      return;
    }
    if (!serverCart || selectAllBusy) return;
    const current = queryClient.getQueryData<CartView>(queryKeys.cart) ?? serverCart;
    const snapshot = current;
    queryClient.setQueryData(queryKeys.cart, selectAllCartItems(current, nextSelected));
    setSelectAllBusy(true);
    try {
      const updated = await apiCall(
        portalClient.POST('/api/portal/cart/select-all', {
          body: { selected: nextSelected },
        }),
      );
      queryClient.setQueryData(queryKeys.cart, updated);
    } catch (error) {
      queryClient.setQueryData(queryKeys.cart, snapshot);
      toast.error(getErrorMessage(error));
      void cartQuery.refetch();
    } finally {
      setSelectAllBusy(false);
    }
  };

  const clearCart = async (onlyInvalid: boolean) => {
    if (!isLoggedIn) {
      guestClear();
      toast.success('购物车已清空');
      return;
    }
    if (clearing) return;
    setClearing(onlyInvalid ? 'invalid' : 'all');
    try {
      const updated = await apiCall(
        portalClient.POST('/api/portal/cart/clear', {
          body: { onlyInvalid },
        }),
      );
      queryClient.setQueryData(queryKeys.cart, updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.cartCount });
      toast.success(onlyInvalid ? '已清理失效商品' : '购物车已清空');
    } catch (error) {
      toast.error(getErrorMessage(error));
      throw error;
    } finally {
      setClearing(null);
    }
  };

  const handleCheckout = () => {
    if (!canCheckout) return;
    if (!isLoggedIn) {
      router.push(`/login?redirect=${encodeURIComponent('/cart')}`);
      return;
    }
    router.push('/checkout');
  };

  if (showLoading) {
    return <CartSkeleton />;
  }

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <nav aria-label="面包屑" className="mb-1 flex items-center gap-1 text-xs text-ink-400">
          <Link href="/" className="transition-colors hover:text-brand-600">
            首页
          </Link>
          <Icon name="chevron-right" size={12} />
          <span className="text-ink-600">购物车</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">购物车</h1>
        <p className="mt-1 text-sm text-ink-500">
          共 {totalItems} 件商品
          {isLoggedIn ? '' : '（游客购物车，登录后自动合并）'}
        </p>
      </div>
      <Link
        href="/search"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
      >
        <Icon name="arrow-left" size={15} />
        继续逛逛
      </Link>
    </div>
  );

  const mergeBanner =
    isLoggedIn && merging ? (
      <div
        role="status"
        className="mt-4 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-700"
      >
        <Spinner size="sm" className="text-brand-600" />
        正在合并游客购物车商品…
      </div>
    ) : isLoggedIn && mergeError && hasGuestItems ? (
      <div
        role="alert"
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
      >
        <div className="flex min-w-0 items-start gap-2">
          <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
          <span className="break-words">
            游客购物车中的 {guestItems.length} 件商品未能合并：{mergeError}
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={() => void runMerge()}>
          重试合并
        </Button>
      </div>
    ) : null;

  if (isLoggedIn && cartQuery.isError && !serverCart) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {header}
        {mergeBanner}
        <div className="mt-6 rounded-2xl border border-danger-200 bg-danger-50/60 p-8 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs">
            <Icon name="alert-circle" size={26} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink-900">购物车加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(cartQuery.error)}</p>
          <Button
            className="mt-5"
            onClick={() => void cartQuery.refetch()}
            loading={cartQuery.isFetching}
            leftIcon={<Icon name="refresh" size={15} />}
          >
            重新加载
          </Button>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {header}
        {mergeBanner}
        <div className="mt-6 rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="shopping-cart"
            title="购物车还是空的"
            description={
              isLoggedIn
                ? '去挑选心仪的好物，加入购物车后在这里统一结算。'
                : '登录后购物车将自动同步到账户，随时随地下单更方便。'
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/search"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  去逛逛
                  <Icon name="arrow-right" size={15} />
                </Link>
                {isLoggedIn ? (
                  <Link
                    href="/orders"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    查看我的订单
                  </Link>
                ) : (
                  <Link
                    href={`/login?redirect=${encodeURIComponent('/cart')}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <Icon name="user" size={15} />
                    登录同步购物车
                  </Link>
                )}
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const inlineError =
    isLoggedIn && cartQuery.isError ? (
      <div
        role="alert"
        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-2.5 text-xs text-warning-700"
      >
        <span className="flex items-center gap-1.5">
          <Icon name="alert-circle" size={14} />
          购物车信息刷新失败：{getErrorMessage(cartQuery.error)}
        </span>
        <button
          type="button"
          onClick={() => void cartQuery.refetch()}
          className="font-semibold text-warning-700 underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
        >
          重试
        </button>
      </div>
    ) : null;

  const hasRowBusy = Object.keys(rowBusy).length > 0;
  const selectAllDisabled = isLoggedIn
    ? selectAllBusy || hasRowBusy || !serverCart || validCount === 0
    : guestItems.length === 0;

  const desktopActions = (
    <aside className="hidden lg:block">
      <div className="sticky top-24 rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">结算信息</h2>
        <div className="mt-4">
          <FreeShippingHint
            selectedAmount={selectedAmount}
            threshold={freeShippingThreshold}
            gapToFreeShipping={gapToFreeShipping}
          />
        </div>
        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-ink-600">
            <dt>已选商品</dt>
            <dd className="font-medium text-ink-900 tabular-nums">{selectedQuantity} 件</dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-ink-600">商品合计</dt>
            <dd>
              <PriceText price={selectedAmount} size="lg" />
            </dd>
          </div>
        </dl>
        <Button
          size="lg"
          fullWidth
          className="mt-5"
          disabled={!canCheckout}
          loading={merging}
          onClick={handleCheckout}
          rightIcon={!merging ? <Icon name="arrow-right" size={16} /> : undefined}
        >
          去结算
        </Button>
        <p className="mt-2.5 text-center text-xs leading-5 text-ink-500">
          {isLoggedIn
            ? selectedQuantity > 0
              ? '运费与优惠将在结算页计算'
              : '请先勾选要结算的商品'
            : '登录后结算，购物车商品将自动合并'}
        </p>
      </div>
    </aside>
  );

  const mobileCheckoutBar = (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem_+_env(safe-area-inset-bottom))] z-30 border-t border-ink-200/80 bg-surface/95 shadow-[0_-8px_24px_-16px_rgba(12,10,9,0.35)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto flex max-w-[75rem] items-center gap-3 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-ink-500">合计</span>
            <PriceText price={selectedAmount} size="md" />
            <span className="text-[11px] text-ink-400">({selectedQuantity} 件)</span>
          </div>
          <FreeShippingHint
            selectedAmount={selectedAmount}
            threshold={freeShippingThreshold}
            gapToFreeShipping={gapToFreeShipping}
            compact
          />
        </div>
        <Button
          size="md"
          disabled={!canCheckout}
          loading={merging}
          onClick={handleCheckout}
          className="h-11 min-w-[104px] px-5"
        >
          去结算
        </Button>
      </div>
    </div>
  );

  return (
    <div className="shop-container py-5 pb-44 md:py-8 lg:pb-12">
      {header}
      {mergeBanner}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200/70 bg-surface px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <Checkbox
            checked={allSelected}
            indeterminate={someSelected}
            disabled={selectAllDisabled}
            onChange={(event) => void handleSelectAll(event.target.checked)}
            label={
              <span className="text-sm font-medium text-ink-800">
                全选
                <span className="ml-1.5 text-xs font-normal text-ink-500">
                  （有效 {validCount} 件{selectedValidLines > 0 ? `，已选 ${selectedQuantity} 件` : ''}）
                </span>
              </span>
            }
          />
          {isLoggedIn && invalidCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-danger-50 px-2.5 py-1 text-[11px] font-medium text-danger-700">
              <Icon name="alert-circle" size={12} />
              {invalidCount} 件失效
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isLoggedIn && invalidCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              loading={clearing === 'invalid'}
              disabled={clearing !== null || hasRowBusy || selectAllBusy}
              onClick={() => void clearCart(true).catch(() => undefined)}
              leftIcon={clearing !== 'invalid' ? <Icon name="trash" size={14} /> : undefined}
            >
              清理失效
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            disabled={clearing !== null || hasRowBusy || selectAllBusy}
            onClick={() => setConfirmClearOpen(true)}
            leftIcon={<Icon name="trash" size={14} />}
            className="text-ink-500 hover:text-danger-600"
          >
            清空购物车
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {inlineError}
          <ul className="space-y-3">
            {lines.map((line) => {
              const rowPending = line.itemId !== null && Boolean(rowBusy[line.itemId]);
              return (
                <li
                  key={line.key}
                  className={cn(
                    'rounded-2xl border bg-surface p-3.5 shadow-xs transition-colors sm:p-4',
                    line.valid
                      ? 'border-ink-200/70 hover:border-ink-300'
                      : 'border-ink-200/70 bg-ink-50/60',
                  )}
                >
                  <div className="flex items-start gap-3 sm:gap-4">
                    <div className="flex shrink-0 items-center pt-0.5">
                      <Checkbox
                        checked={line.valid && line.selected}
                        disabled={!line.valid || rowPending || selectAllBusy}
                        onChange={() => handleToggleSelected(line)}
                        aria-label={`选择 ${line.productName}`}
                      />
                    </div>

                    <Link
                      href={`/product/${line.productId}`}
                      className="relative block h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-ink-100 sm:h-24 sm:w-24"
                      aria-label={`查看商品 ${line.productName}`}
                    >
                      {line.imageUrl ? (
                        <img
                          src={line.imageUrl}
                          alt={line.productName}
                          loading="lazy"
                          decoding="async"
                          className={cn(
                            'h-full w-full object-cover transition-transform duration-300 hover:scale-105',
                            !line.valid && 'opacity-60 grayscale-[45%]',
                          )}
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-ink-300">
                          <Icon name="package" size={28} />
                        </span>
                      )}
                      {!line.valid ? (
                        <span className="absolute inset-x-0 bottom-0 bg-ink-900/75 py-0.5 text-center text-[10px] font-medium text-white">
                          已失效
                        </span>
                      ) : null}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={`/product/${line.productId}`}
                            className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900 transition-colors hover:text-brand-600 sm:text-[15px]"
                          >
                            {line.productName}
                          </Link>
                          {line.subtitle ? (
                            <p className="mt-1 line-clamp-1 text-xs leading-4 text-ink-500">
                              {line.subtitle}
                            </p>
                          ) : null}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {line.specText ? (
                              <span className="inline-flex max-w-full items-center truncate rounded-md bg-ink-100 px-2 py-0.5 text-[11px] leading-4 text-ink-600">
                                {line.specText}
                              </span>
                            ) : null}
                            {line.activityPrice && line.valid ? (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] leading-4 font-medium text-brand-700">
                                <Icon name="zap" size={11} />
                                活动价
                              </span>
                            ) : null}
                            {(() => {
                              if (!line.valid) return null;
                              const recorded = getCartRecordedPrice(line.skuId);
                              if (recorded === null) return null;
                              try {
                                const drop = recorded - yuanToCents(line.price);
                                if (drop <= 0) return null;
                                return (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-danger-50 px-2 py-0.5 text-[11px] leading-4 font-medium text-danger-700">
                                    降价 {formatMoney(centsToYuan(drop))}
                                  </span>
                                );
                              } catch {
                                return null;
                              }
                            })()}
                          </div>
                          {!line.valid ? (
                            <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-danger-50 px-2 py-1 text-xs leading-4 text-danger-700">
                              <Icon name="alert-circle" size={13} />
                              {line.invalidReason || '商品已失效'}
                            </p>
                          ) : null}
                        </div>
                        <div className="hidden shrink-0 text-right sm:block">
                          <PriceText
                            price={line.price}
                            originalPrice={line.originalPrice}
                            size="md"
                          />
                          <p className="mt-1.5 text-xs text-ink-500 tabular-nums">
                            小计 {formatMoney(line.subtotal)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="sm:hidden">
                            <PriceText
                              price={line.price}
                              originalPrice={line.originalPrice}
                              size="sm"
                            />
                          </div>
                          {line.valid ? (
                            <QuantityStepper
                              value={line.quantity}
                              min={1}
                              max={Math.max(1, line.maxQuantity)}
                              size="sm"
                              disabled={rowPending || selectAllBusy}
                              onChange={(next) => handleQuantityChange(line, next)}
                              inputLabel={`${line.productName} 数量`}
                            />
                          ) : (
                            <span className="text-xs text-ink-400">该商品暂不可购买</span>
                          )}
                          {line.valid && line.maxQuantity < 99 ? (
                            <span className="text-[11px] leading-4 text-ink-400">
                              最多可购 {line.maxQuantity} 件
                            </span>
                          ) : null}
                        </div>

                        <div className="ml-auto flex items-center gap-2">
                          <span className="text-xs text-ink-500 tabular-nums sm:hidden">
                            小计 {formatMoney(line.subtotal)}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={rowPending}
                            disabled={rowPending || selectAllBusy}
                            onClick={() => handleRemoveLine(line)}
                            leftIcon={!rowPending ? <Icon name="trash" size={14} /> : undefined}
                            className="text-ink-500 hover:text-danger-600"
                          >
                            删除
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {desktopActions}
      </div>

      {mobileCheckoutBar}

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="确认清空购物车？"
        description={
          isLoggedIn && invalidCount > 0
            ? `将移除全部 ${lines.length} 件商品（含 ${invalidCount} 件失效商品），此操作不可恢复。`
            : `将移除全部 ${lines.length} 件商品，此操作不可恢复。`
        }
        confirmText="清空购物车"
        cancelText="再想想"
        tone="danger"
        onConfirm={() => clearCart(false)}
      />
    </div>
  );
}

export default CartPageClient;
