'use client';

import { cn, formatDateTime, getReviewRatingMeta } from '@sylvie/shared';
import { Icon, Spinner, Tag } from '@sylvie/ui';
import type { ReviewItem } from './types';

export interface ReviewCardProps {
  review: ReviewItem;
  onLike: (review: ReviewItem) => void;
  liking: boolean;
  /** 登录用户才显示追评入口（是否本人由后端校验） */
  canAppend: boolean;
  onAppend: (review: ReviewItem) => void;
  onPreview: (images: string[], index: number) => void;
}

function ReviewImageGrid({
  images,
  onPreview,
}: {
  images: string[];
  onPreview: (images: string[], index: number) => void;
}) {
  if (images.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {images.map((url, index) => (
        <button
          key={`${url}-${index}`}
          type="button"
          aria-label={`查看第 ${index + 1} 张评价图片`}
          onClick={() => onPreview(images, index)}
          className="group relative h-20 w-20 overflow-hidden rounded-xl border border-ink-200 bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none sm:h-24 sm:w-24"
        >
          <img
            src={url}
            alt={`评价图片 ${index + 1}`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </button>
      ))}
    </div>
  );
}

/**
 * 单条商品评价卡片：头像/昵称/星级/时间/SKU、正文、图片预览、追评、商家回复、点赞与追评入口。
 */
export function ReviewCard({
  review,
  onLike,
  liking,
  canAppend,
  onAppend,
  onPreview,
}: ReviewCardProps) {
  const ratingMeta = getReviewRatingMeta(review.rating);
  const hasAppend = Boolean(
    review.appendContent || (review.appendImages && review.appendImages.length > 0),
  );
  const avatarFallback = review.isAnonymous ? '匿' : review.userNickname.slice(0, 1) || '用';

  return (
    <article className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {review.userAvatar ? (
            <img
              src={review.userAvatar}
              alt={`${review.userNickname} 的头像`}
              loading="lazy"
              className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-surface shadow-xs"
            />
          ) : (
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-600 ring-1 ring-brand-100">
              {avatarFallback}
            </span>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="truncate text-sm font-medium text-ink-900">
                {review.userNickname}
              </span>
              {review.isAnonymous ? (
                <Tag size="sm" tone="neutral">
                  匿名
                </Tag>
              ) : null}
              <span
                className="inline-flex items-center gap-0.5"
                aria-label={`评分 ${review.rating} 星`}
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <Icon
                    key={star}
                    name="star"
                    size={13}
                    strokeWidth={1.4}
                    fill={star <= review.rating ? 'currentColor' : 'none'}
                    className={star <= review.rating ? 'text-warning-500' : 'text-ink-300'}
                  />
                ))}
              </span>
              <span className="text-xs text-ink-500">{ratingMeta.label}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-400">
              <span>{formatDateTime(review.createdAt)}</span>
              {review.skuName ? (
                <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[11px] text-ink-500">
                  {review.skuName}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {review.content ? (
        <p className="mt-3 text-sm leading-6 break-words whitespace-pre-wrap text-ink-800">
          {review.content}
        </p>
      ) : null}

      {review.images?.length ? (
        <ReviewImageGrid images={review.images} onPreview={onPreview} />
      ) : null}

      {hasAppend ? (
        <div className="mt-3 rounded-xl bg-ink-50 p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Tag tone="brand" size="sm" variant="soft">
              追评
            </Tag>
            {review.appendAt ? (
              <span className="text-ink-400">{formatDateTime(review.appendAt)}</span>
            ) : null}
          </div>
          {review.appendContent ? (
            <p className="mt-2 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
              {review.appendContent}
            </p>
          ) : null}
          {review.appendImages?.length ? (
            <ReviewImageGrid images={review.appendImages} onPreview={onPreview} />
          ) : null}
        </div>
      ) : null}

      {review.merchantReply ? (
        <div className="mt-3 rounded-xl border-l-2 border-brand-400 bg-brand-50/70 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-brand-700">
            <Icon name="headset" size={14} />
            商家回复
            {review.repliedAt ? (
              <span className="font-normal text-ink-400">{formatDateTime(review.repliedAt)}</span>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
            {review.merchantReply}
          </p>
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink-100 pt-3">
        <button
          type="button"
          onClick={() => onLike(review)}
          disabled={liking}
          aria-pressed={review.liked}
          aria-busy={liking || undefined}
          aria-label={review.liked ? '取消点赞' : '点赞'}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:cursor-progress disabled:opacity-60',
            review.liked
              ? 'border-brand-200 bg-brand-50 text-brand-600'
              : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300 hover:text-ink-900',
          )}
        >
          {liking ? (
            <Spinner size="xs" />
          ) : (
            <Icon name="heart" size={14} fill={review.liked ? 'currentColor' : 'none'} />
          )}
          {review.liked ? '已赞' : '赞'}
          {review.likeCount > 0 ? <span className="tabular-nums">{review.likeCount}</span> : null}
        </button>

        {canAppend && !hasAppend ? (
          <button
            type="button"
            onClick={() => onAppend(review)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink-200 bg-surface px-3 text-xs font-medium text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="edit" size={13} />
            追评
          </button>
        ) : null}
      </div>
    </article>
  );
}

export default ReviewCard;
