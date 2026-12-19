'use client';

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type HTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { cn } from '../cn';
import { Icon } from './Icon';

export type QuantityStepperSize = 'sm' | 'md' | 'lg';

export interface QuantityStepperProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onChange' | 'children'
> {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  size?: QuantityStepperSize;
  /** 输入框无障碍标签，默认 "数量" */
  inputLabel?: string;
}

const SIZE_CLASSES: Record<QuantityStepperSize, { button: string; input: string; root: string }> = {
  sm: { root: 'h-8 rounded-lg', button: 'w-7', input: 'w-9 text-xs' },
  md: { root: 'h-10 rounded-xl', button: 'w-9', input: 'w-11 text-sm' },
  lg: { root: 'h-12 rounded-xl', button: 'w-10', input: 'w-12 text-sm' },
};

export const QuantityStepper = forwardRef<HTMLDivElement, QuantityStepperProps>(
  function QuantityStepper(
    {
      value,
      onChange,
      min = 1,
      max = 99,
      step = 1,
      disabled = false,
      size = 'md',
      inputLabel = '数量',
      className,
      ...rest
    },
    ref,
  ) {
    const safeMin = Number.isFinite(min) ? Math.round(min) : 0;
    const safeMax = Number.isFinite(max) ? Math.round(max) : 99;
    const safeStep = Math.max(1, Math.floor(step) || 1);
    const clamp = (n: number) => Math.min(safeMax, Math.max(safeMin, Math.round(n)));

    const [draft, setDraft] = useState(String(value));
    const focusedRef = useRef(false);
    const skipBlurCommitRef = useRef(false);

    useEffect(() => {
      if (!focusedRef.current) setDraft(String(value));
    }, [value]);

    const commit = (raw: string) => {
      const trimmed = raw.trim();
      if (!/^\d+$/.test(trimmed)) {
        setDraft(String(value));
        return;
      }
      const next = clamp(Number(trimmed));
      setDraft(String(next));
      if (next !== value) onChange(next);
    };

    const changeBy = (delta: number) => {
      if (disabled) return;
      const next = clamp(value + delta);
      if (next === value) return;
      setDraft(String(next));
      onChange(next);
    };

    const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
      setDraft(event.target.value);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit(draft);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        skipBlurCommitRef.current = true;
        setDraft(String(value));
        event.currentTarget.blur();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        changeBy(safeStep);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        changeBy(-safeStep);
      }
    };

    const sizes = SIZE_CLASSES[size];

    return (
      <div
        ref={ref}
        role="group"
        aria-label="数量选择"
        className={cn(
          'inline-flex items-center overflow-hidden border border-ink-300 bg-surface transition-colors focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/25',
          sizes.root,
          disabled && 'cursor-not-allowed border-ink-200 bg-ink-50 opacity-60',
          className,
        )}
        {...rest}
      >
        <button
          type="button"
          aria-label="减少数量"
          disabled={disabled || value <= safeMin}
          onClick={() => changeBy(-safeStep)}
          className={cn(
            'inline-flex h-full items-center justify-center text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-inset focus-visible:outline-none disabled:pointer-events-none disabled:text-ink-300',
            sizes.button,
          )}
        >
          <Icon name="minus" size={14} strokeWidth={2.2} />
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={draft}
          disabled={disabled}
          aria-label={inputLabel}
          onFocus={() => {
            focusedRef.current = true;
          }}
          onBlur={() => {
            focusedRef.current = false;
            if (skipBlurCommitRef.current) {
              skipBlurCommitRef.current = false;
              return;
            }
            commit(draft);
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          className={cn(
            'h-full border-x border-ink-200 bg-transparent px-1 text-center font-medium text-ink-900 tabular-nums focus:outline-none disabled:cursor-not-allowed disabled:text-ink-400',
            sizes.input,
          )}
        />
        <button
          type="button"
          aria-label="增加数量"
          disabled={disabled || value >= safeMax}
          onClick={() => changeBy(safeStep)}
          className={cn(
            'inline-flex h-full items-center justify-center text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-inset focus-visible:outline-none disabled:pointer-events-none disabled:text-ink-300',
            sizes.button,
          )}
        >
          <Icon name="plus" size={14} strokeWidth={2.2} />
        </button>
      </div>
    );
  },
);
