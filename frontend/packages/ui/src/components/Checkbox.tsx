'use client';

import {
  forwardRef,
  useEffect,
  useMemo,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '../cn';
import { Icon } from './Icon';
import { mergeRefs } from '../lib/mergeRefs';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
  description?: ReactNode;
  /** 半选状态（用于表格全选） */
  indeterminate?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, indeterminate = false, className, disabled, ...rest },
  forwardedRef,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mergedRef = useMemo(() => mergeRefs(forwardedRef, inputRef), [forwardedRef]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate, mergedRef]);

  return (
    <label
      className={cn(
        'inline-flex items-start gap-2.5 select-none',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <span className="relative mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center">
        <input
          ref={mergedRef}
          type="checkbox"
          disabled={disabled}
          className={cn(
            'peer m-0 h-[18px] w-[18px] cursor-pointer appearance-none rounded-[5px] border border-ink-300 bg-surface transition-colors checked:border-brand-500 checked:bg-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/35 disabled:cursor-not-allowed disabled:bg-ink-100',
            indeterminate && 'border-brand-500 bg-brand-500',
          )}
          {...rest}
        />
        {indeterminate ? (
          <Icon
            name="minus"
            size={12}
            strokeWidth={3}
            className="pointer-events-none absolute text-white"
          />
        ) : (
          <Icon
            name="check"
            size={12}
            strokeWidth={3}
            className="pointer-events-none absolute text-white opacity-0 transition-opacity peer-checked:opacity-100"
          />
        )}
      </span>
      {label || description ? (
        <span className="flex min-w-0 flex-col gap-0.5">
          {label ? <span className="text-sm leading-5 text-ink-800">{label}</span> : null}
          {description ? (
            <span className="text-xs leading-4 text-ink-500">{description}</span>
          ) : null}
        </span>
      ) : null}
    </label>
  );
});
