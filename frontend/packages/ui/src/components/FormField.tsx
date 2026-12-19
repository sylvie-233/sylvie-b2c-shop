'use client';

import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../cn';

export interface FormFieldProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  label?: ReactNode;
  required?: boolean;
  error?: ReactNode;
  hint?: ReactNode;
  /** 关联表单控件的 id（与 <Input id=...> 对应） */
  htmlFor?: string;
  children: ReactNode;
  labelClassName?: string;
}

export const FormField = forwardRef<HTMLDivElement, FormFieldProps>(function FormField(
  { label, required = false, error, hint, htmlFor, children, labelClassName, className, ...rest },
  ref,
) {
  return (
    <div ref={ref} className={cn('flex w-full flex-col gap-1.5', className)} {...rest}>
      {label ? (
        <div className="flex items-center gap-1">
          <label
            htmlFor={htmlFor}
            className={cn('text-sm leading-5 font-medium text-ink-800', labelClassName)}
          >
            {label}
          </label>
          {required ? (
            <span aria-hidden="true" className="text-danger-500">
              *
            </span>
          ) : null}
          {required ? <span className="sr-only">（必填）</span> : null}
        </div>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="text-xs leading-4 text-danger-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-4 text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
});
