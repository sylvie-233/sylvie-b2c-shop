import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CouponCenterView } from '@/components/marketing/CouponCenterView';

export const metadata: Metadata = {
  title: '领券中心',
  description: '领取满减券、折扣券与新人专享券，先领券再下单更划算。',
};

function CouponCenterFallback() {
  return (
    <div className="shop-container space-y-6 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="h-36 animate-pulse rounded-2xl bg-ink-200/50 sm:rounded-3xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-80 animate-pulse rounded-2xl bg-ink-200/50" />
        ))}
      </div>
    </div>
  );
}

export default function CouponsPage() {
  return (
    <Suspense fallback={<CouponCenterFallback />}>
      <CouponCenterView />
    </Suspense>
  );
}
