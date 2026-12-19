'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, getReviewRatingMeta } from '@sylvie/shared';
import {
  Button,
  FormField,
  Icon,
  ImageUpload,
  Modal,
  Switch,
  Textarea,
  useToast,
} from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { uploadPortalImage } from '@/lib/upload';
import { formatSpecs } from './order-utils';

export type OrderItemDetailDto = ApiSchemas['OrderItemDetailDto'];

export interface ReviewCreateModalProps {
  open: boolean;
  orderNo: string;
  item: OrderItemDetailDto | null;
  onClose: () => void;
}

const RATINGS = [1, 2, 3, 4, 5] as const;

export function ReviewCreateModal({ open, orderNo, item, onClose }: ReviewCreateModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRating(5);
    setHoverRating(null);
    setContent('');
    setImages([]);
    setIsAnonymous(false);
    setSubmitting(false);
    setError(null);
  }, [open, item?.id]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!item) {
      setError('订单商品信息缺失，请刷新页面后重试');
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setError('请选择 1-5 星评分');
      return;
    }
    if (content.length > 500) {
      setError('评价内容不能超过 500 字');
      return;
    }
    if (images.length > 9) {
      setError('评价图片最多 9 张');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await apiCall(
        portalClient.POST('/api/portal/reviews', {
          body: {
            orderItemId: item.id,
            rating,
            content: content.trim(),
            images,
            isAnonymous,
          },
        }),
      );
      toast.success(result.message || '评价成功');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.order(orderNo) }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
      onClose();
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const activeRating = hoverRating ?? rating;
  const activeRatingMeta = getReviewRatingMeta(activeRating);
  const specText = item ? formatSpecs(item.specValues) || item.skuName : '';

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="评价商品"
      description={orderNo ? `订单号：${orderNo}` : undefined}
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button variant="outline" size="md" disabled={submitting} onClick={handleClose}>
            取消
          </Button>
          <Button
            size="md"
            loading={submitting}
            disabled={!item || submitting}
            onClick={() => void handleSubmit()}
          >
            提交评价
          </Button>
        </div>
      }
    >
      {item ? (
        <div className="space-y-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          ) : null}

          <div className="flex gap-3 rounded-xl border border-ink-200/80 bg-ink-50/60 p-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-100">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.productName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-ink-300">
                  <Icon name="package" size={24} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900">
                {item.productName}
              </p>
              {specText ? <p className="mt-1 text-xs text-ink-500">{specText}</p> : null}
              <p className="mt-1 text-xs text-ink-400">购买数量：{item.quantity} 件</p>
            </div>
          </div>

          <FormField label="商品评分" required>
            <div
              className="flex flex-wrap items-center gap-1"
              role="radiogroup"
              aria-label="商品评分"
            >
              {RATINGS.map((star) => {
                const active = star <= activeRating;
                return (
                  <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={rating === star}
                    aria-label={`${star} 星：${getReviewRatingMeta(star).label}`}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    onFocus={() => setHoverRating(star)}
                    onBlur={() => setHoverRating(null)}
                    onClick={() => setRating(star)}
                    className="rounded-lg p-1 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    <Icon
                      name="star"
                      size={30}
                      strokeWidth={1.7}
                      className={cn(
                        'transition-colors',
                        active ? 'fill-brand-500 text-brand-500' : 'text-ink-300',
                      )}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-sm font-semibold text-brand-600">
                {activeRatingMeta.label}
              </span>
            </div>
          </FormField>

          <FormField
            label="评价内容"
            hint={`选填，分享你的使用体验（最多 500 字，${content.length}/500）`}
            error={content.length > 500 ? '评价内容不能超过 500 字' : undefined}
            htmlFor="review-content"
          >
            <Textarea
              id="review-content"
              value={content}
              maxLength={500}
              rows={4}
              placeholder="商品做工、使用感受、物流体验如何？写下你的真实评价吧～"
              invalid={content.length > 500}
              onChange={(event) => setContent(event.target.value)}
            />
          </FormField>

          <FormField
            label="评价晒图"
            hint="选填，最多上传 9 张图片，单张不超过 5MB"
            error={images.length > 9 ? '评价图片最多 9 张' : undefined}
          >
            <ImageUpload
              value={images}
              onChange={setImages}
              upload={(file) => uploadPortalImage(file, 'review')}
              max={9}
              onError={(uploadError) => toast.error(getErrorMessage(uploadError))}
              tip="支持 JPG/PNG/WebP，单张不超过 5MB"
            />
          </FormField>

          <div className="rounded-xl border border-ink-200 bg-ink-50/60 px-4 py-3">
            <Switch
              checked={isAnonymous}
              onCheckedChange={setIsAnonymous}
              label="匿名评价"
              description="开启后将隐藏你的昵称与头像，以「匿名用户」展示。"
              disabled={submitting}
            />
          </div>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-ink-500">订单商品信息不存在，请刷新后重试。</p>
      )}
    </Modal>
  );
}

export default ReviewCreateModal;
