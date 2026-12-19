'use client';

import {
  forwardRef,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { cn } from '../cn';
import { Icon } from './Icon';
import { mergeRefs } from '../lib/mergeRefs';

export type SearchInputSize = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<SearchInputSize, string> = {
  sm: 'h-7 rounded-md pl-7 pr-7 text-xs',
  md: 'h-9 rounded-md pl-8 pr-8 text-sm',
  lg: 'h-11 rounded-md pl-10 pr-9 text-sm',
};

const ICON_POS: Record<SearchInputSize, string> = {
  sm: 'left-2.5',
  md: 'left-3',
  lg: 'left-3.5',
};

export interface SearchInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'size' | 'onSearch' | 'onClear'
> {
  /** 受控值 */
  value?: string;
  /** 非受控默认值 */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** 回车触发（输入法组合输入中不会误触发） */
  onSearch?: (value: string) => void;
  onClear?: () => void;
  allowClear?: boolean;
  size?: SearchInputSize;
  containerClassName?: string;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  {
    value,
    defaultValue = '',
    onChange,
    onSearch,
    onClear,
    allowClear = true,
    size = 'md',
    containerClassName,
    className,
    disabled,
    onKeyDown,
    ...rest
  },
  forwardedRef,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mergedRef = useMemo(() => mergeRefs(forwardedRef, inputRef), [forwardedRef]);
  const isControlled = value !== undefined;
  const [innerValue, setInnerValue] = useState(defaultValue);
  const currentValue = value ?? innerValue;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    if (!isControlled) setInnerValue(next);
    onChange?.(next);
  };

  const handleClear = () => {
    if (!isControlled) setInnerValue('');
    onChange?.('');
    onClear?.();
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSearch?.(currentValue);
    }
  };

  return (
    <div className={cn('relative flex items-center', containerClassName ?? 'w-full')}>
      <Icon
        name="search"
        size={size === 'sm' ? 14 : 16}
        className={cn('pointer-events-none absolute text-ink-400', ICON_POS[size])}
      />
      <input
        ref={mergedRef}
        type="text"
        enterKeyHint="search"
        value={currentValue}
        disabled={disabled}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className={cn(
          'w-full border border-ink-300 bg-surface text-ink-900 placeholder:text-ink-400 transition-colors hover:border-ink-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 focus:outline-none disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400',
          SIZE_CLASSES[size],
          className,
        )}
        {...rest}
      />
      {allowClear && currentValue.length > 0 && !disabled ? (
        <button
          type="button"
          aria-label="清空搜索"
          onClick={handleClear}
          className="absolute right-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <Icon name="x" size={13} strokeWidth={2.2} />
        </button>
      ) : null}
    </div>
  );
});
