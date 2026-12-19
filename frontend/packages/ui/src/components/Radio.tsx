'use client';

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../cn';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
  description?: ReactNode;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio(
  { label, description, className, disabled, ...rest },
  ref,
) {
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
          ref={ref}
          type="radio"
          disabled={disabled}
          className="peer m-0 h-[18px] w-[18px] cursor-pointer appearance-none rounded-full border border-ink-300 bg-surface transition-colors checked:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/35 disabled:cursor-not-allowed disabled:bg-ink-100"
          {...rest}
        />
        <span className="pointer-events-none absolute h-2 w-2 rounded-full bg-brand-500 opacity-0 transition-opacity peer-checked:opacity-100" />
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
