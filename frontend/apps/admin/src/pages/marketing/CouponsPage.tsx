import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
  cn,
  useToast,
  type DataTableColumn,
  type IconName,
} from '@sylvie/ui';
import { formatDateTime, formatMoney, getCouponTypeMeta } from '@sylvie/shared';
import {
  adminClient,
  apiCall,
  getApiErrorCode,
  getErrorMessage,
} from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { CouponFormModal } from './components/CouponFormModal';
import { CouponGrantModal } from './components/CouponGrantModal';
import { CouponRecordsDrawer } from './components/CouponRecordsDrawer';
import {
  COUPON_SCOPE_FORM_OPTIONS,
  COUPON_STATUS,
  COUPON_STATUS_FILTER_OPTIONS,
  FormErrorAlert,
  MetaTag,
  QueryErrorCard,
  RefreshErrorBanner,
  formatCouponBenefit,
  isPositiveDecimal,
} from './components/shared';

type CouponAdminDto = components['schemas']['CouponAdminDto'];
type PageCouponAdminDto = components['schemas']['PageCouponAdminDto'];

interface CouponListQuery {
  keyword: string;
  status?: number;
  page: number;
  size: number;
}

async function fetchCoupons(params: CouponListQuery): Promise<PageCouponAdminDto> {
  return apiCall<PageCouponAdminDto>(
    adminClient.GET('/api/admin/coupons', {
      params: {
        query: {
          keyword: params.keyword || undefined,
          status: params.status,
          page: params.page,
          size: params.size,
        },
      },
    }),
  );
}

function RowActionButton({
  children,
  icon,
  onClick,
  danger = false,
  disabled = false,
  title,
}: {
  children: string;
  icon: IconName;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-40',
        danger
          ? 'text-danger-600 hover:bg-danger-50'
          : 'text-brand-600 hover:bg-brand-50',
      )}
    >
      <Icon name={icon} size={13} />
      {children}
    </button>
  );
}

