'use client';

import { cn } from '@sylvie/shared';
import { Button, Empty, Icon, Skeleton } from '@sylvie/ui';
import { ProductCard } from '@/components/product/ProductCard';
import type { ProductCardDto } from '@/lib/api-types';

export const CATALOG_GRID_BASE = 'grid gap-3 sm:gap-4';

/** 单张商品卡片骨架（与 ProductCard 尺寸节奏保持一致）。 */
export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-surface p-3.5">
      <Skeleton className="aspect-square w-full" radius="xl" />
      <div className="space-y-2 pt-3">
        <Skeleton className="h-4 w-[92%]" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-4/5" />
        <div className="flex items-center justify-between pt-1">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-14" />
        </div>
      </div>
    </div>
  );
}

export interface ProductGridSkeletonProps {
  count?: number;
  className?: string;
}

/** 商品网格加载骨架（默认 8 卡）。 */
export function ProductGridSkeleton({ count = 8, className }: ProductGridSkeletonProps) {
  return (
    <div role="status" aria-label="正在加载商品" className={cn(CATALOG_GRID_BASE, className)}>
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

export interface ProductGridProps {
  products: ProductCardDto[];
  className?: string;
  /** 前 N 张卡图片提前加载 */
  priorityCount?: number;
}

/** 通用商品网格（复用 foundation ProductCard，列数由调用方传入）。 */
export function ProductGrid({ products, className, priorityCount = 0 }: ProductGridProps) {
  return (
    <div className={cn(CATALOG_GRID_BASE, className)}>
      {products.map((product, index) => (
        <ProductCard key={product.id} product={product} priority={index < priorityCount} />
      ))}
    </div>
  );
}

export interface CatalogErrorStateProps {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}

/** 列表/区块统一错误态：说明 + 重新加载按钮。 */
export function CatalogErrorState({
  title = '加载失败',
  message,
  onRetry,
  retrying = false,
  className,
}: CatalogErrorStateProps) {
  return (
    <div className={cn('rounded-2xl border border-ink-200/70 bg-surface shadow-xs', className)}>
      <Empty
        icon="alert-circle"
        title={title}
        description={message}
        action={
          <Button
            variant="outline"
            size="md"
            loading={retrying}
            leftIcon={<Icon name="refresh" size={15} />}
            onClick={onRetry}
          >
            重新加载
          </Button>
        }
      />
    </div>
  );
}

export interface InlineLoadErrorProps {
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}

/** 筛选条件等局部区块的轻量错误提示（不打断主内容）。 */
export function InlineLoadError({
  message = '加载失败',
  onRetry,
  retrying = false,
  className,
}: InlineLoadErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700',
        className,
      )}
    >
      <span className="min-w-0 break-words">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-danger-700 underline-offset-2 hover:underline disabled:opacity-60"
      >
        <Icon name="refresh" size={12} className={retrying ? 'animate-spin' : undefined} />
        重试
      </button>
    </div>
  );
}
