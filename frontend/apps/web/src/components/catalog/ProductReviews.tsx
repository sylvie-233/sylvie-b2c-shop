'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime } from '@sylvie/shared';
import {
  Button,
  Empty,
  FormField,
  Icon,
  ImageUpload,
  Modal,
  Pagination,
  Skeleton,
  Spinner,
  Tabs,
  Textarea,
  useToast,
  type TabItem,
} from '@sylvie/ui';
import { SectionTitle } from '@/components/common/SectionTitle';
import { getErrorMessage, portalClient } from '@/lib/api';
import { PORTAL_IMAGE_ACCEPT, PORTAL_IMAGE_MAX_SIZE_MB, uploadPortalImage } from '@/lib/upload';
import { useAuthStore } from '@/stores/auth';
import { CatalogErrorState } from './CatalogUi';
import { ImagePreviewModal } from './ImagePreviewModal';
import { ReviewCard } from './ReviewCard';
import type { ReviewItem, ReviewListData } from './types';

const REVIEW_PAGE_SIZE = 5;

type ReviewSort = 'newest' | 'imagesFirst';

interface ReviewQueryState {
  rating: number | null;
  hasImage: boolean;
  sort: ReviewSort;
  page: number;
}

function parseReviewQuery(params: URLSearchParams): ReviewQueryState {
  const hasImage = params.get('reviewHasImage') === '1';
  const ratingRaw = Number(params.get('reviewRating'));
  const rating =
    !hasImage && Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? ratingRaw : null;
  const sort: ReviewSort = params.get('reviewSort') === 'imagesFirst' ? 'imagesFirst' : 'newest';
  const pageRaw = Number(params.get('reviewPage'));
  const page = Number.isSafeInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  return { rating, hasImage, sort, page };
}

function formatGoodRate(raw: string): string {
  const value = (raw ?? '').trim();
  if (!value) return '0%';
  const normalized = value.includes('.') ? value.replace(/\.?0+$/, '') : value;
  return `${normalized || '0'}%`;
}

export interface ProductReviewsProps {
  productId: number;
}

/**
 * 商品评价区：
 * - 评价汇总（好评率、评价数、星级分布）+ 全部/有图/评分筛选 + 排序 + 分页（同步 URL）；
 * - ReviewCard 展示图文/追评/商家回复/点赞/追评入口；
 * - 追评弹窗支持文字（≤500）与图片上传（≤9 张，预签名直传）。
 */
