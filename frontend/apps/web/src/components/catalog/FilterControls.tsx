'use client';

import { useMemo, useState } from 'react';
import { cn } from '@sylvie/shared';
import { Icon, Skeleton } from '@sylvie/ui';
import { InlineLoadError } from './CatalogUi';
import { PriceFilter } from './PriceFilter';
import type { Brand, CategoryAttribute } from './types';

const BRAND_PREVIEW_COUNT = 8;

const CHIP_BASE =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40';
const CHIP_ACTIVE = 'border-brand-500 bg-brand-50 font-medium text-brand-700';
const CHIP_IDLE =
  'border-ink-200 bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-600';

function ChipSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="flex flex-wrap gap-2" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton
          key={index}
          radius="lg"
          className="h-8"
          style={{ width: `${52 + ((index * 17) % 40)}px` }}
        />
      ))}
    </div>
  );
}

function SectionHeading({
  title,
  onClear,
  id,
}: {
  title: string;
  onClear?: () => void;
  id?: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 id={id} className="text-sm font-medium text-ink-800">
        {title}
      </h3>
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          className="rounded text-xs text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          清除
        </button>
      ) : null}
    </div>
  );
}

export interface FilterControlsProps {
  brands: Brand[];
  brandsLoading: boolean;
  brandsError: string | null;
  onRetryBrands: () => void;
  brandsFetching?: boolean;

  attributes: CategoryAttribute[];
  attrsLoading: boolean;
  attrsError: string | null;
  onRetryAttrs: () => void;
  attrsFetching?: boolean;

  selectedBrandId: number | null;
  onBrandChange: (brandId: number | null) => void;

  selectedAttrs: Record<number, string[]>;
  onToggleAttr: (attrId: number, value: string) => void;
  onClearAttr: (attrId: number) => void;

  minPrice: string | null;
  maxPrice: string | null;
  onPriceChange: (minPrice: string | null, maxPrice: string | null) => void;

  hasActiveFilters: boolean;
  onResetAll: () => void;
}

/**
 * 类目列表筛选面板（品牌单选 + 属性分组多选 + 价格区间）。
 * 桌面端固定于侧边栏，移动端由 CategoryBrowser 折叠展示。
 */
