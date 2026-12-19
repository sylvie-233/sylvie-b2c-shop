import type { ReactNode } from 'react';
import { cn } from '@sylvie/shared';
import { SectionTitle } from '@/components/common/SectionTitle';
import { ProductCard } from '@/components/product/ProductCard';
import type { ProductCardDto } from '@/lib/api-types';

export interface ProductWaterfallProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  products: ProductCardDto[];
  /** 右侧「查看更多」地址；传 null 可隐藏 */
  moreHref?: string | null;
  moreLabel?: string;
  cardSize?: 'sm' | 'md';
  className?: string;
}

/**
 * 商品瀑布楼层：标题 + 副标题 + 响应式网格（2 / 3 / 4 列）+ 查看更多。
 */
export function ProductWaterfall({
  title,
  subtitle,
  products,
  moreHref = '/search',
  moreLabel = '查看更多',
  cardSize = 'sm',
  className,
}: ProductWaterfallProps) {
  const list = products ?? [];
  if (list.length === 0) return null;

  return (
    <section className={cn('space-y-4 sm:space-y-5', className)}>
      {title ? (
        <SectionTitle
          title={title}
          subtitle={subtitle}
          moreHref={moreHref ?? undefined}
          moreLabel={moreLabel}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
        {list.map((product) => (
          <ProductCard key={product.id} product={product} size={cardSize} />
        ))}
      </div>
    </section>
  );
}

export default ProductWaterfall;
