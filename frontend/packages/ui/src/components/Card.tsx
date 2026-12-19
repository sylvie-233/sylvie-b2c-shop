'use client';

import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '../cn';

export type CardVariant = 'default' | 'flat' | 'outline' | 'elevated';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'border-ink-200/80 bg-surface shadow-card',
  flat: 'border-transparent bg-surface-muted shadow-none',
  outline: 'border-ink-200 bg-surface shadow-none',
  elevated: 'border-ink-200/70 bg-surface shadow-popover',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: CardPadding;
  interactive?: boolean;
}

/**
 * 卡片容器。默认 padding="none"，配合 CardHeader / CardContent / CardFooter 使用；
 * 也可传 padding="md" 作为简单内容面板。
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant = 'default', padding = 'none', interactive = false, className, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-2xl border transition-shadow duration-200',
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        interactive && 'cursor-pointer hover:border-ink-300/80 hover:shadow-popover',
        className,
      )}
      {...rest}
    />
  );
});

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function CardHeader({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        className={cn(
          'flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4',
          className,
        )}
        {...rest}
      />
    );
  },
);

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  function CardTitle({ className, ...rest }, ref) {
    return (
      <h3
        ref={ref}
        className={cn('text-base leading-6 font-semibold text-ink-900', className)}
        {...rest}
      />
    );
  },
);

export const CardDescription = forwardRef<
  HTMLParagraphElement,
  HTMLAttributes<HTMLParagraphElement>
>(function CardDescription({ className, ...rest }, ref) {
  return <p ref={ref} className={cn('text-sm leading-5 text-ink-500', className)} {...rest} />;
});

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function CardContent({ className, ...rest }, ref) {
    return <div ref={ref} className={cn('p-5', className)} {...rest} />;
  },
);

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function CardFooter({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        className={cn(
          'flex items-center justify-end gap-2 border-t border-ink-100 px-5 py-3.5',
          className,
        )}
        {...rest}
      />
    );
  },
);
