import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PointsView } from '@/components/member/PointsView';

export const metadata: Metadata = {
  title: '我的积分',
  description: '查看会员积分余额与积分收支流水。',
};

function PointsFallback() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-32 animate-pulse rounded bg-ink-200/70" />
      <div className="h-40 animate-pulse rounded-2xl bg-ink-200/50" />
      <div className="h-10 w-80 animate-pulse rounded-xl bg-ink-200/50" />
      <div className="h-72 animate-pulse rounded-2xl bg-ink-200/50" />
    </div>
  );
}

export default function MemberPointsPage() {
  return (
    <Suspense fallback={<PointsFallback />}>
      <PointsView />
    </Suspense>
  );
}
