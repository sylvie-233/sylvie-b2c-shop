'use client';

import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import type { Tone } from '@sylvie/shared';
import { cn } from '../cn';
import { TONE_CLASSES } from '../lib/tones';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** 数字角标；提供 children 时悬浮在右上角 */
  count?: number;
  /** 最大显示值，默认 99，超过显示 "99+" */
  max?: number;
  /** 仅显示一个小圆点 */
  dot?: boolean;
  showZero?: boolean;
  tone?: Tone;
  children?: ReactNode;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { count, max = 99, dot = false, showZero = false, tone = 'danger', className, children, ...rest },
  ref,
) {
  const hasCount = count !== undefined && count !== null && Number.isFinite(count);
  const safeCount = hasCount ? (count as number) : 0;
  const shouldRender = dot || (hasCount && (safeCount > 0 || showZero));
  const displayCount = hasCount ? (safeCount > max ? `${max}+` : String(safeCount)) : '';
  const dotClass = TONE_CLASSES[tone].dot;

  if (children === undefined || children === null) {
    if (!shouldRender) return null;
    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-full font-semibold leading-none text-white',
          dotClass,
          dot ? 'h-2 w-2' : 'h-4 min-w-4 px-1 text-[10px] tabular-nums',
          className,
        )}
        {...rest}
      >
        {dot ? null : displayCount}
      </span>
    );
  }

  return (
    <span ref={ref} className={cn('relative inline-flex', className)} {...rest}>
      {children}
      {shouldRender ? (
        <span
          aria-hidden="true"
          className={cn(
            'absolute -top-1 -right-1 flex items-center justify-center rounded-full font-semibold leading-none text-white ring-2 ring-surface',
            dotClass,
            dot ? 'h-2 w-2' : 'h-4 min-w-4 px-1 text-[10px] tabular-nums',
          )}
        >
          {dot ? null : displayCount}
        </span>
      ) : null}
    </span>
  );
});
