import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FavoritesView } from '@/components/member/FavoritesView';

export const metadata: Metadata = {
  title: '我的收藏',
  description: '查看与管理收藏的商品。',
};

function FavoritesFallback() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-32 animate-pulse rounded bg-ink-200/70" />
      <div className="h-12 animate-pulse rounded-2xl bg-ink-200/50" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="h-72 animate-pulse rounded-2xl bg-ink-200/50" />
        ))}
      </div>
    </div>
  );
}

export default function MemberFavoritesPage() {
  return (
    <Suspense fallback={<FavoritesFallback />}>
      <FavoritesView />
    </Suspense>
  );
}
