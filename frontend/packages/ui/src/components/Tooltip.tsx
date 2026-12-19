'use client';

import { cloneElement, forwardRef, useId, type ReactElement, type ReactNode } from 'react';
import { cn } from '../cn';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  content: ReactNode;
  /** 单个可聚焦/可悬停的子元素（会自动补充 aria-describedby） */
  children: ReactElement;
  side?: TooltipSide;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

const SIDE_CLASSES: Record<TooltipSide, string> = {
  top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
  bottom: 'top-full left-1/2 mt-2 -translate-x-1/2',
  left: 'top-1/2 right-full mr-2 -translate-y-1/2',
  right: 'top-1/2 left-full ml-2 -translate-y-1/2',
};

/**
 * 纯 CSS 提示气泡：悬停或子元素聚焦时显示，无第三方定位库。
 */
export const Tooltip = forwardRef<HTMLSpanElement, TooltipProps>(function Tooltip(
  { content, children, side = 'top', disabled = false, className, contentClassName },
  ref,
) {
  const tooltipId = useId();

  if (disabled || content === null || content === undefined || content === '') {
    return children;
  }

  const existingDescribedBy = (children.props as { 'aria-describedby'?: string })[
    'aria-describedby'
  ];
  const child = cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, {
    'aria-describedby': [existingDescribedBy, tooltipId].filter(Boolean).join(' '),
  });

  return (
    <span ref={ref} className={cn('group relative inline-flex', className)}>
      {child}
      <span
        id={tooltipId}
        role="tooltip"
        className={cn(
          'pointer-events-none invisible absolute z-50 max-w-xs rounded-lg bg-ink-900 px-2.5 py-1.5 text-xs leading-4 font-medium whitespace-nowrap text-white opacity-0 shadow-popover transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100',
          SIDE_CLASSES[side],
          contentClassName,
        )}
      >
        {content}
      </span>
    </span>
  );
});
