'use client';

import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { cn } from '../cn';
import { useControllableState } from '../lib/useControllableState';

export type SwitchSize = 'sm' | 'md';

export interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'role' | 'type' | 'value' | 'defaultValue' | 'aria-checked'
> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  size?: SwitchSize;
  label?: ReactNode;
  description?: ReactNode;
  /** className 作用于外层容器 */
  className?: string;
  buttonClassName?: string;
}

const TRACK_SIZE: Record<SwitchSize, string> = {
  sm: 'h-5 w-9',
  md: 'h-6 w-11',
};

const KNOB_SIZE: Record<SwitchSize, string> = {
  sm: 'top-0.5 left-0.5 h-4 w-4',
  md: 'top-0.5 left-0.5 h-5 w-5',
};

const KNOB_CHECKED: Record<SwitchSize, string> = {
  sm: 'translate-x-4',
  md: 'translate-x-5',
};

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  {
    checked: checkedProp,
    defaultChecked = false,
    onCheckedChange,
    size = 'md',
    label,
    description,
    className,
    buttonClassName,
    disabled,
    onClick,
    ...rest
  },
  ref,
) {
  const [checked, setChecked] = useControllableState({
    value: checkedProp,
    defaultValue: defaultChecked,
    onChange: onCheckedChange,
  });

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || disabled) return;
    setChecked(!checked);
  };

  return (
    <label
      className={cn(
        'inline-flex items-start gap-3 select-none',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={handleClick}
        className={cn(
          'relative inline-flex shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed',
          TRACK_SIZE[size],
          checked ? 'bg-brand-500' : 'bg-ink-300',
          buttonClassName,
        )}
        {...rest}
      >
        <span
          className={cn(
            'absolute rounded-full bg-white shadow-sm transition-transform duration-200',
            KNOB_SIZE[size],
            checked ? KNOB_CHECKED[size] : 'translate-x-0',
          )}
        />
      </button>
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