export function ProductReviews({ productId }: ProductReviewsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();
  const queryClient = useQueryClient();

  const hydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const loggedIn = Boolean(accessToken);

  const searchKey = searchParams.toString();
  const search = searchKey;
  const queryState = useMemo(() => parseReviewQuery(new URLSearchParams(searchKey)), [searchKey]);

  const queryParams = useMemo(
    () => ({
      rating: queryState.rating ?? undefined,
      hasImage: queryState.hasImage ? true : undefined,
      sort: queryState.sort,
      page: queryState.page,
      size: REVIEW_PAGE_SIZE,
    }),
    [queryState],
  );

  const reviewsQuery = useQuery({
    queryKey: ['product', productId, 'reviews', queryParams],
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/products/{id}/reviews', {
          params: { path: { id: productId }, query: queryParams },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const navigate = useCallback(
    (patch: {
      rating?: number | null;
      hasImage?: boolean | null;
      sort?: ReviewSort | null;
      page?: number;
    }) => {
      const next = new URLSearchParams(searchParams.toString());
      if (patch.rating !== undefined) {
        if (patch.rating !== null) next.set('reviewRating', String(patch.rating));
        else next.delete('reviewRating');
      }
      if (patch.hasImage !== undefined) {
        if (patch.hasImage) next.set('reviewHasImage', '1');
        else next.delete('reviewHasImage');
      }
      if (patch.sort !== undefined) {
        if (patch.sort && patch.sort !== 'newest') next.set('reviewSort', patch.sort);
        else next.delete('reviewSort');
      }
      if (patch.page !== undefined) {
        if (patch.page > 1) next.set('reviewPage', String(patch.page));
        else next.delete('reviewPage');
      } else {
        // 筛选 / 排序变化时回到第一页
        next.delete('reviewPage');
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // 页码越界自动回落到最后一页
  useEffect(() => {
    if (!reviewsQuery.data || reviewsQuery.isPlaceholderData) return;
    const maxPage = Math.max(1, Math.ceil(reviewsQuery.data.page.total / REVIEW_PAGE_SIZE));
    if (queryState.page > maxPage) {
      navigate({ page: maxPage });
    }
  }, [reviewsQuery.data, reviewsQuery.isPlaceholderData, queryState.page, navigate]);

  const [preview, setPreview] = useState<{ images: string[]; index: number } | null>(null);

  const likeMutation = useMutation({
    mutationFn: (reviewId: number) =>
      apiCall(
        portalClient.POST('/api/portal/reviews/{id}/like', {
          params: { path: { id: reviewId } },
        }),
      ),
    onSuccess: (result, reviewId) => {
      queryClient.setQueriesData<ReviewListData>(
        { queryKey: ['product', productId, 'reviews'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            page: {
              ...old.page,
              list: old.page.list.map((item) =>
                item.id === reviewId
                  ? { ...item, liked: result.liked, likeCount: result.likeCount }
                  : item,
              ),
            },
          };
        },
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const requireLogin = (message: string) => {
    const target = `${pathname}${search ? `?${search}` : ''}`;
    toast.info(message);
    router.push(`/login?redirect=${encodeURIComponent(target)}`);
  };

  const handleLike = (review: ReviewItem) => {
    if (!hydrated || likeMutation.isPending) return;
    if (!loggedIn) {
      requireLogin('登录后即可点赞评价');
      return;
    }
    likeMutation.mutate(review.id);
  };

  // 追评弹窗
  const [appendTarget, setAppendTarget] = useState<ReviewItem | null>(null);
  const [appendContent, setAppendContent] = useState('');
  const [appendImages, setAppendImages] = useState<string[]>([]);
  const [appendTouched, setAppendTouched] = useState(false);
  const [appendError, setAppendError] = useState<string | null>(null);

  const appendContentError =
    appendContent.trim().length === 0
      ? '请填写追评内容'
      : appendContent.trim().length > 500
        ? '追评内容不能超过 500 字'
        : null;

  const handleOpenAppend = (review: ReviewItem) => {
    if (!hydrated) return;
    if (!loggedIn) {
      requireLogin('登录后即可追评');
      return;
    }
    setAppendTarget(review);
    setAppendContent('');
    setAppendImages([]);
    setAppendTouched(false);
    setAppendError(null);
  };

  const closeAppendModal = () => {
    if (appendMutation.isPending) return;
    setAppendTarget(null);
    setAppendContent('');
    setAppendImages([]);
    setAppendTouched(false);
    setAppendError(null);
  };

  const appendMutation = useMutation({
    mutationFn: (payload: { reviewId: number; content: string; images: string[] }) =>
      apiCall(
        portalClient.POST('/api/portal/reviews/{id}/append', {
          params: { path: { id: payload.reviewId } },
          body: { content: payload.content, images: payload.images },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueriesData<ReviewListData>(
        { queryKey: ['product', productId, 'reviews'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            page: {
              ...old.page,
              list: old.page.list.map((item) => (item.id === updated.id ? updated : item)),
            },
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: ['product', productId, 'reviews'] });
      toast.success('追评成功');
      setAppendTarget(null);
      setAppendContent('');
      setAppendImages([]);
      setAppendTouched(false);
      setAppendError(null);
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      setAppendError(message);
      toast.error(message);
    },
  });

  const handleAppendSubmit = () => {
    if (!appendTarget || appendMutation.isPending) return;
    setAppendTouched(true);
    if (appendContentError) return;
    setAppendError(null);
    appendMutation.mutate({
      reviewId: appendTarget.id,
      content: appendContent.trim(),
      images: appendImages,
    });
  };

  const handleUpload = useCallback((file: File) => uploadPortalImage(file, 'review'), []);

  const handlePageChange = (nextPage: number) => {
    navigate({ page: nextPage });
    window.requestAnimationFrame(() => {
      document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const summary = reviewsQuery.data?.summary;
  const reviews = reviewsQuery.data?.page.list ?? [];
  const total = reviewsQuery.data?.page.total ?? 0;
  const hasFilter = queryState.hasImage || queryState.rating !== null;
  const activeFilterValue = queryState.hasImage
    ? 'image'
    : queryState.rating
      ? String(queryState.rating)
      : 'all';

  const tabItems: TabItem[] = useMemo(() => {
    const countOf = (star: number) => summary?.ratingCounts?.[String(star)] ?? 0;
    return [
      { value: 'all', label: '全部' },
      {
        value: 'image',
        label: summary ? `有图 (${summary.withImageCount})` : '有图',
      },
      ...[5, 4, 3, 2, 1].map((star) => ({
        value: String(star),
        label: summary ? `${star}星 (${countOf(star)})` : `${star}星`,
      })),
    ];
  }, [summary]);

  const handleTabChange = (value: string) => {
    if (value === 'all') navigate({ rating: null, hasImage: null });
    else if (value === 'image') navigate({ rating: null, hasImage: true });
    else navigate({ rating: Number(value), hasImage: null });
  };

  return (
    <section
      id="reviews"
      aria-labelledby="product-reviews-title"
      className="mt-5 scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:mt-6 sm:p-6"
    >
      <SectionTitle
        id="product-reviews-title"
        title={
          <>
            商品评价
            {summary ? (
              <span className="ml-1 text-sm font-normal text-ink-500 sm:text-base">
                ({summary.reviewCount.toLocaleString('zh-CN')})
              </span>
            ) : null}
          </>
        }
        subtitle="真实用户评价，帮助你做出更好的购买决策"
      />

      {reviewsQuery.isPending ? (
        <>
          <div className="mt-4 grid gap-5 rounded-2xl bg-ink-50/80 p-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-5">
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-surface px-6 py-5 ring-1 ring-ink-100">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3 w-20" />
            </div>
            <div className="space-y-2.5">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Skeleton className="h-3 w-8" />
                  <Skeleton className="h-2 flex-1" />
                  <Skeleton className="h-3 w-8" />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {[0, 1].map((index) => (
              <Skeleton key={index} className="h-36 w-full" radius="xl" />
            ))}
          </div>
        </>
      ) : reviewsQuery.isError ? (
        <CatalogErrorState
          className="mt-4 border-0 shadow-none"
          title="评价加载失败"
          message={getErrorMessage(reviewsQuery.error)}
          onRetry={() => void reviewsQuery.refetch()}
          retrying={reviewsQuery.isFetching}
        />
      ) : summary ? (
        <>
          {/* 评价汇总 */}
          <div className="mt-4 grid gap-5 rounded-2xl bg-ink-50/80 p-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-5">
            <div className="flex flex-col items-center justify-center rounded-xl bg-surface px-6 py-5 text-center shadow-xs ring-1 ring-ink-100">
              <span className="text-3xl leading-none font-bold text-brand-600 tabular-nums">
                {formatGoodRate(summary.goodRate)}
              </span>
              <span className="mt-1.5 text-xs text-ink-500">好评率</span>
              <span className="mt-2 text-xs text-ink-400">
                共 {summary.reviewCount.toLocaleString('zh-CN')} 条评价
              </span>
            </div>
            <div className="min-w-0 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.ratingCounts?.[String(star)] ?? 0;
                const totalCount = summary.reviewCount ?? 0;
                const pct =
                  totalCount > 0 ? Math.min(100, Math.round((count / totalCount) * 100)) : 0;
                const active = queryState.rating === star && !queryState.hasImage;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-pressed={active}
                    aria-label={`筛选 ${star} 星评价，共 ${count} 条`}
                    onClick={() => navigate({ rating: active ? null : star, hasImage: null })}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-xs transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                      active && 'bg-surface ring-1 ring-brand-200',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-flex w-7 shrink-0 items-center gap-0.5 font-medium',
                        active ? 'text-brand-600' : 'text-ink-600',
                      )}
                    >
                      {star}
                      <Icon
                        name="star"
                        size={11}
                        strokeWidth={0.8}
                        fill="currentColor"
                        className="shrink-0 text-warning-500"
                      />
                    </span>
                    <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-ink-200">
                      <span
                        className="block h-full rounded-full bg-brand-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <span className="w-9 shrink-0 text-right tabular-nums text-ink-500">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 筛选 + 排序 */}
          <Tabs
            items={tabItems}
            value={activeFilterValue}
            onValueChange={handleTabChange}
            variant="line"
            size="md"
            className="mt-4"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs text-ink-500">
              {reviewsQuery.data ? (
                <>
                  共{' '}
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {total.toLocaleString('zh-CN')}
                  </span>{' '}
                  条评价
                </>
              ) : (
                '加载中…'
              )}
              {reviewsQuery.isFetching && reviewsQuery.data ? (
                <Spinner size="xs" className="text-brand-500" />
              ) : null}
            </span>
            <div
              className="flex items-center gap-1 rounded-xl bg-ink-100 p-1"
              role="group"
              aria-label="评价排序"
            >
              {(
                [
                  { value: 'newest', label: '最新' },
                  { value: 'imagesFirst', label: '有图优先' },
                ] as const
              ).map((item) => {
                const active = queryState.sort === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => navigate({ sort: item.value })}
                    className={cn(
                      'inline-flex h-7 items-center rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                      active
                        ? 'bg-surface text-ink-900 shadow-sm'
                        : 'text-ink-500 hover:text-ink-800',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 评价列表 */}
          {reviews.length === 0 ? (
            <Empty
              size="sm"
              icon={hasFilter ? 'search' : 'message-square'}
              title={hasFilter ? '没有符合条件的评价' : '还没有评价'}
              description={
                hasFilter ? '试试切换其他筛选条件，或查看全部评价' : '成为第一个分享使用体验的人吧'
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate({ rating: null, hasImage: null })}
                  >
                    查看全部评价
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul
              className={cn(
                'mt-4 space-y-3 transition-opacity',
                reviewsQuery.isFetching && 'opacity-60',
              )}
            >
              {reviews.map((review) => (
                <li key={review.id}>
                  <ReviewCard
                    review={review}
                    onLike={handleLike}
                    liking={likeMutation.isPending && likeMutation.variables === review.id}
                    canAppend={hydrated && loggedIn}
                    onAppend={handleOpenAppend}
                    onPreview={(images, index) => setPreview({ images, index })}
                  />
                </li>
              ))}
            </ul>
          )}

          {total > REVIEW_PAGE_SIZE ? (
            <div className="mt-4">
              <Pagination
                page={queryState.page}
                pageSize={REVIEW_PAGE_SIZE}
                total={total}
                onChange={handlePageChange}
              />
            </div>
          ) : null}
        </>
      ) : null}

      {/* 图片预览 */}
      <ImagePreviewModal
        images={preview?.images ?? []}
        index={preview?.index ?? null}
        onClose={() => setPreview(null)}
        onIndexChange={(index) => setPreview((prev) => (prev ? { ...prev, index } : prev))}
      />

      {/* 追评弹窗 */}
      <Modal
        open={appendTarget !== null}
        onClose={closeAppendModal}
        title="追评"
        description={
          appendTarget
            ? `评价人：${appendTarget.userNickname} · ${formatDateTime(appendTarget.createdAt)}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={closeAppendModal}
              disabled={appendMutation.isPending}
            >
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={appendMutation.isPending}
              onClick={handleAppendSubmit}
            >
              提交追评
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField
            label="追评内容"
            required
            error={(appendTouched && appendContentError) || appendError || undefined}
            hint={`${appendContent.trim().length}/500`}
          >
            <Textarea
              value={appendContent}
              onChange={(event) => {
                setAppendContent(event.target.value);
                setAppendError(null);
              }}
              onBlur={() => setAppendTouched(true)}
              rows={4}
              maxLength={500}
              invalid={Boolean((appendTouched && appendContentError) || appendError)}
              disabled={appendMutation.isPending}
              placeholder="分享使用一段时间后的感受，例如续航、性能、做工等"
            />
          </FormField>

          <FormField label="追评图片（选填）" hint="最多 9 张，单张不超过 5MB">
            <ImageUpload
              value={appendImages}
              onChange={setAppendImages}
              upload={handleUpload}
              max={9}
              accept={PORTAL_IMAGE_ACCEPT}
              maxSizeMB={PORTAL_IMAGE_MAX_SIZE_MB}
              disabled={appendMutation.isPending}
              onError={(error) => toast.error(getErrorMessage(error))}
              tip="支持 JPG/PNG/WebP/GIF，单张不超过 5MB，最多 9 张"
            />
          </FormField>
        </div>
      </Modal>
    </section>
  );
}

export default ProductReviews;
