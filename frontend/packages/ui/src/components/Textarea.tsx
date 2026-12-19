'use client';

import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '../cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid = false, rows = 4, className, containerClassName, ...rest },
  ref,
) {
  return (
    <div className={cn('w-full', containerClassName)}>
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={invalid || undefined}
        className={cn(
          'block w-full resize-y rounded-xl border bg-surface px-3.5 py-2.5 text-sm leading-6 text-ink-900 placeholder:text-ink-400 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400 read-only:bg-ink-50',
          invalid
            ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/25'
            : 'border-ink-300 hover:border-ink-400 focus:border-brand-500 focus:ring-brand-500/25',
          className,
        )}
        {...rest}
      />
    </div>
  );
});