/** 优惠券管理：列表筛选、新增/编辑、领取记录、定向发放与作废。 */
export default function CouponsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('coupon:manage');
  const canGrant = hasPerm('coupon:grant');

  const [draft, setDraft] = useState({ keyword: '', status: '' });
  const [query, setQuery] = useState<CouponListQuery>({
    keyword: '',
    status: undefined,
    page: 1,
    size: 10,
  });

  const listQuery = useQuery({
    queryKey: ['admin', 'coupons', query],
    queryFn: () => fetchCoupons(query),
    placeholderData: keepPreviousData,
  });

  const data = listQuery.data;

  useEffect(() => {
    if (!data) return;
    const totalPages = Math.max(1, Math.ceil(data.total / query.size));
    if (query.page > totalPages) {
      setQuery((prev) => ({ ...prev, page: totalPages }));
    }
  }, [data, query.page, query.size]);

  const [formTarget, setFormTarget] = useState<{ coupon: CouponAdminDto | null } | null>(null);
  const [recordsCoupon, setRecordsCoupon] = useState<CouponAdminDto | null>(null);
  const [grantCoupon, setGrantCoupon] = useState<CouponAdminDto | null>(null);

  const [invalidateTarget, setInvalidateTarget] = useState<CouponAdminDto | null>(null);
  const [invalidateReason, setInvalidateReason] = useState('');
  const [invalidateFieldError, setInvalidateFieldError] = useState<string | null>(null);
  const [invalidateError, setInvalidateError] = useState<string | null>(null);

  const handleSearch = () => {
    const keyword = draft.keyword.trim();
    const status = draft.status === '' ? undefined : Number(draft.status);
    if (keyword === query.keyword && status === query.status && query.page === 1) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword, status, page: 1 }));
  };

  const handleReset = () => {
    setDraft({ keyword: '', status: '' });
    if (query.keyword === '' && query.status === undefined && query.page === 1) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword: '', status: undefined, page: 1 }));
  };

  const openInvalidate = (coupon: CouponAdminDto) => {
    setInvalidateTarget(coupon);
    setInvalidateReason('');
    setInvalidateFieldError(null);
    setInvalidateError(null);
  };

  const closeInvalidate = () => {
    setInvalidateTarget(null);
    setInvalidateReason('');
    setInvalidateFieldError(null);
    setInvalidateError(null);
  };

  const handleInvalidateConfirm = async () => {
    if (!invalidateTarget) return;
    const reason = invalidateReason.trim();
    if (!reason) {
      setInvalidateFieldError('请填写作废原因');
      throw new Error('请填写作废原因');
    }
    setInvalidateFieldError(null);
    setInvalidateError(null);
    try {
      await apiCall(
        adminClient.POST('/api/admin/coupons/{id}/invalidate', {
          params: { path: { id: invalidateTarget.id } },
          body: { reason },
        }),
      );
      toast.success(`优惠券「${invalidateTarget.name}」已作废`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'coupon-records'] }),
      ]);
    } catch (error) {
      const message = getErrorMessage(error, '作废优惠券失败，请稍后重试');
      setInvalidateError(message);
      toast.error(message);
      throw error;
    }
  };

  const hasActiveFilter = query.keyword !== '' || query.status !== undefined;

  const columns: DataTableColumn<CouponAdminDto>[] = [
    {
      key: 'name',
      title: '券名 / 编号',
      width: 152,
      render: (row) => (
        <div className="min-w-0">
          <p
            className="max-w-[130px] truncate font-medium text-ink-900"
            title={row.description ? `${row.name} — ${row.description}` : row.name}
          >
            {row.name}
          </p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-ink-500" title={row.couponNo}>
            {row.couponNo}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      title: '类型',
      width: 84,
      render: (row) => <MetaTag meta={getCouponTypeMeta(row.type)} />,
    },
    {
      key: 'benefit',
      title: '面额 / 折扣',
      width: 98,
      render: (row) =>
        formatCouponBenefit(row.type, row.amount, row.discountRate, row.maxDiscountAmount),
    },
    {
      key: 'minAmount',
      title: '门槛',
      width: 84,
      align: 'right',
      className: 'whitespace-nowrap text-xs',
      render: (row) =>
        isPositiveDecimal(row.minAmount) ? (
          <span className="whitespace-nowrap text-ink-700">满 {formatMoney(row.minAmount)}</span>
        ) : (
          <span className="text-ink-400">无门槛</span>
        ),
    },
    {
      key: 'scope',
      title: '范围',
      width: 82,
      render: (row) => {
        const scopeLabel =
          row.scopeText ||
          COUPON_SCOPE_FORM_OPTIONS.find((item) => Number(item.value) === row.scopeType)?.label ||
          '—';
        const scopeTitle =
          row.scopeType === 0 ? scopeLabel : `${scopeLabel}（已选 ${row.scopeIds.length} 项）`;
        return (
          <span className="block truncate text-ink-700" title={scopeTitle}>
            {scopeLabel}
            {row.scopeType !== 0 ? (
              <span className="text-xs text-ink-400"> · {row.scopeIds.length}</span>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'validity',
      title: '有效期',
      width: 142,
      render: (row) => {
        const validityTitle = [
          row.validType === 0
            ? `有效期：${row.startAt ? formatDateTime(row.startAt) : '—'} ~ ${
                row.endAt ? formatDateTime(row.endAt) : '—'
              }`
            : `领取后 ${row.validDays} 天有效`,
          row.receiveStartAt || row.receiveEndAt
            ? `领取时间：${row.receiveStartAt ? formatDateTime(row.receiveStartAt) : '不限'} ~ ${
                row.receiveEndAt ? formatDateTime(row.receiveEndAt) : '不限'
              }`
            : '',
        ]
          .filter(Boolean)
          .join('\n');
        return (
          <div
            title={validityTitle}
            className="flex flex-col gap-0.5 text-xs leading-5 whitespace-nowrap text-ink-600"
          >
            {row.validType === 0 ? (
              <>
                <span>{row.startAt ? formatDateTime(row.startAt) : '—'}</span>
                <span className="text-ink-400">
                  至 {row.endAt ? formatDateTime(row.endAt) : '—'}
                </span>
              </>
            ) : (
              <span className="text-ink-700">领取后 {row.validDays} 天有效</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'received',
      title: '已领/总量',
      width: 86,
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (
        <span className="whitespace-nowrap text-ink-600">
          <span className="font-medium text-ink-900">{row.receivedCount}</span> /{' '}
          {row.totalCount === 0 ? '不限' : row.totalCount}
        </span>
      ),
    },
    {
      key: 'used',
      title: '已用',
      width: 52,
      align: 'right',
      className: 'tabular-nums',
      render: (row) => <span className="text-ink-700">{row.usedCount}</span>,
    },
    {
      key: 'perUserLimit',
      title: '每人限领',
      width: 72,
      align: 'center',
      render: (row) => <span className="text-ink-700">{row.perUserLimit}</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: 86,
      render: (row) => <StatusBadge map={COUPON_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'actions',
      title: '操作',
      width: 156,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-0.5">
          {canManage ? (
            <RowActionButton
              icon="edit"
              disabled={row.status === 2}
              title={row.status === 2 ? '已作废的优惠券不可编辑' : undefined}
              onClick={() => setFormTarget({ coupon: row })}
            >
              编辑
            </RowActionButton>
          ) : null}
          <RowActionButton icon="list" onClick={() => setRecordsCoupon(row)}>
            记录
          </RowActionButton>
          {canGrant ? (
            <RowActionButton
              icon="ticket"
              disabled={row.status !== 1}
              title={row.status !== 1 ? '仅启用中的优惠券可发放' : undefined}
              onClick={() => setGrantCoupon(row)}
            >
              发放
            </RowActionButton>
          ) : null}
          {canManage && row.status !== 2 ? (
            <RowActionButton icon="x-circle" danger onClick={() => openInvalidate(row)}>
              作废
            </RowActionButton>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="优惠券"
        description="创建券模板、定向发放优惠券，并跟踪领取与核销情况"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={listQuery.isFetching}
              onClick={() => void listQuery.refetch()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormTarget({ coupon: null })}
              >
                新增优惠券
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={listQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="coupon-keyword">
          <SearchInput
            id="coupon-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="券名称 / 券编号"
          />
        </FormField>
        <FormField label="状态" htmlFor="coupon-status-filter">
          <Select
            id="coupon-status-filter"
            options={COUPON_STATUS_FILTER_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {listQuery.isError && !data ? (
        <QueryErrorCard
          title="优惠券列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取优惠券列表，请稍后重试')}
          code={getApiErrorCode(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
          retrying={listQuery.isFetching}
        />
      ) : (
        <div className="space-y-4">
          {listQuery.isError && data ? (
            <RefreshErrorBanner
              message={getErrorMessage(listQuery.error)}
              onRetry={() => void listQuery.refetch()}
              retrying={listQuery.isFetching}
            />
          ) : null}

          <Card className="p-4 sm:p-5">
            <DataTable
              title={data ? `优惠券列表（共 ${data.total} 张）` : '优惠券列表'}
              columns={columns}
              data={data?.list ?? []}
              rowKey="id"
              loading={listQuery.isLoading}
              minWidth={1080}
              tableClassName="[&_th]:px-2.5 [&_td]:px-2.5"
              skeletonRows={6}
              showColumnSettings
              columnStorageKey="admin-coupons-columns"
              pagination={{
                page: query.page,
                size: query.size,
                total: data?.total ?? 0,
                onChange: (nextPage, nextSize) =>
                  setQuery((prev) => ({
                    ...prev,
                    page: nextSize && nextSize !== prev.size ? 1 : nextPage,
                    size: nextSize ?? prev.size,
                  })),
                pageSizeOptions: [10, 20, 50],
              }}
              empty={
                <Empty
                  icon="ticket"
                  title={hasActiveFilter ? '没有符合条件的优惠券' : '还没有优惠券'}
                  description={
                    hasActiveFilter
                      ? '试试调整关键词或状态筛选，或重置查询条件'
                      : canManage
                        ? '创建优惠券模板后，可公开领取或向指定会员发放'
                        : '暂无优惠券数据，请稍后再试'
                  }
                  action={
                    canManage && !hasActiveFilter ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        onClick={() => setFormTarget({ coupon: null })}
                      >
                        新增优惠券
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </Card>
        </div>
      )}

      {formTarget ? (
        <CouponFormModal
          key={formTarget.coupon ? formTarget.coupon.id : 'create'}
          coupon={formTarget.coupon}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <CouponRecordsDrawer
        coupon={recordsCoupon}
        open={recordsCoupon !== null}
        onClose={() => setRecordsCoupon(null)}
      />

      {grantCoupon ? (
        <CouponGrantModal
          key={grantCoupon.id}
          coupon={grantCoupon}
          onClose={() => setGrantCoupon(null)}
        />
      ) : null}

      <ConfirmDialog
        open={invalidateTarget !== null}
        onClose={closeInvalidate}
        title="确认作废优惠券？"
        description={
          invalidateTarget
            ? `作废「${invalidateTarget.name}」后，该券所有未使用的领取记录将同步作废，且不可恢复。`
            : undefined
        }
        tone="danger"
        confirmText="确认作废"
        onConfirm={handleInvalidateConfirm}
      >
        <div className="space-y-3">
          {invalidateError ? <FormErrorAlert message={invalidateError} /> : null}
          <FormField
            label="作废原因"
            htmlFor="coupon-invalidate-reason"
            required
            error={invalidateFieldError}
          >
            <Textarea
              id="coupon-invalidate-reason"
              rows={3}
              value={invalidateReason}
              invalid={Boolean(invalidateFieldError)}
              placeholder="请填写作废原因，便于后续追溯"
              className="bg-surface"
              onChange={(event) => {
                setInvalidateReason(event.target.value);
                setInvalidateFieldError(null);
              }}
            />
          </FormField>
        </div>
      </ConfirmDialog>
    </div>
  );
}
