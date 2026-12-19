'use client';

import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { ProductCard } from '@/components/product/ProductCard';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { ProductCardDto } from '@/lib/api-types';

/** 商品详情页底部推荐位：热销商品（排除当前商品），最多展示 8 个。 */
export function ProductRecommendations({ productId }: { productId: number }) {
  const query = useQuery({
    queryKey: queryKeys.recommendations('hot', 9),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/products/recommend', {
          params: { query: { type: 'hot', limit: 9 } },
        }),
      ),
    staleTime: 5 * 60 * 1000,
  });

  const items = (query.data ?? []).filter((item: ProductCardDto) => item.id !== productId).slice(0, 8);
  if (!query.isLoading && !query.isError && items.length === 0) return null;

  return (
    <section className="mt-6" aria-labelledby="product-recommend-title">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="product-recommend-title" className="text-lg font-bold tracking-tight text-ink-900">
          猜你喜欢
        </h2>
        <span className="text-xs text-ink-400">根据热销商品为你推荐</span>
      </div>
      {query.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="aspect-[3/4] animate-pulse rounded-xl bg-ink-100" />
          ))}
        </div>
      ) : query.isError ? (
        <p className="text-sm text-ink-500">{getErrorMessage(query.error)}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => (
            <ProductCard key={item.id} product={item} />
          ))}
        </div>
      )}
    </section>
  );
}

export default ProductRecommendations;
