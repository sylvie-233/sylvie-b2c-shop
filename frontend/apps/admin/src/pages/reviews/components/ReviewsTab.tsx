import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  SearchInput,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import type { components } from '@sylvie/api-client';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import {
  REVIEW_AUDIT_STATUS,
  ReviewErrorCard,
  ReviewInlineError,
  StarRating,
  formatReviewTime,
} from './review-shared';
import {
  ReviewHideModal,
  ReviewRejectModal,
  ReviewReplyModal,
} from './ReviewActionModals';
import { ReviewDetailDrawer } from './ReviewDetailDrawer';

type AdminReviewDto = components['schemas']['AdminReviewDto'];

interface ReviewFilters {
  productId: string;
  rating: string;
  hasImage: string;
  isShow: string;
  auditStatus: string;
  keyword: string;
}

const EMPTY_FILTERS: ReviewFilters = {
  productId: '',
  rating: '',
  hasImage: '',
  isShow: '',
  auditStatus: '',
  keyword: '',
};

const EMPTY_ROWS: AdminReviewDto[] = [];
const PAGE_SIZE_OPTIONS = [10, 20, 50];

function filtersEqual(a: ReviewFilters, b: ReviewFilters): boolean {
  return (
    a.productId === b.productId &&
    a.rating === b.rating &&
    a.hasImage === b.hasImage &&
    a.isShow === b.isShow &&
    a.auditStatus === b.auditStatus &&
    a.keyword === b.keyword
  );
}

