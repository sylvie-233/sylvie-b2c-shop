import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SearchClient, SearchPageSkeleton } from '@/components/catalog/SearchClient';

export const metadata: Metadata = {
  title: '搜索商品',
  description: '搜索 Sylvie 商城商品，快速找到心仪的科技好物。',
};

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchPageSkeleton />}>
      <SearchClient />
    </Suspense>
  );
}
