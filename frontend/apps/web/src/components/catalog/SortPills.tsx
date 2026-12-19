'use client';

import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';

export type ProductSort = 'default' | 'sales' | 'priceAsc' | 'priceDesc' | 'newest';

export const PRODUCT_SORTS: readonly ProductSort[] = [
  'default',
  'sales',
  'priceAsc',
  'priceDesc',
  'newest',
];

/** 把 URL 中的排序值归一化为合法枚举，非法值回退 default。 */
export function parseProductSort(raw: string | null | undefined): ProductSort {
  const value = (raw ?? '').trim();
  return (PRODUCT_SORTS as readonly string[]).includes(value) ? (value as ProductSort) : 'default';
}

export interface SortPillsProps {
  sort: ProductSort;
  onChange: (sort: ProductSort) => void;
  disabled?: boolean;
  className?: string;
}

const PILL_BASE =
  'inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:pointer-events-none disabled:opacity-55 sm:text-sm';

const PILL_ACTIVE = 'bg-brand-500 text-white shadow-sm';
const PILL_IDLE = 'text-ink-600 hover:bg-ink-100 hover:text-ink-900';

/**
 * 商品列表排序切换：综合 / 销量 / 价格（点击在升序、降序间切换）/ 最新。
 * 使用按钮组而非下拉，移动端可横向滚动、一键直达。
 */
export function SortPills({ sort, onChange, disabled = false, className }: SortPillsProps) {
  const priceActive = sort === 'priceAsc' || sort === 'priceDesc';

  const handlePriceClick = () => {
    // 未按价格排序时默认升序；已升序则切降序；已降序则回到升序
    onChange(sort === 'priceAsc' ? 'priceDesc' : 'priceAsc');
  };

  return (
    <div role="group" aria-label="排序方式" className={cn('flex items-center gap-0.5', className)}>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={sort === 'default'}
        onClick={() => onChange('default')}
        className={cn(PILL_BASE, sort === 'default' ? PILL_ACTIVE : PILL_IDLE)}
      >
        综合
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={sort === 'sales'}
        onClick={() => onChange('sales')}
        className={cn(PILL_BASE, sort === 'sales' ? PILL_ACTIVE : PILL_IDLE)}
      >
        销量
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={priceActive}
        aria-label={
          sort === 'priceAsc'
            ? '价格从低到高，点击切换为从高到低'
            : sort === 'priceDesc'
              ? '价格从高到低，点击切换为从低到高'
              : '按价格排序'
        }
        onClick={handlePriceClick}
        className={cn(PILL_BASE, priceActive ? PILL_ACTIVE : PILL_IDLE)}
      >
        价格
        <Icon
          name={sort === 'priceDesc' ? 'chevron-down' : 'chevron-up'}
          size={14}
          strokeWidth={2}
          className={cn('transition-transform', !priceActive && 'text-ink-400')}
        />
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={sort === 'newest'}
        onClick={() => onChange('newest')}
        className={cn(PILL_BASE, sort === 'newest' ? PILL_ACTIVE : PILL_IDLE)}
      >
        最新
      </button>
    </div>
  );
}

export default SortPills;
