import type { ReactNode } from 'react';
import { Button, Card, Icon } from '@sylvie/ui';

export interface QueryErrorCardProps {
  title?: string;
  message: string;
  code?: number;
  onRetry: () => void;
  retrying?: boolean;
  actions?: ReactNode;
}

/** 列表/页面首次加载失败时的整块错误态（带重试）。 */
export function QueryErrorCard({
  title = '数据加载失败',
  message,
  code,
  onRetry,
  retrying = false,
  actions,
}: QueryErrorCardProps) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">{title}</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button leftIcon={<Icon name="refresh" size={15} />} loading={retrying} onClick={onRetry}>
            重试
          </Button>
          {actions}
        </div>
      </div>
    </Card>
  );
}

export interface InlineErrorBannerProps {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}

/** 已有数据但刷新失败时的行内告警条。 */
export function InlineErrorBanner({ message, onRetry, retrying = false }: InlineErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon name="alert-circle" size={16} className="shrink-0" />
        <span className="break-words">{message}</span>
      </span>
      {onRetry ? (
        <Button variant="outline" size="sm" loading={retrying} onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  );
}
