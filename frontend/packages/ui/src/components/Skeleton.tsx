'use client';

import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '../cn';

export type SkeletonRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';

const RADIUS_CLASSES: Record<SkeletonRadius, string> = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
};

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  radius?: SkeletonRadius;
  /** 未传 className 时默认 h-4 w-full；自定义尺寸时请同时指定高度与宽度 */
}

export const Skeleton = forwardRef<HTMLDivElement, SkeletonProps>(function Skeleton(
  { radius = 'md', className, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        'animate-pulse bg-ink-200/70',
        RADIUS_CLASSES[radius],
        className ?? 'h-4 w-full',
      )}
      {...rest}
    />
  );
});
