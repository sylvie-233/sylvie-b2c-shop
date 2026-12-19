import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FootprintsView } from '@/components/member/FootprintsView';

export const metadata: Metadata = {
  title: '我的足迹',
  description: '按日期查看最近浏览过的商品。',
};

function FootprintsFallback() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-32 animate-pulse rounded bg-ink-200/70" />
      <div className="h-5 w-48 animate-pulse rounded bg-ink-200/50" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-72 animate-pulse rounded-2xl bg-ink-200/50" />
        ))}
      </div>
    </div>
  );
}

export default function MemberFootprintsPage() {
  return (
    <Suspense fallback={<FootprintsFallback />}>
      <FootprintsView />
    </Suspense>
  );
}
