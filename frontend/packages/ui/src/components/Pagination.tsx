'use client';

import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '../cn';
import { Icon } from './Icon';
import { Select } from './Select';

export type PageItem = number | 'ellipsis';

const PAGE_BUTTON =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:pointer-events-none disabled:opacity-40';

function range(start: number, end: number): number[] {
  const result: number[] = [];
  for (let i = start; i <= end; i += 1) result.push(i);
  return result;
}

export function buildPageItems(page: number, totalPages: number, siblingCount = 1): PageItem[] {
  const totalPageNumbers = siblingCount * 2 + 5;
  if (totalPages <= totalPageNumbers) return range(1, totalPages);

  const leftSiblingIndex = Math.max(page - siblingCount, 1);
  const rightSiblingIndex = Math.min(page + siblingCount, totalPages);
  const shouldShowLeftDots = leftSiblingIndex > 2;
  const shouldShowRightDots = rightSiblingIndex < totalPages - 2;

  if (!shouldShowLeftDots && shouldShowRightDots) {
    const leftItemCount = 3 + 2 * siblingCount;
    return [...range(1, leftItemCount), 'ellipsis', totalPages];
  }

  if (shouldShowLeftDots && !shouldShowRightDots) {
    const rightItemCount = 3 + 2 * siblingCount;
    return [1, 'ellipsis', ...range(totalPages - rightItemCount + 1, totalPages)];
  }

  return [1, 'ellipsis', ...range(leftSiblingIndex, rightSiblingIndex), 'ellipsis', totalPages];
}

export interface PaginationProps extends Omit<HTMLAttributes<HTMLElement>, 'onChange'> {
  /** 当前页，从 1 开始 */
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number, pageSize?: number) => void;
  siblingCount?: number;
  showSizeChanger?: boolean;
  pageSizeOptions?: number[];
  showTotal?: boolean;
  disabled?: boolean;
}

export const Pagination = forwardRef<HTMLElement, PaginationProps>(function Pagination(
  {
    page,
    pageSize,
    total,
    onChange,
    siblingCount = 1,
    showSizeChanger = false,
    pageSizeOptions = [10, 20, 50, 100],
    showTotal = true,
    disabled = false,
    className,
    ...rest
  },
  ref,
) {
  const safePageSize = Math.max(1, pageSize || 1);
  const totalPages = Math.max(1, Math.ceil(Math.max(0, total) / safePageSize));
  const current = Math.min(Math.max(1, page || 1), totalPages);
  const items = buildPageItems(current, totalPages, siblingCount);
  const options = pageSizeOptions.includes(safePageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, safePageSize].sort((a, b) => a - b);

  return (
    <nav
      ref={ref}
      aria-label="分页"
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm',
        className,
      )}
      {...rest}
    >
      {showTotal ? (
        <span className="text-xs whitespace-nowrap text-ink-500 tabular-nums">
          共 {total.toLocaleString('zh-CN')} 条
        </span>
      ) : null}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {showSizeChanger ? (
          <Select
            size="sm"
            aria-label="每页条数"
            containerClassName="w-[104px] shrink-0"
            value={safePageSize}
            disabled={disabled || total === 0}
            options={options.map((size) => ({ label: `${size} 条/页`, value: size }))}
            onChange={(event) => onChange(1, Number(event.target.value))}
          />
        ) : null}
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="上一页"
            disabled={disabled || current <= 1}
            onClick={() => onChange(current - 1, safePageSize)}
            className={cn(PAGE_BUTTON, 'border-ink-200 bg-surface text-ink-700 hover:bg-ink-50')}
          >
            <Icon name="chevron-left" size={16} />
          </button>

          {items.map((item, index) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${index}`}
                aria-hidden="true"
                className="inline-flex h-8 w-8 items-center justify-center text-xs text-ink-400"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-label={`第 ${item} 页`}
                aria-current={item === current ? 'page' : undefined}
                disabled={disabled}
                onClick={() => onChange(item, safePageSize)}
                className={cn(
                  PAGE_BUTTON,
                  item === current
                    ? 'border-brand-500 bg-brand-500 text-white shadow-sm hover:bg-brand-600'
                    : 'border-ink-200 bg-surface text-ink-700 hover:bg-ink-50',
                )}
              >
                {item}
              </button>
            ),
          )}

          <button
            type="button"
            aria-label="下一页"
            disabled={disabled || current >= totalPages}
            onClick={() => onChange(current + 1, safePageSize)}
            className={cn(PAGE_BUTTON, 'border-ink-200 bg-surface text-ink-700 hover:bg-ink-50')}
          >
            <Icon name="chevron-right" size={16} />
          </button>
        </div>
      </div>
    </nav>
  );
});
