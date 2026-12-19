import { Button, Card, Icon } from '@sylvie/ui';
import {
  REVIEW_RATING,
  formatDateTime,
  type ReviewRating,
  type StatusMeta,
} from '@sylvie/shared';

/** 评价 / 问答审核状态：0 通过；1 待审核；2 驳回 */
export const REVIEW_AUDIT_STATUS: Record<number, StatusMeta> = {
  0: { label: '审核通过', tone: 'success', color: '#059669' },
  1: { label: '待审核', tone: 'warning', color: '#d97706' },
  2: { label: '已驳回', tone: 'danger', color: '#dc2626' },
};

/** 问答显示状态：0 隐藏；1 显示 */
export const QUESTION_DISPLAY_STATUS: Record<number, StatusMeta> = {
  0: { label: '已隐藏', tone: 'neutral', color: '#78716c' },
  1: { label: '显示中', tone: 'success', color: '#059669' },
};

/** 敏感词状态：0 启用；1 停用 */
export const WORD_STATUS: Record<number, StatusMeta> = {
  0: { label: '启用', tone: 'success', color: '#059669' },
  1: { label: '停用', tone: 'neutral', color: '#78716c' },
};

export function formatReviewTime(value: string | null | undefined): string {
  return formatDateTime(value) || '—';
}

export interface StarRatingProps {
  rating: number;
  size?: number;
  showText?: boolean;
}

/** 星级展示：1–5 星图标 + 可选评分文案（文案取自 @sylvie/shared 的 REVIEW_RATING）。 */
export function StarRating({ rating, size = 14, showText = false }: StarRatingProps) {
  const safe = Math.max(0, Math.min(5, Math.round(rating)));
  const meta = REVIEW_RATING[safe as ReviewRating];
  return (
    <span
      className="inline-flex items-center gap-0.5 align-middle"
      title={meta ? `${safe} 星 · ${meta.label}` : `${safe} 星`}
      aria-label={`评分 ${safe} 星`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon
          key={star}
          name="star"
          size={size}
          strokeWidth={1.6}
          className={star <= safe ? 'fill-warning-500 text-warning-500' : 'text-ink-300'}
        />
      ))}
      {showText ? (
        <span className="ml-1 text-xs text-ink-600">
          {safe} 星{meta ? ` · ${meta.label}` : ''}
        </span>
      ) : null}
    </span>
  );
}

export interface ReviewErrorCardProps {
  title?: string;
  message: string;
  code?: number;
  onRetry: () => void;
  retrying?: boolean;
}

/** 评价模块首次加载失败时的整块错误态。 */
export function ReviewErrorCard({
  title = '数据加载失败',
  message,
  code,
  onRetry,
  retrying = false,
}: ReviewErrorCardProps) {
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
        <Button
          className="mt-5"
          leftIcon={<Icon name="refresh" size={15} />}
          loading={retrying}
          onClick={onRetry}
        >
          重试
        </Button>
      </div>
    </Card>
  );
}

export interface ReviewInlineErrorProps {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}

/** 已有数据但刷新失败时的行内告警条。 */
export function ReviewInlineError({
  message,
  onRetry,
  retrying = false,
}: ReviewInlineErrorProps) {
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
