'use client';

import {
  forwardRef,
  useId,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '../cn';
import { Icon, type IconName } from './Icon';
import { useControllableState } from '../lib/useControllableState';

export interface TabItem {
  value: string;
  label: ReactNode;
  icon?: IconName;
  badge?: ReactNode;
  disabled?: boolean;
  content?: ReactNode;
}

export type TabsVariant = 'line' | 'pill';

export interface TabsProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onChange' | 'defaultValue' | 'children'
> {
  items: TabItem[];
  /** 受控值 */
  value?: string;
  /** 非受控默认值，默认第一项 */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  variant?: TabsVariant;
  size?: 'sm' | 'md';
  listClassName?: string;
  contentClassName?: string;
  /** 自定义面板内容；传函数可拿到当前激活值 */
  children?: ReactNode | ((activeValue: string) => ReactNode);
}

export const Tabs = forwardRef<HTMLDivElement, TabsProps>(function Tabs(
  {
    items,
    value: valueProp,
    defaultValue,
    onValueChange,
    variant = 'line',
    size = 'md',
    listClassName,
    contentClassName,
    children,
    className,
    ...rest
  },
  ref,
) {
  const baseId = useId();
  const [activeValue, setActiveValue] = useControllableState<string>({
    value: valueProp,
    defaultValue: defaultValue ?? items[0]?.value ?? '',
    onChange: onValueChange,
  });

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = items.findIndex((item) => item.value === activeValue);
  const activeItem = activeIndex >= 0 ? items[activeIndex] : items[0];

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const enabledIndexes = items.map((item, i) => (item.disabled ? -1 : i)).filter((i) => i >= 0);
    if (enabledIndexes.length === 0) return;

    const currentPos = enabledIndexes.indexOf(index);
    let targetPos = currentPos;
    if (event.key === 'ArrowRight') {
      targetPos = currentPos < 0 ? 0 : (currentPos + 1) % enabledIndexes.length;
    } else if (event.key === 'ArrowLeft') {
      targetPos =
        currentPos < 0 ? 0 : (currentPos - 1 + enabledIndexes.length) % enabledIndexes.length;
    } else if (event.key === 'Home') {
      targetPos = 0;
    } else if (event.key === 'End') {
      targetPos = enabledIndexes.length - 1;
    }

    const nextIndex = enabledIndexes[targetPos];
    if (nextIndex === undefined) return;
    const nextItem = items[nextIndex];
    if (!nextItem) return;

    event.preventDefault();
    setActiveValue(nextItem.value);
    tabRefs.current[nextIndex]?.focus();
  };

  const panelIndex = activeIndex >= 0 ? activeIndex : 0;
  const hasPanel =
    children !== undefined || (activeItem?.content !== undefined && activeItem.content !== null);
  const panelContent =
    typeof children === 'function'
      ? children(activeValue)
      : children !== undefined
        ? children
        : activeItem?.content;

  return (
    <div ref={ref} className={cn('w-full', className)} {...rest}>
      <div
        role="tablist"
        aria-orientation="horizontal"
        className={cn(
          'flex items-center overflow-x-auto',
          variant === 'line'
            ? 'gap-1 border-b border-ink-200'
            : 'w-fit gap-1 rounded-xl bg-ink-100 p-1',
          listClassName,
        )}
      >
        {items.map((item, index) => {
          const isActive = item.value === activeValue;
          return (
            <button
              key={item.value}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${index}`}
              aria-selected={isActive}
              aria-controls={hasPanel ? `${baseId}-panel-${panelIndex}` : undefined}
              tabIndex={isActive ? 0 : -1}
              disabled={item.disabled}
              onClick={() => setActiveValue(item.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:pointer-events-none disabled:opacity-45',
                size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-3.5 text-sm',
                variant === 'line'
                  ? cn(
                      '-mb-px border-b-2',
                      isActive
                        ? 'border-brand-500 text-brand-600'
                        : 'border-transparent text-ink-500 hover:text-ink-800',
                    )
                  : cn(
                      'rounded-lg',
                      isActive
                        ? 'bg-surface text-ink-900 shadow-sm'
                        : 'text-ink-500 hover:text-ink-800',
                    ),
              )}
            >
              {item.icon ? <Icon name={item.icon} size={15} /> : null}
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge !== null ? (
                <span className="inline-flex items-center">{item.badge}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {hasPanel ? (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${panelIndex}`}
          aria-labelledby={`${baseId}-tab-${panelIndex}`}
          tabIndex={0}
          className={cn('mt-4 focus-visible:outline-none', contentClassName)}
        >
          {panelContent}
        </div>
      ) : null}
    </div>
  );
});
