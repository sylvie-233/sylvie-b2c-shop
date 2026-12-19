'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ApiError, apiCall } from '@sylvie/api-client';
import { Button, Empty, Icon, Skeleton } from '@sylvie/ui';
import { ServicePromises } from '@/components/home/ServicePromises';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { ProductInfoSections } from './ProductInfoSections';
import { ProductMainSection } from './ProductMainSection';
import { ProductQuestions } from './ProductQuestions';
import { ProductRecommendations } from './ProductRecommendations';
import { ProductReviews } from './ProductReviews';

function parseProductId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function ProductDetailSkeleton() {
  return (
    <div
      className="shop-container py-5 md:py-8"
      role="status"
      aria-live="polite"
      aria-label="正在加载商品详情"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-4 w-14" />
        <Skeleton className="h-3 w-3" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3 w-3" />
        <Skeleton className="h-4 w-36" />
      </div>

      <div className="mt-5 grid gap-6 min-[992px]:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)] xl:gap-8">
        <div className="space-y-3">
          <Skeleton className="aspect-square w-full" radius="xl" />
          <div className="flex gap-2.5">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-[4.25rem] w-[4.25rem]" radius="xl" />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex gap-1.5">
            <Skeleton className="h-5 w-12" radius="lg" />
            <Skeleton className="h-5 w-12" radius="lg" />
          </div>
          <Skeleton className="h-8 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-32 w-full" radius="xl" />
          <Skeleton className="h-48 w-full" radius="xl" />
          <div className="flex gap-3">
            <Skeleton className="h-12 flex-1" radius="xl" />
            <Skeleton className="h-12 flex-1" radius="xl" />
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        <Skeleton className="h-20 w-full" radius="xl" />
        <Skeleton className="h-52 w-full" radius="xl" />
        <Skeleton className="h-64 w-full" radius="xl" />
      </div>
    </div>
  );
}

function ProductActionLinks({ primary }: { primary?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {primary ? (
        <Link
          href="/search"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Icon name="search" size={16} />
          逛逛全部商品
        </Link>
      ) : (
        <Link
          href="/search"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-300 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-400 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Icon name="search" size={16} />
          逛逛全部商品
        </Link>
      )}
      <Link
        href="/"
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-300 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-400 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <Icon name="home" size={16} />
        返回首页
      </Link>
    </div>
  );
}

export interface ProductDetailClientProps {
  productId: string;
}

/**
 * 商品详情页客户端容器：
 * - 拉取 GET /api/portal/products/{id}，处理加载 / 不存在 / 错误重试态；
 * - 组装面包屑、主区（图库+购买）、服务承诺、规格参数与图文详情、评价区、问答区。
 */
export function ProductDetailClient({ productId }: ProductDetailClientProps) {
  const numericId = parseProductId(productId);

  const productQuery = useQuery({
    queryKey: queryKeys.product(numericId ?? productId),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/products/{id}', {
          params: { path: { id: numericId as number } },
        }),
      ),
    enabled: numericId !== null,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status === 404) return false;
      return failureCount < 1;
    },
  });

  if (numericId === null) {
    return (
      <div className="shop-container py-10 md:py-16">
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <Empty
            icon="package"
            title="商品不存在"
            description="商品链接可能有误，去看看其他好物吧"
            action={<ProductActionLinks primary />}
          />
        </div>
      </div>
    );
  }

  if (productQuery.isPending) {
    return <ProductDetailSkeleton />;
  }

  if (productQuery.isError || !productQuery.data) {
    const error = productQuery.error;
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="shop-container py-10 md:py-16">
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <Empty
            icon={notFound ? 'package' : 'alert-circle'}
            title={notFound ? '商品不存在或已下架' : '商品加载失败'}
            description={
              notFound ? '该商品可能已下架或被移除，去看看其他好物吧' : getErrorMessage(error)
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {!notFound ? (
                  <Button
                    variant="primary"
                    size="md"
                    loading={productQuery.isFetching}
                    leftIcon={<Icon name="refresh" size={15} />}
                    onClick={() => void productQuery.refetch()}
                  >
                    重新加载
                  </Button>
                ) : null}
                <ProductActionLinks primary={notFound} />
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const product = productQuery.data;

  return (
    <div className="shop-container py-5 pb-12 md:py-8 md:pb-16">
      {/* 面包屑：首页 / 类目名 / 商品名 */}
      <nav aria-label="面包屑" className="mb-4">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500 sm:text-sm">
          <li>
            <Link href="/" className="transition-colors hover:text-brand-600">
              首页
            </Link>
          </li>
          <li aria-hidden="true" className="text-ink-300">
            /
          </li>
          <li className="min-w-0">
            <Link
              href={`/category/${product.categoryId}`}
              className="transition-colors hover:text-brand-600"
            >
              {product.categoryName || '商品分类'}
            </Link>
          </li>
          <li aria-hidden="true" className="text-ink-300">
            /
          </li>
          <li
            aria-current="page"
            title={product.name}
            className="min-w-0 max-w-[12rem] truncate font-medium text-ink-800 sm:max-w-md"
          >
            {product.name}
          </li>
        </ol>
      </nav>

      <ProductMainSection
        key={product.id}
        product={product}
        onRefreshProduct={() => void productQuery.refetch()}
      />

      <ServicePromises className="mt-6" />

      <ProductInfoSections key={`info-${product.id}`} product={product} />

      <ProductReviews key={`reviews-${product.id}`} productId={product.id} />

      <ProductQuestions key={`questions-${product.id}`} productId={product.id} />

      <ProductRecommendations productId={product.id} />
    </div>
  );
}

export default ProductDetailClient;
