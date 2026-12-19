'use client';

import { cn } from '@sylvie/shared';
import { Icon, PriceText } from '@sylvie/ui';
import { formatSpecsText, getStockMeta, isOptionAvailable, type SelectedSpecs } from './sku-utils';
import type { ProductSku, SpecDimension } from './types';

export interface SkuSelectorProps {
  specs: SpecDimension[];
  skus: ProductSku[];
  selected: SelectedSpecs;
  onSelect: (dimName: string, value: string) => void;
  matchedSku: ProductSku | null;
  complete: boolean;
  disabled?: boolean;
}

/**
 * SKU 规格选择器（核心交互）：
 * - 按 specs 维度渲染规格值 chips；
 * - 可选性动态计算：不存在任何「status=1 且 stockAvailable>0」的 SKU 同时满足该值与其他已选维度时置灰；
 * - 选中完整规格后展示 SKU 图片、名称、库存状态（>10 有货 / 1-10 仅剩 N / 0 已售罄）与价格。
 */
export function SkuSelector({
  specs,
  skus,
  selected,
  onSelect,
  matchedSku,
  complete,
  disabled = false,
}: SkuSelectorProps) {
  const missingDims = specs.filter((dim) => !selected[dim.name]).map((dim) => dim.name);

  return (
    <div className="space-y-4">
      {specs.map((dim) => (
        <div key={dim.name}>
          <div className="mb-2 flex items-center gap-2">
            <span className="text-sm font-medium text-ink-800">{dim.name}</span>
            {selected[dim.name] ? (
              <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">
                {selected[dim.name]}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label={dim.name}>
            {dim.values.map((value) => {
              const isSelected = selected[dim.name] === value;
              const available = isOptionAvailable(specs, skus, selected, dim.name, value);
              const isDisabled = disabled || !available;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isSelected}
                  aria-label={`${value}${!available ? '（暂时缺货）' : ''}`}
                  title={!available ? '该规格暂时缺货' : undefined}
                  onClick={() => onSelect(dim.name, value)}
                  className={cn(
                    'relative inline-flex h-9 min-w-14 items-center justify-center gap-1 rounded-xl border px-3.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                    isSelected
                      ? 'border-brand-500 bg-brand-50 text-brand-700 shadow-xs'
                      : available
                        ? 'border-ink-200 bg-surface text-ink-700 hover:border-brand-400 hover:text-brand-600'
                        : 'cursor-not-allowed border-dashed border-ink-200 bg-ink-50 text-ink-300 line-through',
                    disabled && 'cursor-not-allowed opacity-70',
                  )}
                >
                  {isSelected ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}
                  {value}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {complete && matchedSku ? (
        <SkuSummary sku={matchedSku} />
      ) : missingDims.length > 0 ? (
        <p className="text-xs text-ink-500">请选择：{missingDims.join('、')}</p>
      ) : null}
    </div>
  );
}

function SkuSummary({ sku }: { sku: ProductSku }) {
  const stock = getStockMeta(sku);
  const name = sku.name || formatSpecsText(sku.specValues) || '标准规格';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-ink-50 px-3 py-2.5">
      {sku.imageUrl ? (
        <img
          src={sku.imageUrl}
          alt={name}
          loading="lazy"
          className="h-10 w-10 shrink-0 rounded-lg border border-ink-200 bg-surface object-cover"
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="text-ink-500">已选</span>
        <span className="font-medium text-ink-900">{name}</span>
        <span aria-hidden="true" className="text-ink-300">
          |
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1 font-medium',
            !stock.available
              ? 'text-danger-600'
              : stock.low
                ? 'text-warning-600'
                : 'text-success-600',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              !stock.available ? 'bg-danger-500' : stock.low ? 'bg-warning-500' : 'bg-success-500',
            )}
          />
          {stock.label}
        </span>
      </div>
      <PriceText price={sku.effectivePrice} originalPrice={sku.marketPrice} size="md" />
    </div>
  );
}

export default SkuSelector;
