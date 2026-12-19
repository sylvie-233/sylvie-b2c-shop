'use client';

import type { ReactNode } from 'react';
import { cn } from '@sylvie/shared';
import { Button, Icon } from '@sylvie/ui';

export interface MemberPageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** 会员中心内页统一标题区 */
export function MemberPageHeader({ title, description, action, className }: MemberPageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-end justify-between gap-3 border-b border-ink-200/70 pb-4',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">{title}</h1>
        {description ? (
          <p className="mt-1.5 text-xs leading-5 text-ink-500 sm:text-sm">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export interface MemberQueryErrorProps {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}

/** 会员中心接口错误态：提示文案 + 重试 */
export function MemberQueryError({
  title = '内容加载失败',
  message,
  onRetry,
  retrying = false,
  className,
}: MemberQueryErrorProps) {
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

export interface DevCodeHintProps {
  code: string | null | undefined;
  onFill: () => void;
  label?: string;
  className?: string;
}

/** 开发/模拟短信渠道返回的验证码提示 + 一键填入 */
export function DevCodeHint({ code, onFill, label = '开发模式验证码', className }: DevCodeHintProps) {
  if (!code) return null;
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-warning-200 bg-warning-50/70 px-3 py-2 text-xs text-ink-700',
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <Icon name="info" size={14} className="text-warning-600" />
        <span className="text-ink-600">{label}：</span>
        <strong className="font-mono text-sm tracking-wider text-ink-900">{code}</strong>
      </span>
      <button
        type="button"
        onClick={onFill}
        className="rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-brand-700 shadow-xs transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
      >
        一键填入
      </button>
    </div>
  );
}

export interface FormErrorBannerProps {
  message: string | null | undefined;
  className?: string;
}

/** 表单级错误提示条（role=alert） */
export function FormErrorBanner({ message, className }: FormErrorBannerProps) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700',
        className,
      )}
    >
      <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

export function formatMobile(value: string | null | undefined): string {
  return (value ?? '').trim();
}