export function FilterControls({
  brands,
  brandsLoading,
  brandsError,
  onRetryBrands,
  brandsFetching = false,
  attributes,
  attrsLoading,
  attrsError,
  onRetryAttrs,
  attrsFetching = false,
  selectedBrandId,
  onBrandChange,
  selectedAttrs,
  onToggleAttr,
  onClearAttr,
  minPrice,
  maxPrice,
  onPriceChange,
  hasActiveFilters,
  onResetAll,
}: FilterControlsProps) {
  const [brandsExpanded, setBrandsExpanded] = useState(false);

  const filterAttrs = useMemo(
    () =>
      [...attributes]
        .filter((attr) => attr.isFilter && attr.values.length > 0)
        .sort((a, b) => a.sort - b.sort || a.id - b.id)
        .map((attr) => ({
          ...attr,
          values: [...attr.values].sort((a, b) => a.sort - b.sort || a.id - b.id),
        })),
    [attributes],
  );

  const selectedBrand = brands.find((brand) => brand.id === selectedBrandId) ?? null;
  const visibleBrands = useMemo(() => {
    if (brandsExpanded || brands.length <= BRAND_PREVIEW_COUNT) return brands;
    const preview = brands.slice(0, BRAND_PREVIEW_COUNT);
    if (selectedBrand && !preview.some((brand) => brand.id === selectedBrand.id)) {
      return [...preview, selectedBrand];
    }
    return preview;
  }, [brands, brandsExpanded, selectedBrand]);
  const canExpandBrands = brands.length > BRAND_PREVIEW_COUNT;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          <Icon name="sliders" size={15} className="text-brand-500" />
          筛选条件
        </h2>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <Icon name="rotate-ccw" size={12} />
            重置
          </button>
        ) : null}
      </div>

      {/* 品牌（单选） */}
      <section aria-labelledby="filter-brand-title">
        <SectionHeading
          id="filter-brand-title"
          title="品牌"
          onClear={selectedBrandId !== null ? () => onBrandChange(null) : undefined}
        />
        {brandsLoading ? (
          <ChipSkeleton count={6} />
        ) : brandsError ? (
          <InlineLoadError
            message={brandsError}
            onRetry={onRetryBrands}
            retrying={brandsFetching}
          />
        ) : brands.length === 0 ? (
          <p className="text-xs text-ink-400">暂无品牌</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="品牌筛选">
              <button
                type="button"
                aria-pressed={selectedBrandId === null}
                onClick={() => onBrandChange(null)}
                className={cn(CHIP_BASE, selectedBrandId === null ? CHIP_ACTIVE : CHIP_IDLE)}
              >
                全部
              </button>
              {visibleBrands.map((brand) => {
                const active = selectedBrandId === brand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    aria-pressed={active}
                    title={brand.description || brand.name}
                    onClick={() => onBrandChange(active ? null : brand.id)}
                    className={cn(CHIP_BASE, active ? CHIP_ACTIVE : CHIP_IDLE)}
                  >
                    {brand.logoUrl ? (
                      <img
                        src={brand.logoUrl}
                        alt=""
                        loading="lazy"
                        className="h-4 w-4 shrink-0 rounded object-contain"
                      />
                    ) : null}
                    {brand.name}
                  </button>
                );
              })}
            </div>
            {canExpandBrands ? (
              <button
                type="button"
                onClick={() => setBrandsExpanded((prev) => !prev)}
                aria-expanded={brandsExpanded}
                className="mt-2 inline-flex items-center gap-1 rounded text-xs text-ink-500 transition-colors hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                {brandsExpanded ? '收起' : `展开更多品牌（${brands.length}）`}
                <Icon name={brandsExpanded ? 'chevron-up' : 'chevron-down'} size={13} />
              </button>
            ) : null}
          </>
        )}
      </section>

      {/* 商品属性（同属性多值 OR，不同属性 AND） */}
      <section aria-labelledby="filter-attr-title" className="border-t border-ink-100 pt-5">
        <SectionHeading id="filter-attr-title" title="商品属性" />
        <p className="mb-3 text-[11px] leading-4 text-ink-400">
          同一属性可多选（任一满足），不同属性需同时满足
        </p>
        {attrsLoading ? (
          <div className="space-y-4">
            <div>
              <Skeleton className="mb-2 h-3 w-14" />
              <ChipSkeleton count={4} />
            </div>
            <div>
              <Skeleton className="mb-2 h-3 w-16" />
              <ChipSkeleton count={3} />
            </div>
          </div>
        ) : attrsError ? (
          <InlineLoadError message={attrsError} onRetry={onRetryAttrs} retrying={attrsFetching} />
        ) : filterAttrs.length === 0 ? (
          <p className="text-xs text-ink-400">当前类目暂无属性筛选</p>
        ) : (
          <div className="space-y-4">
            {filterAttrs.map((attr) => {
              const selectedValues = selectedAttrs[attr.id] ?? [];
              return (
                <div key={attr.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-700">{attr.name}</span>
                    {selectedValues.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => onClearAttr(attr.id)}
                        className="rounded text-[11px] text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        清除
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2" role="group" aria-label={attr.name}>
                    {attr.values.map((value) => {
                      const active = selectedValues.includes(value.value);
                      return (
                        <button
                          key={value.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onToggleAttr(attr.id, value.value)}
                          className={cn(CHIP_BASE, active ? CHIP_ACTIVE : CHIP_IDLE)}
                        >
                          {active ? <Icon name="check" size={12} strokeWidth={2.6} /> : null}
                          {value.value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 价格区间 */}
      <div className="border-t border-ink-100 pt-5">
        <PriceFilter minPrice={minPrice} maxPrice={maxPrice} onChange={onPriceChange} />
      </div>
    </div>
  );
}

export default FilterControls;
