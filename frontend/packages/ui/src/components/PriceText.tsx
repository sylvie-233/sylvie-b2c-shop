'use client';

import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { centsToYuan, formatMoney, yuanToCents } from '@sylvie/shared';
import { cn } from '../cn';

export type PriceSize = 'sm' | 'md' | 'lg' | 'xl';

export interface PriceTextProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** 主价（售价/活动价） */
  price: string | number;
  /** 划线价（原价） */
  originalPrice?: string | number;
  /** 会员价（展示为独立小标签） */
  memberPrice?: string | number;
  /** 传入值单位：默认 yuan（元字符串/数字）；cents 表示整数分 */
  unit?: 'yuan' | 'cents';
  size?: PriceSize;
  showSymbol?: boolean;
  symbol?: string;
  originalPriceClassName?: string;
  memberPriceClassName?: string;
}

const SIZE_STYLES: Record<
  PriceSize,
  { symbol: string; integer: string; decimal: string; chip: string }
> = {
  sm: { symbol: 'text-[11px]', integer: 'text-sm', decimal: 'text-[11px]', chip: 'text-[10px]' },
  md: { symbol: 'text-xs', integer: 'text-lg', decimal: 'text-xs', chip: 'text-[11px]' },
  lg: { symbol: 'text-sm', integer: 'text-2xl', decimal: 'text-sm', chip: 'text-xs' },
  xl: { symbol: 'text-base', integer: 'text-3xl', decimal: 'text-base', chip: 'text-xs' },
};

function toCents(value: string | number | null | undefined, unit: 'yuan' | 'cents'): number | null {
  if (value === undefined || value === null || value === '') return null;
  try {
    if (unit === 'cents') {
      const numeric = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(numeric)) return null;
      return Math.round(numeric);
    }
    return yuanToCents(value);
  } catch {
    return null;
  }
}

/**
 * 价格展示：主价（大号整数 + 小号小数）+ 划线原价 + 会员价标签。
 * 金额统一经整数分换算，避免浮点误差。
 */
export const PriceText = forwardRef<HTMLSpanElement, PriceTextProps>(function PriceText(
  {
    price,
    originalPrice,
    memberPrice,
    unit = 'yuan',
    size = 'md',
    showSymbol = true,
    symbol = '¥',
    originalPriceClassName,
    memberPriceClassName,
    className,
    ...rest
  },
  ref,
) {
  const styles = SIZE_STYLES[size];
  const currentCents = toCents(price, unit);
  const originalCents = toCents(originalPrice, unit);
  const memberCents = toCents(memberPrice, unit);

  const showOriginal =
    originalCents !== null && (currentCents === null || originalCents > currentCents);
  const showMember = memberCents !== null;

  let mainNode: ReactNode;
  if (currentCents === null) {
    mainNode = (
      <span className="font-semibold text-brand-600 tabular-nums">
        {showSymbol ? `${symbol}--` : '--'}
      </span>
    );
  } else {
    const negative = currentCents < 0;
    const abs = Math.abs(currentCents);
    const integer = Math.floor(abs / 100).toLocaleString('en-US');
    const decimal = String(abs % 100).padStart(2, '0');
    mainNode = (
      <span className="inline-flex items-baseline leading-none font-semibold text-brand-600 tabular-nums">
        {negative ? <span className={styles.symbol}>-</span> : null}
        {showSymbol ? (
          <span className={cn('mr-0.5 font-medium', styles.symbol)}>{symbol}</span>
        ) : null}
        <span className={styles.integer}>{integer}</span>
        <span className={cn('ml-0.5 font-semibold', styles.decimal)}>.{decimal}</span>
      </span>
    );
  }

  return (
    <span
      ref={ref}
      className={cn('inline-flex flex-wrap items-baseline gap-x-2 gap-y-1', className)}
      {...rest}
    >
      {mainNode}
      {showOriginal && originalCents !== null ? (
        <span
          className={cn('text-xs text-ink-400 line-through tabular-nums', originalPriceClassName)}
        >
          {formatMoney(centsToYuan(originalCents), { symbol, showSymbol })}
        </span>
      ) : null}
      {showMember && memberCents !== null ? (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 leading-none font-medium text-brand-700',
            styles.chip,
            memberPriceClassName,
          )}
        >
          <span>会员价</span>
          <span className="tabular-nums">
            {formatMoney(centsToYuan(memberCents), { symbol, showSymbol })}
          </span>
        </span>
      ) : null}
    </span>
  );
});
