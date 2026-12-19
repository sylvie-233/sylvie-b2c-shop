import type { Metadata } from 'next';
import { Suspense } from 'react';
import { HelpCenterView } from '@/components/content/HelpCenterView';

export const metadata: Metadata = {
  title: '帮助中心',
  description: '购物指南、配送方式、支付方式与售后服务常见问题解答。',
};

function HelpFallback() {
  return (
    <div className="shop-container space-y-6 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="h-40 animate-pulse rounded-2xl bg-ink-200/50 sm:rounded-3xl" />
      <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6">
        <div className="hidden h-80 animate-pulse rounded-2xl bg-ink-200/50 lg:block" />
        <div className="space-y-4">
          <div className="h-16 animate-pulse rounded-2xl bg-ink-200/50" />
          <div className="h-28 animate-pulse rounded-2xl bg-ink-200/50" />
          <div className="h-28 animate-pulse rounded-2xl bg-ink-200/50" />
          <div className="h-28 animate-pulse rounded-2xl bg-ink-200/50" />
        </div>
      </div>
    </div>
  );
}

export default function HelpPage() {
  return (
    <Suspense fallback={<HelpFallback />}>
      <HelpCenterView />
    </Suspense>
  );
}
