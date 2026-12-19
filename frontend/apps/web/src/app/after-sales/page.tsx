import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequireAuth } from '@/components/common/RequireAuth';
import { AfterSaleListClient } from '@/components/aftersale/AfterSaleListClient';

export const metadata: Metadata = {
  title: '售后 / 退款',
  description: '按状态查看售后申请记录，跟踪审核、寄回物流、退款与换货进度。',
};

export default function AfterSalesPage() {
  return (
    <Suspense
      fallback={
        <div className="shop-container py-8" role="status" aria-label="售后页面加载中">
          <div className="h-7 w-36 animate-pulse rounded-lg bg-ink-200/70" />
          <div className="mt-6 h-10 w-full animate-pulse rounded-xl bg-ink-200/60" />
          <div className="mt-5 space-y-3.5">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-40 animate-pulse rounded-2xl border border-ink-200/70 bg-surface"
              />
            ))}
          </div>
        </div>
      }
    >
      <RequireAuth>
        <AfterSaleListClient />
      </RequireAuth>
    </Suspense>
  );
}
