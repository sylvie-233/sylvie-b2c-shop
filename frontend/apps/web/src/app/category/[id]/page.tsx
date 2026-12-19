import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CategoryBrowser, CategoryBrowserSkeleton } from '@/components/catalog/CategoryBrowser';

export const metadata: Metadata = {
  title: '商品分类',
  description: '按分类、品牌、价格与属性筛选，发现 Sylvie 商城精选科技好物。',
};

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <Suspense fallback={<CategoryBrowserSkeleton />}>
      <CategoryBrowser categoryId={id} />
    </Suspense>
  );
}
