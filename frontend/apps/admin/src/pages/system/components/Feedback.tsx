import type { ReactNode } from 'react';
import { Button, Icon } from '@sylvie/ui';

export interface QueryErrorStateProps {
  title?: string;
  message: ReactNode;
  onRetry: () => void;
  retrying?: boolean;
}

/** 整块数据加载失败时的错误态（带重试），用于替代空白页面。 */
export function QueryErrorState({
  title = '数据加载失败',
  message,
  onRetry,
  retrying = false,
}: QueryErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-danger-200/80 bg-surface px-6 py-10 shadow-card"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} strokeWidth={1.7} />
        </span>
        <div className="max-w-md">
          <p className="text-base font-semibold text-ink-900">{title}</p>
          <p className="mt-1.5 text-sm leading-6 break-words text-ink-500">{message}</p>
        </div>
        <Button
          variant="outline"
          size="md"
          leftIcon={<Icon name="refresh" size={15} />}
          loading={retrying}
          onClick={onRetry}
        >
          重新加载
        </Button>
      </div>
    </div>
  );
}

export interface StaleErrorBannerProps {
  message: ReactNode;
  onRetry: () => void;
  retrying?: boolean;
}

/** 已有数据但刷新失败时的顶部提示条。 */
export function StaleErrorBanner({ message, onRetry, retrying = false }: StaleErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon name="alert-circle" size={16} className="shrink-0" />
        <span className="break-words">刷新失败：{message}</span>
      </span>
      <Button variant="outline" size="sm" loading={retrying} onClick={onRetry}>
        重试
      </Button>
    </div>
  );
}

/** 弹窗表单内的接口错误提示。 */
export function FormErrorBanner({ message }: { message: ReactNode }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm leading-5 text-danger-700"
    >
      <Icon name="alert-circle" size={17} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

/** 表单内提示条（信息/警告）。 */
export function FormHint({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warning';
  children: ReactNode;
}) {
  const toneClass =
    tone === 'warning'
      ? 'border-warning-200 bg-warning-50 text-warning-700'
      : 'bg-ink-50 text-ink-500';
  const iconClass = tone === 'warning' ? 'text-warning-500' : 'text-ink-400';
  return (
    <p
      className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-5 ${toneClass} ${
        tone === 'info' ? 'border-transparent' : ''
      }`}
    >
      <Icon name="info" size={14} className={`mt-0.5 shrink-0 ${iconClass}`} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
