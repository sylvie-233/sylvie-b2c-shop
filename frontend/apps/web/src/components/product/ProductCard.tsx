import Link from 'next/link';
import { cn, yuanToCents, type Tone } from '@sylvie/shared';
import { Icon, PriceText, Tag } from '@sylvie/ui';
import type { ProductCardDto } from '@/lib/api-types';

export interface ProductCardProps {
  product: ProductCardDto;
  size?: 'md' | 'sm';
  /** 首屏商品可传 true 提前加载图片 */
  priority?: boolean;
  className?: string;
}

const TAG_TONES: Record<string, Tone> = {
  新品: 'brand',
  新品首发: 'brand',
  热销: 'danger',
  秒杀: 'danger',
  限时: 'warning',
  限时特惠: 'warning',
  包邮: 'info',
};

function getTagTone(tag: string): Tone {
  return TAG_TONES[tag] ?? 'neutral';
}

function isPriceRange(priceMin: string, priceMax: string): boolean {
  try {
    return yuanToCents(priceMax) > yuanToCents(priceMin);
  } catch {
    return false;
  }
}

function formatSales(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count >= 10000) {
    const wan = (count / 10000).toFixed(1).replace(/\.0$/, '');
    return `${wan}万+`;
  }
  return Math.trunc(count)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * 通用商品卡片：方形主图 + hover 缩放 + 售罄遮罩 + 最多 3 个标签 + 名称/副标题/价格/销量。
 * 可用于首页瀑布流、商品列表、专题页、推荐位等场景。
 */
export function ProductCard({ product, size = 'md', priority = false, className }: ProductCardProps) {
  const tags = (product.tags ?? []).filter(Boolean).slice(0, 3);
  const isRange = isPriceRange(product.priceMin, product.priceMax);
  const lowStock = !product.soldOut && product.stockTotal > 0 && product.stockTotal <= 10;

  return (
    <Link
      href={`/product/${product.id}`}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-surface transition duration-300 hover:-translate-y-0.5 hover:border-ink-300 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle focus-visible:outline-none',
        size === 'sm' ? 'p-2.5' : 'p-3.5',
        className,
      )}
    >
      <div className="relative aspect-square overflow-hidden rounded-xl bg-ink-100">
        {product.mainImage ? (
          <img
            src={product.mainImage}
            alt={product.name}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            className={cn(
              'h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105',
              product.soldOut && 'opacity-70 grayscale-[35%]',
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-300">
            <Icon name="package" size={34} strokeWidth={1.4} />
          </div>
        )}

        {tags.length > 0 ? (
          <div className="absolute top-2 left-2 flex max-w-[calc(100%-1rem)] flex-wrap gap-1">
            {tags.map((tag) => (
              <Tag key={tag} tone={getTagTone(tag)} variant="solid" size="sm" className="shadow-sm">
                {tag}
              </Tag>
            ))}
          </div>
        ) : null}

        {product.soldOut ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-900/40">
            <span className="rounded-full bg-ink-900/85 px-3 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur-sm">
              已售罄
            </span>
          </div>
        ) : null}
      </div>

      <div className={cn('flex flex-1 flex-col', size === 'sm' ? 'pt-2.5' : 'pt-3')}>
        <h3
          className={cn(
            'line-clamp-2 font-semibold leading-snug text-ink-900 transition-colors group-hover:text-brand-600',
            size === 'sm' ? 'min-h-[2.5em] text-[13px]' : 'min-h-[2.75em] text-[15px]',
          )}
        >
          {product.name}
        </h3>

        {product.subtitle ? (
          <p className="mt-1 line-clamp-1 text-[11px] leading-4 text-ink-500 sm:text-xs">
            {product.subtitle}
          </p>
        ) : null}

        <div className="mt-auto pt-2.5">
          <div className="flex flex-wrap items-baseline gap-x-1">
            <PriceText
              price={product.priceMin}
              originalPrice={product.marketPrice}
              size="md"
              className="gap-x-1.5"
            />
            {isRange ? <span className="text-[11px] text-ink-500">起</span> : null}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] leading-4 text-ink-500">
            <span>已售 {formatSales(product.salesCount)}</span>
            {product.soldOut ? (
              <span className="text-ink-400">暂时缺货</span>
            ) : lowStock ? (
              <span className="text-warning-600">仅剩 {product.stockTotal} 件</span>
            ) : null}
          </div>
        </div>
      </div>
    </Link>
  );
}

export default ProductCard;
