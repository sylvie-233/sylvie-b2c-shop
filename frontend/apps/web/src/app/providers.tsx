'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ToastProvider } from '@sylvie/ui';
import { registerQueryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import { useGuestCartStore } from '@/stores/guest-cart';

export interface ProvidersProps {
  children: ReactNode;
}

/**
 * 应用级 Provider：
 * - TanStack Query（staleTime 30s，retry 1）；
 * - ToastProvider（全局 Toast）；
 * - 在客户端首帧后手动恢复 auth / guest-cart 持久化状态，避免 SSR 水合不一致。
 */
export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    registerQueryClient(queryClient);

    let cancelled = false;
    const hydrateStores = async () => {
      try {
        await useAuthStore.persist?.rehydrate?.();
      } catch {
        // 本地存储不可用或数据损坏时按未登录处理
      }
      if (!cancelled) useAuthStore.setState({ hydrated: true });

      try {
        await useGuestCartStore.persist?.rehydrate?.();
      } catch {
        // 本地存储不可用或数据损坏时按空购物车处理
      }
      if (!cancelled) useGuestCartStore.setState({ hydrated: true });
    };

    void hydrateStores();
    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}

export default Providers;
