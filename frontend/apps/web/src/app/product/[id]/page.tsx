import type { Metadata } from 'next';
import { Suspense } from 'react';
import { apiCall } from '@sylvie/api-client';
import {
  ProductDetailClient,
  ProductDetailSkeleton,
} from '@/components/catalog/ProductDetailClient';
import { createServerClient } from '@/lib/api';

interface ProductPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return { title: '商品详情' };

  try {
    const client = createServerClient();
    const product = await apiCall(
      client.GET('/api/portal/products/{id}', {
        params: { path: { id: Number(id) } },
      }),
    );
    return {
      title: product.name,
      description: product.subtitle || `${product.name} - Sylvie 商城正品保障`,
    };
  } catch {
    return { title: '商品详情' };
  }
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { id } = await params;

  return (
    <Suspense fallback={<ProductDetailSkeleton />}>
      <ProductDetailClient productId={id} />
    </Suspense>
  );
}
