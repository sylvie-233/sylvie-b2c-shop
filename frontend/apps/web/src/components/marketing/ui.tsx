'use client';

import { cn } from '@sylvie/shared';
import { Button, Icon } from '@sylvie/ui';

export interface MarketingQueryErrorProps {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}

/** 营销类页面（领券中心 / 活动）统一错误态 */
export function MarketingQueryError({
  title = '内容加载失败',
  message,
  onRetry,
  retrying = false,
  className,
}: MarketingQueryErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-danger-200/70 bg-danger-50/50 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs ring-1 ring-danger-100">
        <Icon name="alert-circle" size={22} strokeWidth={1.8} />
      </span>
      <p className="mt-3.5 text-sm font-semibold text-ink-900">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-5 text-ink-500 sm:text-sm">{message}</p>
      <Button
        variant="outline"
        size="sm"
        className="mt-4"
        loading={retrying}
        onClick={onRetry}
        leftIcon={<Icon name="refresh" size={14} />}
      >
        重新加载
      </Button>
    </div>
  );
}
