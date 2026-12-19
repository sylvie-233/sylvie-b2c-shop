'use client';

import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { useGuestCartStore } from '@/stores/guest-cart';

export interface CartBadgeCount {
  /** 购物车商品总件数 */
  count: number;
  /** 登录态与游客购物车是否已完成本地恢复（未恢复时不请求接口、不展示角标） */
  ready: boolean;
}

/**
 * 头部 / 底部导航购物车角标统一逻辑：
 * - 未登录：读取游客购物车 totalCount，不请求后端；
 * - 已登录：TanStack Query 查询 ['cart-count'] -> GET /api/portal/cart/count。
 */
export function useCartBadgeCount(): CartBadgeCount {
  const authHydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const guestHydrated = useGuestCartStore((state) => state.hydrated);
  const guestTotalCount = useGuestCartStore((state) => state.totalCount);

  const ready = authHydrated && guestHydrated;
  const loggedIn = Boolean(accessToken);

  const { data } = useQuery({
    queryKey: queryKeys.cartCount,
    queryFn: () => apiCall(portalClient.GET('/api/portal/cart/count')),
    enabled: ready && loggedIn,
  });

  if (!ready) return { count: 0, ready: false };
  if (!loggedIn) return { count: guestTotalCount, ready: true };
  return { count: data?.count ?? 0, ready: true };
}