/** 评价管理页签：筛选、分页列表、详情抽屉、隐藏/恢复、审核通过/驳回与回复。 */
export function ReviewsTab() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('review:manage');

  const [draft, setDraft] = useState<ReviewFilters>({ ...EMPTY_FILTERS });
  const [applied, setApplied] = useState<ReviewFilters>({ ...EMPTY_FILTERS });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [detailReview, setDetailReview] = useState<AdminReviewDto | null>(null);
  const [replyTarget, setReplyTarget] = useState<AdminReviewDto | null>(null);
  const [hideTarget, setHideTarget] = useState<AdminReviewDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminReviewDto | null>(null);
  const [busyAction, setBusyAction] = useState<{
    id: number;
    kind: 'approve' | 'restore';
  } | null>(null);

  const reviewQuery = useQuery({
    queryKey: ['admin', 'reviews', 'list', applied, page, size],
    queryFn: () => {
      const query: {
        productId?: number;
        rating?: number;
        hasImage?: boolean;
        isShow?: boolean;
        auditStatus?: number;
        keyword?: string;
        page: number;
        size: number;
      } = { page, size };
      if (applied.productId) query.productId = Number(applied.productId);
      if (applied.rating) query.rating = Number(applied.rating);
      if (applied.hasImage === 'true') query.hasImage = true;
      else if (applied.hasImage === 'false') query.hasImage = false;
      if (applied.isShow === 'true') query.isShow = true;
      else if (applied.isShow === 'false') query.isShow = false;
      if (applied.auditStatus !== '') query.auditStatus = Number(applied.auditStatus);
      if (applied.keyword) query.keyword = applied.keyword;
      return apiCall(adminClient.GET('/api/admin/reviews', { params: { query } }));
    },
    retry: 1,
  });

  const data = reviewQuery.data;
  const rows = data?.list ?? EMPTY_ROWS;
  const total = data?.total ?? 0;
  const filterActive = !filtersEqual(applied, EMPTY_FILTERS);

  useEffect(() => {
    if (!data) return;
    if (data.list.length === 0 && page > 1) {
      const maxPage = Math.max(1, Math.ceil(data.total / size));
      if (page > maxPage) setPage(maxPage);
    }
  }, [data, page, size]);

  const handleSearch = () => {
    const productText = draft.productId.trim();
    let productId = '';
    if (productText) {
      if (!/^\d+$/.test(productText) || Number(productText) <= 0) {
        toast.error('商品 ID 需为正整数');
        return;
      }
      productId = String(Number(productText));
    }
    const keyword = draft.keyword.trim();
    if (keyword.length > 50) {
      toast.error('关键词长度不能超过 50 个字符');
      return;
    }
    const next: ReviewFilters = {
      productId,
      rating: draft.rating,
      hasImage: draft.hasImage,
      isShow: draft.isShow,
      auditStatus: draft.auditStatus,
      keyword,
    };
    if (filtersEqual(next, applied)) {
      if (page !== 1) setPage(1);
      else void reviewQuery.refetch();
      return;
    }
    setDraft(next);
    setApplied(next);
    setPage(1);
  };

  const handleReset = () => {
    setDraft({ ...EMPTY_FILTERS });
    if (filtersEqual(applied, EMPTY_FILTERS) && page === 1) {
      void reviewQuery.refetch();
      return;
    }
    setApplied({ ...EMPTY_FILTERS });
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await reviewQuery.refetch();
    if (result.isSuccess) toast.success('评价列表已刷新');
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
  };

  const applyUpdated = (updated: AdminReviewDto) => {
    setDetailReview((prev) => (prev && prev.id === updated.id ? updated : prev));
    void queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
  };

  const handleApprove = async (row: AdminReviewDto) => {
    if (busyAction) return;
    setBusyAction({ id: row.id, kind: 'approve' });
    try {
      const updated = await apiCall(
        adminClient.PUT('/api/admin/reviews/{id}/audit', {
          params: { path: { id: row.id } },
          body: { auditStatus: 0 },
        }),
      );
      toast.success('评价已审核通过并展示');
      applyUpdated(updated);
    } catch (error) {
      toast.error(getErrorMessage(error, '审核通过失败，请稍后重试'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async (row: AdminReviewDto) => {
    if (busyAction) return;
    setBusyAction({ id: row.id, kind: 'restore' });
    try {
      const updated = await apiCall(
        adminClient.PUT('/api/admin/reviews/{id}/hide', {
          params: { path: { id: row.id } },
          body: { hidden: false },
        }),
      );
      toast.success('评价已恢复展示');
      applyUpdated(updated);
    } catch (error) {
      toast.error(getErrorMessage(error, '恢复展示失败，请稍后重试'));
    } finally {
      setBusyAction(null);
    }
  };

  const columns: DataTableColumn<AdminReviewDto>[] = [
    {
      key: 'product',
      title: '商品',
      width: 140,
      render: (row) => (
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-medium text-ink-900" title={row.productName}>
            {row.productName || '—'}
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs text-ink-500" title={row.skuName}>
            {row.skuName || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'user',
      title: '用户',
      width: 96,
      render: (row) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1">
            <span className="truncate text-sm text-ink-800" title={row.userNickname}>
              {row.userNickname || '—'}
            </span>
            {row.isAnonymous ? (
              <Tag tone="neutral" size="sm">
                匿名
              </Tag>
            ) : null}
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">#{row.id}</p>
        </div>
      ),
    },
    {
      key: 'rating',
      title: '评分',
      width: 104,
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <StarRating rating={row.rating} size={13} />
          <span className="text-[11px] text-ink-500">{row.rating} 星</span>
        </div>
      ),
    },
    {
      key: 'content',
      title: '内容摘要',
      width: 174,
      render: (row) => (
        <div className="min-w-0">
          {row.content ? (
            <p
              className="line-clamp-2 text-xs leading-5 break-words text-ink-700"
              title={row.content}
            >
              {row.content}
            </p>
          ) : (
            <p className="text-xs text-ink-400">（无文字内容）</p>
          )}
          {row.appendContent ? (
            <Tag tone="brand" size="sm" className="mt-1">
              有追评
            </Tag>
          ) : null}
        </div>
      ),
    },
    {
      key: 'images',
      title: '图片数',
      width: 76,
      align: 'center',
      render: (row) => {
        const totalImages = row.images.length + row.appendImages.length;
        if (totalImages === 0) return <span className="text-ink-400">—</span>;
        return (
          <span
            className="inline-flex items-center gap-1 text-sm text-ink-700 tabular-nums"
            title={`评价图 ${row.images.length} 张${row.appendImages.length > 0 ? `，追评图 ${row.appendImages.length} 张` : ''}`}
          >
            <Icon name="image" size={14} className="text-ink-400" />
            {row.images.length}
            {row.appendImages.length > 0 ? (
              <span className="text-[11px] text-ink-400">+{row.appendImages.length}</span>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'status',
      title: '展示 / 审核状态',
      width: 150,
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <div className="flex flex-wrap gap-1">
            <StatusBadge map={REVIEW_AUDIT_STATUS} value={row.auditStatus} size="sm" />
            <StatusBadge
              label={row.isShow ? '展示中' : '已隐藏'}
              tone={row.isShow ? 'success' : 'neutral'}
              size="sm"
            />
          </div>
          {row.hideReason && (!row.isShow || row.auditStatus === 2) ? (
            <span
              className="line-clamp-1 max-w-[118px] text-[11px] text-ink-400"
              title={row.hideReason}
            >
              原因：{row.hideReason}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'likeCount',
      title: '点赞',
      width: 64,
      align: 'right',
      render: (row) => (
        <span className="text-sm text-ink-700 tabular-nums">{row.likeCount}</span>
      ),
    },
    {
      key: 'createdAt',
      title: '评价时间',
      width: 132,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-500">
          {formatReviewTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 196,
      render: (row) => {
        const rowBusy = busyAction?.id === row.id;
        const approving = busyAction?.id === row.id && busyAction.kind === 'approve';
        const restoring = busyAction?.id === row.id && busyAction.kind === 'restore';
        return (
          <div className="flex flex-wrap items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              leftIcon={<Icon name="eye" size={13} />}
              onClick={() => setDetailReview(row)}
            >
              详情
            </Button>
            {canManage ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  leftIcon={<Icon name="message-square" size={13} />}
                  disabled={rowBusy}
                  onClick={() => setReplyTarget(row)}
                >
                  {row.merchantReply ? '改回复' : '回复'}
                </Button>
                {row.isShow ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-warning-700 hover:bg-warning-50 hover:text-warning-700"
                    leftIcon={<Icon name="eye-off" size={13} />}
                    disabled={rowBusy}
                    onClick={() => setHideTarget(row)}
                  >
                    隐藏
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-success-700 hover:bg-success-50 hover:text-success-700"
                    leftIcon={<Icon name="eye" size={13} />}
                    loading={restoring}
                    disabled={rowBusy && !restoring}
                    onClick={() => void handleRestore(row)}
                  >
                    恢复
                  </Button>
                )}
                {row.auditStatus !== 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-success-700 hover:bg-success-50 hover:text-success-700"
                    leftIcon={<Icon name="check" size={13} />}
                    loading={approving}
                    disabled={rowBusy && !approving}
                    onClick={() => void handleApprove(row)}
                  >
                    通过
                  </Button>
                ) : null}
                {row.auditStatus !== 2 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                    leftIcon={<Icon name="x" size={13} />}
                    disabled={rowBusy}
                    onClick={() => setRejectTarget(row)}
                  >
                    驳回
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  const emptyState = (
    <Empty
      size="sm"
      icon="star"
      title={filterActive ? '未找到匹配的评价' : '暂无评价'}
      description={
        filterActive
          ? '换个筛选条件或重置后再试'
          : '会员完成订单并发表评价后，会在这里显示'
      }
      action={
        filterActive ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icon name="rotate-ccw" size={14} />}
            onClick={handleReset}
          >
            清空筛选
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="space-y-4">
      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={reviewQuery.isFetching}>
        <FormField label="商品 ID" htmlFor="review-filter-product">
          <Input
            id="review-filter-product"
            value={draft.productId}
            inputMode="numeric"
            placeholder="输入商品 ID"
            onChange={(event) => setDraft((prev) => ({ ...prev, productId: event.target.value }))}
          />
        </FormField>
        <FormField label="评分" htmlFor="review-filter-rating">
          <Select
            id="review-filter-rating"
            value={draft.rating}
            options={[
              { value: '', label: '全部评分' },
              { value: '5', label: '5 星' },
              { value: '4', label: '4 星' },
              { value: '3', label: '3 星' },
              { value: '2', label: '2 星' },
              { value: '1', label: '1 星' },
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, rating: event.target.value }))}
          />
        </FormField>
        <FormField label="是否有图" htmlFor="review-filter-has-image">
          <Select
            id="review-filter-has-image"
            value={draft.hasImage}
            options={[
              { value: '', label: '全部' },
              { value: 'true', label: '有图' },
              { value: 'false', label: '无图' },
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, hasImage: event.target.value }))}
          />
        </FormField>
        <FormField label="展示状态" htmlFor="review-filter-show">
          <Select
            id="review-filter-show"
            value={draft.isShow}
            options={[
              { value: '', label: '全部' },
              { value: 'true', label: '展示中' },
              { value: 'false', label: '已隐藏' },
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, isShow: event.target.value }))}
          />
        </FormField>
        <FormField label="审核状态" htmlFor="review-filter-audit">
          <Select
            id="review-filter-audit"
            value={draft.auditStatus}
            options={[
              { value: '', label: '全部' },
              { value: '0', label: '审核通过' },
              { value: '1', label: '待审核' },
              { value: '2', label: '已驳回' },
            ]}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, auditStatus: event.target.value }))
            }
          />
        </FormField>
        <FormField label="关键词" htmlFor="review-filter-keyword">
          <SearchInput
            id="review-filter-keyword"
            value={draft.keyword}
            placeholder="商品名 / 内容 / 昵称 / 订单号"
            maxLength={50}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            onSearch={handleSearch}
          />
        </FormField>
      </FilterBar>

      {reviewQuery.isError && !data ? (
        <ReviewErrorCard
          title="评价列表加载失败"
          message={getErrorMessage(reviewQuery.error, '无法获取评价列表，请稍后重试')}
          code={getApiErrorCode(reviewQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={reviewQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {reviewQuery.isError ? (
            <ReviewInlineError
              message={`刷新失败：${getErrorMessage(reviewQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={reviewQuery.isFetching}
            />
          ) : null}
          <DataTable
            columns={columns}
            data={rows}
            loading={reviewQuery.isLoading}
            rowKey="id"
            minWidth={1128}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin-reviews-columns"
            title={data ? `共 ${total.toLocaleString('zh-CN')} 条评价` : '评价列表'}
            empty={emptyState}
            pagination={
              data && data.total > 0
                ? {
                    page,
                    size,
                    total: data.total,
                    onChange: handlePageChange,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                  }
                : undefined
            }
          />
        </div>
      )}

      <ReviewDetailDrawer
        review={detailReview}
        canManage={canManage}
        onClose={() => setDetailReview(null)}
        onReply={(review) => setReplyTarget(review)}
      />

      {replyTarget ? (
        <ReviewReplyModal
          review={replyTarget}
          onClose={() => setReplyTarget(null)}
          onSuccess={(updated) => {
            setReplyTarget(null);
            applyUpdated(updated);
          }}
        />
      ) : null}

      {hideTarget ? (
        <ReviewHideModal
          review={hideTarget}
          onClose={() => setHideTarget(null)}
          onSuccess={(updated) => {
            setHideTarget(null);
            applyUpdated(updated);
          }}
        />
      ) : null}

      {rejectTarget ? (
        <ReviewRejectModal
          review={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onSuccess={(updated) => {
            setRejectTarget(null);
            applyUpdated(updated);
          }}
        />
      ) : null}
    </div>
  );
}

export default ReviewsTab;
