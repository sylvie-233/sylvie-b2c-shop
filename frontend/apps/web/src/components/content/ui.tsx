'use client';

import Link from 'next/link';
import { cn } from '@sylvie/shared';
import { Button, Icon, type IconName } from '@sylvie/ui';

export interface ContentQueryErrorProps {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}

/** 内容类页面（专题 / 公告 / 帮助）统一错误态 */
export function ContentQueryError({
  title = '内容加载失败',
  message,
  onRetry,
  retrying = false,
  className,
}: ContentQueryErrorProps) {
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

export interface ContentEmptyProps {
  icon?: IconName;
  title: string;
  description: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  className?: string;
}

/** 内容不存在（404/下线）时的居中引导 */
export function ContentMissing({
  icon = 'sparkles',
  title,
  description,
  primaryHref = '/',
  primaryLabel = '返回首页',
  secondaryHref = '/help',
  secondaryLabel = '前往帮助中心',
  className,
}: ContentEmptyProps) {
  return (
    <div
      className={cn(
        'mx-auto max-w-xl rounded-2xl border border-ink-200/70 bg-surface shadow-xs',
        className,
      )}
    >
      <div className="flex flex-col items-center px-6 py-12 text-center sm:py-14">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
          <Icon name={icon} size={28} strokeWidth={1.6} />
        </span>
        <h2 className="mt-4 text-lg font-bold text-ink-900">{title}</h2>
        <p className="mt-2 max-w-sm text-xs leading-5 text-ink-500 sm:text-sm">{description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href={primaryHref}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <Icon name="home" size={15} />
            {primaryLabel}
          </Link>
          {secondaryHref && secondaryLabel ? (
            <Link
              href={secondaryHref}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              {secondaryLabel}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
