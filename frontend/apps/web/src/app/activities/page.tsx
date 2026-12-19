import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ActivitiesView } from '@/components/marketing/ActivitiesView';

export const metadata: Metadata = {
  title: '限时活动',
  description: '参与限时折扣、秒杀、满减与新人专享活动，精选好物限时特惠。',
};

function ActivitiesFallback() {
  return (
    <div className="shop-container space-y-6 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="space-y-3">
        <div className="h-5 w-28 animate-pulse rounded-full bg-ink-200/60" />
        <div className="h-8 w-44 animate-pulse rounded bg-ink-200/70" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-ink-200/50" />
      </div>
      <div className="h-10 max-w-xl animate-pulse rounded-xl bg-ink-200/50" />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-96 animate-pulse rounded-2xl bg-ink-200/50" />
        ))}
      </div>
    </div>
  );
}

export default function ActivitiesPage() {
  return (
    <Suspense fallback={<ActivitiesFallback />}>
      <ActivitiesView />
    </Suspense>
  );
}
