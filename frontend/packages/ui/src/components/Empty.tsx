'use client';

import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../cn';
import { Icon, type IconName } from './Icon';

export interface EmptyProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode;
  description?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  size?: 'sm' | 'md';
}

export const Empty = forwardRef<HTMLDivElement, EmptyProps>(function Empty(
  {
    title = '暂无数据',
    description = '换个条件试试，或稍后再来看看',
    icon = 'package',
    action,
    size = 'md',
    className,
    ...rest
  },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        'flex flex-col items-center justify-center px-6 text-center',
        size === 'sm' ? 'py-8' : 'py-14',
        className,
      )}
      {...rest}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-2xl bg-ink-100 text-ink-400',
          size === 'sm' ? 'h-12 w-12' : 'h-16 w-16',
        )}
      >
        <Icon name={icon} size={size === 'sm' ? 22 : 28} strokeWidth={1.6} />
      </span>
      <div className={cn('mt-4 font-medium text-ink-800', size === 'sm' ? 'text-sm' : 'text-base')}>
        {title}
      </div>
      {description ? (
        <p className="mt-1.5 max-w-sm text-xs leading-5 text-ink-500">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
});
