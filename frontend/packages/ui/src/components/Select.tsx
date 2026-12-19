'use client';

import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '../cn';
import { Icon } from './Icon';

export type SelectSize = 'sm' | 'md' | 'lg';

export interface SelectOption {
  label: string;
  value: string | number;
  disabled?: boolean;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: 'h-8 rounded-md pl-2.5 pr-7 text-xs',
  md: 'h-9 rounded-md pl-3 pr-8 text-sm',
  lg: 'h-11 rounded-md pl-3.5 pr-9 text-sm',
};

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  options?: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
  size?: SelectSize;
  containerClassName?: string;
}

/** 原生 select + 自研外观（保留移动端原生选择体验） */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    options,
    placeholder,
    invalid = false,
    size = 'md',
    className,
    containerClassName,
    children,
    ...rest
  },
  ref,
) {
  return (
    <div className={cn('relative', containerClassName ?? 'w-full')}>
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          'w-full cursor-pointer appearance-none border bg-surface text-ink-900 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400',
          SIZE_CLASSES[size],
          invalid
            ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/25'
            : 'border-ink-300 hover:border-ink-400 focus:border-brand-500 focus:ring-brand-500/25',
          className,
        )}
        {...rest}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options
          ? options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))
          : children}
      </select>
      <Icon
        name="chevron-down"
        size={size === 'lg' ? 18 : 16}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-400"
      />
    </div>
  );
});
