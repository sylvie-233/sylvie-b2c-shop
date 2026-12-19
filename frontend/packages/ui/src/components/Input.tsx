'use client';

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../cn';
import { Icon, type IconName } from './Icon';

export type InputSize = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: 'h-8 rounded-lg px-3 text-xs',
  md: 'h-10 rounded-xl px-3.5 text-sm',
  lg: 'h-12 rounded-xl px-4 text-base',
};

const LEFT_PADDING: Record<InputSize, string> = {
  sm: 'pl-8',
  md: 'pl-9',
  lg: 'pl-11',
};

const LEFT_ICON_POS: Record<InputSize, string> = {
  sm: 'left-2.5',
  md: 'left-3',
  lg: 'left-3.5',
};

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: InputSize;
  invalid?: boolean;
  leftIcon?: IconName;
  rightSlot?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    size = 'md',
    invalid = false,
    leftIcon,
    rightSlot,
    className,
    containerClassName,
    type = 'text',
    ...rest
  },
  ref,
) {
  return (
    <div className={cn('relative flex w-full items-center', containerClassName)}>
      {leftIcon ? (
        <Icon
          name={leftIcon}
          size={size === 'sm' ? 14 : 16}
          className={cn('pointer-events-none absolute text-ink-400', LEFT_ICON_POS[size])}
        />
      ) : null}
      <input
        ref={ref}
        type={type}
        aria-invalid={invalid || undefined}
        className={cn(
          'w-full border bg-surface text-ink-900 placeholder:text-ink-400 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400 read-only:bg-ink-50',
          SIZE_CLASSES[size],
          invalid
            ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/25'
            : 'border-ink-300 hover:border-ink-400 focus:border-brand-500 focus:ring-brand-500/25',
          leftIcon && LEFT_PADDING[size],
          rightSlot ? 'pr-9' : undefined,
          className,
        )}
        {...rest}
      />
      {rightSlot ? (
        <span className="absolute right-2.5 inline-flex items-center text-ink-400">
          {rightSlot}
        </span>
      ) : null}
    </div>
  );
});
