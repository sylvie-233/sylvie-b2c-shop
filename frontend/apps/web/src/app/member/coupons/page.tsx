import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MemberCouponsView } from '@/components/member/MemberCouponsView';

export const metadata: Metadata = {
  title: '我的优惠券',
  description: '查看未使用、已使用与已过期的会员优惠券。',
};

function CouponsFallback() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-32 animate-pulse rounded bg-ink-200/70" />
      <div className="h-10 w-64 animate-pulse rounded-xl bg-ink-200/50" />
      <div className="h-36 animate-pulse rounded-2xl bg-ink-200/50" />
      <div className="h-36 animate-pulse rounded-2xl bg-ink-200/50" />
    </div>
  );
}

export default function MemberCouponsPage() {
  return (
    <Suspense fallback={<CouponsFallback />}>
      <MemberCouponsView />
    </Suspense>
  );
}
