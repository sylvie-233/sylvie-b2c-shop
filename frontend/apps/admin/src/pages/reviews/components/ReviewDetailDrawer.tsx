import type { ReactNode } from 'react';
import { Button, Drawer, Icon, StatusBadge, Tag } from '@sylvie/ui';
import type { components } from '@sylvie/api-client';
import {
  REVIEW_AUDIT_STATUS,
  StarRating,
  formatReviewTime,
} from './review-shared';

type AdminReviewDto = components['schemas']['AdminReviewDto'];

export interface ReviewDetailDrawerProps {
  review: AdminReviewDto | null;
  canManage: boolean;
  onClose: () => void;
  onReply: (review: AdminReviewDto) => void;
}

function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-ink-900">{children}</h3>
      {extra ? <span className="text-xs text-ink-400">{extra}</span> : null}
    </div>
  );
}

function ImageGrid({ images, alt }: { images: string[]; alt: string }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {images.map((url, index) => (
        <a
          key={`${url}-${index}`}
          href={url}
          target="_blank"
          rel="noreferrer"
          title="点击查看原图"
          className="group relative block aspect-square overflow-hidden rounded-xl border border-ink-100 bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <img
            src={url}
            alt={`${alt} ${index + 1}`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        </a>
      ))}
    </div>
  );
}

/** 评价详情抽屉：完整内容、图片、追评、商家回复与隐藏/驳回原因。 */
export function ReviewDetailDrawer({
  review,
  canManage,
  onClose,
  onReply,
}: ReviewDetailDrawerProps) {
  if (!review) return null;

  const hiddenOrRejected = !review.isShow || review.auditStatus === 2;

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      title={`评价详情 #${review.id}`}
      description={`商品：${review.productName || '—'}`}
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose}>
            关闭
          </Button>
          {canManage ? (
            <Button
              size="md"
              leftIcon={<Icon name="message-square" size={15} />}
              onClick={() => onReply(review)}
            >
              {review.merchantReply ? '修改回复' : '回复评价'}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-ink-900">
                {review.userNickname || '—'}
              </span>
              {review.isAnonymous ? (
                <Tag tone="neutral" size="sm">
                  匿名评价
                </Tag>
              ) : null}
              <StarRating rating={review.rating} showText />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge map={REVIEW_AUDIT_STATUS} value={review.auditStatus} size="sm" />
              <StatusBadge
                label={review.isShow ? '展示中' : '已隐藏'}
                tone={review.isShow ? 'success' : 'neutral'}
                size="sm"
              />
            </div>
          </div>

          <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-ink-400">订单号</dt>
              <dd className="min-w-0 font-mono break-all text-ink-700">
                {review.orderNo || '—'}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-ink-400">规格</dt>
              <dd className="min-w-0 break-words text-ink-700">{review.skuName || '—'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-ink-400">评价时间</dt>
              <dd className="text-ink-700">{formatReviewTime(review.createdAt)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-ink-400">点赞数</dt>
              <dd className="text-ink-700 tabular-nums">{review.likeCount}</dd>
            </div>
          </dl>

          {hiddenOrRejected && review.hideReason ? (
            <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-700">
              <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
              <span className="break-words">
                隐藏/驳回原因：{review.hideReason}
              </span>
            </div>
          ) : null}
        </div>

        <section>
          <SectionTitle>评价内容</SectionTitle>
          {review.content ? (
            <p className="rounded-xl border border-ink-100 bg-surface px-3.5 py-3 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
              {review.content}
            </p>
          ) : (
            <p className="rounded-xl border border-dashed border-ink-200 px-3.5 py-3 text-xs text-ink-400">
              用户未填写文字内容，仅提交了评分
            </p>
          )}
        </section>

        <section>
          <SectionTitle extra={`${review.images.length} 张`}>评价图片</SectionTitle>
          {review.images.length > 0 ? (
            <ImageGrid images={review.images} alt="评价图片" />
          ) : (
            <p className="text-xs text-ink-400">未上传评价图片</p>
          )}
        </section>

        <section>
          <SectionTitle
            extra={
              review.appendAt ? `追评于 ${formatReviewTime(review.appendAt)}` : undefined
            }
          >
            追评
          </SectionTitle>
          {review.appendContent || review.appendImages.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-3">
              {review.appendContent ? (
                <p className="text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
                  {review.appendContent}
                </p>
              ) : null}
              {review.appendImages.length > 0 ? (
                <ImageGrid images={review.appendImages} alt="追评图片" />
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-ink-400">暂无追评</p>
          )}
        </section>

        <section>
          <SectionTitle
            extra={
              review.repliedAt ? `回复于 ${formatReviewTime(review.repliedAt)}` : undefined
            }
          >
            商家回复
          </SectionTitle>
          {review.merchantReply ? (
            <div className="rounded-xl border border-info-200 bg-info-50/60 px-3.5 py-3">
              <p className="text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
                {review.merchantReply}
              </p>
            </div>
          ) : (
            <p className="text-xs text-ink-400">暂无商家回复</p>
          )}
        </section>
      </div>
    </Drawer>
  );
}

export default ReviewDetailDrawer;
