import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequireAuth } from '@/components/common/RequireAuth';
import { OrdersPageClient } from '@/components/orders/OrdersPageClient';

export const metadata: Metadata = {
  title: '我的订单',
  description: '查看全部订单，按状态筛选，进行支付、取消、查看物流、确认收货与再次购买。',
};

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="shop-container py-8" role="status" aria-label="订单页面加载中">
          <div className="h-7 w-32 animate-pulse rounded-lg bg-ink-200/70" />
          <div className="mt-6 h-10 w-full animate-pulse rounded-xl bg-ink-200/60" />
          <div className="mt-5 space-y-4">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="h-44 animate-pulse rounded-2xl border border-ink-200/70 bg-surface"
              />
            ))}
          </div>
        </div>
      }
    >
      <RequireAuth>
        <OrdersPageClient />
      </RequireAuth>
    </Suspense>
  );
}
