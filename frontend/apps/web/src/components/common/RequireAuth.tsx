'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { Skeleton } from '@sylvie/ui';
import { useAuthStore } from '@/stores/auth';

export interface RequireAuthProps {
  children: ReactNode;
  /** 自定义加载占位（默认展示页面级骨架屏） */
  fallback?: ReactNode;
}

function RequireAuthSkeleton() {
  return (
    <div className="shop-container py-8" role="status" aria-live="polite" aria-label="正在验证登录状态">
      <div className="rounded-2xl border border-ink-200/70 bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-4">
          <Skeleton className="h-14 w-14" radius="full" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-52" />
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="rounded-xl border border-ink-100 p-4">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="mt-3 h-6 w-24" />
            </div>
          ))}
        </div>
        <div className="mt-6 space-y-3">
          <Skeleton className="h-12 w-full" radius="xl" />
          <Skeleton className="h-12 w-full" radius="xl" />
          <Skeleton className="h-12 w-4/5" radius="xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * 受保护页面守卫：
 * 等待 auth store 完成本地恢复；未登录使用 router.replace 跳转
 * /login?redirect=当前路径（含查询串），避免在浏览器历史中留下受保护页面。
 *
 * 注意：本组件内部不调用 useSearchParams，因此不会强制页面进入 Suspense 边界。
 */
export function RequireAuth({ children, fallback }: RequireAuthProps) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!hydrated || accessToken) return;
    if (redirectedRef.current) return;
    redirectedRef.current = true;

    const search = typeof window !== 'undefined' ? window.location.search : '';
    const target = `${pathname || '/'}${search}`;
    router.replace(`/login?redirect=${encodeURIComponent(target)}`);
  }, [hydrated, accessToken, pathname, router]);

  if (!hydrated || !accessToken) {
    return <>{fallback ?? <RequireAuthSkeleton />}</>;
  }

  return <>{children}</>;
}

export default RequireAuth;
