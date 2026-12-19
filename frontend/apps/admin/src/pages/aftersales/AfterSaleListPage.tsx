import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
  type IconName,
} from '@sylvie/ui';
import { AFTER_SALE_STATUS, formatDateTime, formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import {
  AFTER_SALE_STATUS_OPTIONS,
  AFTER_SALE_TYPE_OPTIONS,
  describeRemainingHours,
  getAfterSaleTypeMeta,
  isPositiveAmount,
} from './components/afterSaleMeta';

type AdminAfterSaleItemDto = components['schemas']['AdminAfterSaleItemDto'];
type PageAdminAfterSaleItemDto = components['schemas']['PageAdminAfterSaleItemDto'];
type AfterSaleStatsDto = components['schemas']['AfterSaleStatsDto'];

const DEFAULT_PAGE_SIZE = 10;

interface AfterSaleFilters {
  status: string;
  type: string;
  orderNo: string;
  afterSaleNo: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: AfterSaleFilters = {
  status: '',
  type: '',
  orderNo: '',
  afterSaleNo: '',
  startDate: '',
  endDate: '',
};

function createInitialFilters(searchParams: URLSearchParams): AfterSaleFilters {
  const status = searchParams.get('status') ?? '';
  const type = searchParams.get('type') ?? '';
  return {
    ...EMPTY_FILTERS,
    status: /^[0-7]$/.test(status) ? status : '',
    type: /^[0-2]$/.test(type) ? type : '',
    orderNo: (searchParams.get('orderNo') ?? '').trim(),
    afterSaleNo: (searchParams.get('afterSaleNo') ?? '').trim(),
  };
}

function buildAfterSaleQuery(filters: AfterSaleFilters, page: number, size: number) {
  return {
    status: filters.status !== '' ? Number(filters.status) : undefined,
    type: filters.type !== '' ? Number(filters.type) : undefined,
    orderNo: filters.orderNo.trim() || undefined,
    afterSaleNo: filters.afterSaleNo.trim() || undefined,
    startDate: filters.startDate || undefined,
    endDate: filters.endDate || undefined,
    page,
    size,
  };
}

interface StatCardItem {
  key: string;
  label: string;
  value: string;
  icon: IconName;
  iconClass: string;
  hint: string;
}

function AfterSaleListError({
  message,
  code,
  onRetry,
  retrying,
}: {
  message: string;
  code?: number;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">售后列表加载失败</h2>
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

/** 售后列表：统计卡片、状态/类型/单号/日期筛选、分页与剩余处理时限提示。 */
export default function AfterSaleListPage() {
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const lastNavKeyRef = useRef(location.key);
  const canViewOrders = hasPerm('order:view');

  const [draft, setDraft] = useState<AfterSaleFilters>(() => createInitialFilters(searchParams));
  const [applied, setApplied] = useState<AfterSaleFilters>(() =>
    createInitialFilters(searchParams),
  );
  const [dateError, setDateError] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);

  // 支持从订单详情「关联售后」等入口通过 URL 带入筛选条件；URL 变化时以 URL 为准重置筛选
  useEffect(() => {
    if (location.key === lastNavKeyRef.current) return;
    lastNavKeyRef.current = location.key;
    const next = createInitialFilters(searchParams);
    setDraft(next);
    setApplied(next);
    setDateError(undefined);
    setPage(1);
  }, [location.key, searchParams]);

  const listQuery = useQuery({
    queryKey: ['admin', 'after-sales', 'list', applied, page, size],
    queryFn: () =>
      apiCall<PageAdminAfterSaleItemDto>(
        adminClient.GET('/api/admin/after-sales', {
          params: { query: buildAfterSaleQuery(applied, page, size) },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const statsQuery = useQuery({
    queryKey: ['admin', 'after-sales', 'stats', applied.startDate, applied.endDate],
    queryFn: () =>
      apiCall<AfterSaleStatsDto>(
        adminClient.GET('/api/admin/after-sales/stats', {
          params: {
            query: {
              startDate: applied.startDate || undefined,
              endDate: applied.endDate || undefined,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const items = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const refreshError = listQuery.error && listQuery.data ? listQuery.error : null;

  const updateField = <K extends keyof AfterSaleFilters>(key: K, value: AfterSaleFilters[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (key === 'startDate' || key === 'endDate') setDateError(undefined);
  };

  const handleSearch = () => {
    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      setDateError('开始日期不能晚于结束日期');
      return;
    }
    setDateError(undefined);
    setApplied({
      ...draft,
      orderNo: draft.orderNo.trim(),
      afterSaleNo: draft.afterSaleNo.trim(),
    });
    setPage(1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setDateError(undefined);
    setPage(1);
  };

  const handleRefresh = async () => {
    const [listResult, statsResult] = await Promise.all([
      listQuery.refetch(),
      statsQuery.refetch(),
    ]);
    if (listResult.isSuccess && statsResult.isSuccess) {
      toast.success('售后列表已刷新');
    } else if (listResult.isError || statsResult.isError) {
      toast.error(
        getErrorMessage(listResult.error ?? statsResult.error, '刷新售后列表失败，请稍后重试'),
      );
    }
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
      return;
    }
    setPage(nextPage);
  };

  const statCards = useMemo<StatCardItem[]>(() => {
    const stats = statsQuery.data;
    if (!stats) return [];
    const typeCounts = new Map<number, number>(stats.byType.map((item) => [item.type, item.count]));
    return [
      {
        key: 'total',
        label: '售后单总数',
        value: stats.total.toLocaleString('zh-CN'),
        icon: 'rotate-ccw',
        iconClass: 'bg-brand-50 text-brand-600',
        hint: `仅退款 ${typeCounts.get(0) ?? 0} · 退货退款 ${typeCounts.get(1) ?? 0} · 换货 ${typeCounts.get(2) ?? 0}`,
      },
      {
        key: 'pending',
        label: '处理中',
        value: stats.pending.toLocaleString('zh-CN'),
        icon: 'clock',
        iconClass: 'bg-warning-50 text-warning-600',
        hint: stats.pending > 0 ? '待审核、待寄回、待收货、退款中及换货发货' : '暂无处理中的售后',
      },
      {
        key: 'completed',
        label: '已完成',
        value: stats.completed.toLocaleString('zh-CN'),
        icon: 'check-circle',
        iconClass: 'bg-success-50 text-success-600',
        hint: '审核通过并完成处理',
      },
      {
        key: 'rejected',
        label: '已拒绝',
        value: stats.rejected.toLocaleString('zh-CN'),
        icon: 'x-circle',
        iconClass: 'bg-danger-50 text-danger-600',
        hint: '审核拒绝的售后申请',
      },
      {
        key: 'refund',
        label: '退款金额合计',
        value: formatMoney(stats.refundAmountTotal),
        icon: 'wallet',
        iconClass: 'bg-info-50 text-info-600',
        hint: '已成功退款金额合计',
      },
      {
        key: 'avg',
        label: '平均处理时长',
        value: `${stats.avgHandleHours.toFixed(1)} 小时`,
        icon: 'history',
        iconClass: 'bg-ink-100 text-ink-600',
        hint: '从申请到完成的平均耗时',
      },
    ];
  }, [statsQuery.data]);

  const columns = useMemo<DataTableColumn<AdminAfterSaleItemDto>[]>(
    () => [
      {
        key: 'afterSaleNo',
        title: '售后单号',
        width: 172,
        render: (row) => (
          <div className="space-y-1">
            <Link
              to={`/after-sales/${row.afterSaleNo}`}
              className="block rounded-sm font-mono text-[13px] font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              {row.afterSaleNo}
            </Link>
            {row.appealStatus === 1 ? (
              <Tag tone="warning" variant="soft" size="sm" icon="alert-circle">
                已申诉
              </Tag>
            ) : null}
          </div>
        ),
      },
      {
        key: 'orderNo',
        title: '订单号',
        width: 174,
        render: (row) =>
          canViewOrders ? (
            <Link
              to={`/orders/${row.orderNo}`}
              className="rounded-sm font-mono text-xs font-medium text-ink-800 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              {row.orderNo}
            </Link>
          ) : (
            <span className="font-mono text-xs text-ink-700">{row.orderNo}</span>
          ),
      },
      {
        key: 'product',
        title: '商品',
        width: 230,
        render: (row) => (
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-ink-100 bg-ink-50">
              {row.imageUrl ? (
                <img
                  src={row.imageUrl}
                  alt={row.productName}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-ink-400">
                  <Icon name="package" size={16} />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p
                className="max-w-[190px] truncate text-sm font-medium text-ink-900"
                title={row.productName}
              >
                {row.productName}
              </p>
              <p className="mt-0.5 max-w-[190px] truncate text-xs text-ink-500" title={row.skuName}>
                {row.skuName || '默认规格'}
              </p>
            </div>
          </div>
        ),
      },
      {
        key: 'type',
        title: '类型',
        width: 88,
        render: (row) => {
          const meta = getAfterSaleTypeMeta(row.type);
          return (
            <Tag tone={meta.tone} variant="soft" size="sm">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        key: 'status',
        title: '状态',
        width: 104,
        render: (row) => (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge map={AFTER_SALE_STATUS} value={row.status} size="sm" />
            {row.status === 0 && row.overdue ? (
              <Tag tone="danger" variant="soft" size="sm">
                已超时
              </Tag>
            ) : null}
          </div>
        ),
      },
      {
        key: 'amount',
        title: '申请 / 退款金额',
        width: 132,
        align: 'right',
        render: (row) => (
          <div className="space-y-0.5 text-xs whitespace-nowrap">
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-ink-400">申请</span>
              <span className="font-medium text-ink-900 tabular-nums">
                {formatMoney(row.applyAmount)}
              </span>
            </div>
            {isPositiveAmount(row.refundAmount) ? (
              <div className="flex items-center justify-end gap-1.5">
                <span className="text-ink-400">退款</span>
                <span className="font-medium text-success-700 tabular-nums">
                  {formatMoney(row.refundAmount)}
                </span>
              </div>
            ) : isPositiveAmount(row.approvedAmount) ? (
              <div className="flex items-center justify-end gap-1.5">
                <span className="text-ink-400">审核</span>
                <span className="text-ink-700 tabular-nums">{formatMoney(row.approvedAmount)}</span>
              </div>
            ) : null}
          </div>
        ),
      },
      {
        key: 'quantity',
        title: '数量',
        width: 64,
        align: 'right',
        render: (row) => (
          <span className="text-sm text-ink-700 tabular-nums">× {row.quantity}</span>
        ),
      },
      {
        key: 'remaining',
        title: '剩余处理时限',
        width: 150,
        render: (row) => {
          if (row.status !== 0) return <span className="text-ink-400">—</span>;
          const overdue = row.overdue || row.remainingHours <= 0;
          const tight = !overdue && row.remainingHours <= 24;
          if (overdue) {
            return (
              <span className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-danger-600">
                <Icon name="alert-circle" size={13} />
                {describeRemainingHours(row.remainingHours, true)}
              </span>
            );
          }
          return (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap tabular-nums',
                tight ? 'text-warning-700' : 'text-ink-700',
              )}
            >
              <Icon
                name="clock"
                size={13}
                className={tight ? 'text-warning-600' : 'text-ink-400'}
              />
              {describeRemainingHours(row.remainingHours, false)}
            </span>
          );
        },
      },
      {
        key: 'createdAt',
        title: '创建时间',
        width: 146,
        render: (row) => (
          <div className="space-y-0.5 text-xs whitespace-nowrap">
            <p className="text-ink-700 tabular-nums">{formatDateTime(row.createdAt) || '—'}</p>
            {row.auditedAt ? (
              <p className="text-[11px] text-ink-400 tabular-nums">
                审核 {formatDateTime(row.auditedAt)}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'actions',
        title: '操作',
        width: 76,
        align: 'right',
        render: (row) => (
          <Link
            to={`/after-sales/${row.afterSaleNo}`}
            className="rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            详情
          </Link>
        ),
      },
    ],
    [canViewOrders],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="售后列表"
        description="审核售后申请、跟踪退款与换货进度，及时处理超时工单"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={listQuery.isFetching || statsQuery.isFetching}
            onClick={() => void handleRefresh()}
          >
            刷新
          </Button>
        }
      />

      {/* 统计卡 */}
      <section aria-label="售后概览" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink-800">售后概览</h2>
          <span className="text-xs text-ink-500">
            统计区间：{applied.startDate || '不限'} ~ {applied.endDate || '不限'}
          </span>
        </div>

        {statsQuery.isLoading ? (
          <div
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
            aria-busy="true"
            aria-label="正在加载售后统计"
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <Card key={index} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-8 w-8" radius="xl" />
                </div>
                <Skeleton className="mt-3 h-6 w-24" />
                <Skeleton className="mt-3 h-3 w-32" />
              </Card>
            ))}
          </div>
        ) : statsQuery.isError && !statsQuery.data ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Icon name="alert-circle" size={14} className="shrink-0" />
              <span className="break-words">
                统计数据加载失败：{getErrorMessage(statsQuery.error)}
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              loading={statsQuery.isFetching}
              onClick={() => void statsQuery.refetch()}
            >
              重试
            </Button>
          </div>
        ) : (
          <>
            {statsQuery.isError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <Icon name="alert-circle" size={14} className="shrink-0" />
                  <span className="break-words">
                    统计刷新失败：{getErrorMessage(statsQuery.error)}
                  </span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  loading={statsQuery.isFetching}
                  onClick={() => void statsQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {statCards.map((stat) => (
                <Card key={stat.key} className="h-full p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="pt-0.5 text-xs font-medium text-ink-500">{stat.label}</p>
                    <span
                      className={cn(
                        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                        stat.iconClass,
                      )}
                    >
                      <Icon name={stat.icon} size={16} />
                    </span>
                  </div>
                  <p
                    className="mt-2 truncate text-xl font-semibold tracking-tight text-ink-900 tabular-nums"
                    title={stat.value}
                  >
                    {stat.value}
                  </p>
                  <p className="mt-2 text-[11px] leading-4 text-ink-500">{stat.hint}</p>
                </Card>
              ))}
            </div>
          </>
        )}
      </section>

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={listQuery.isFetching}
        className="mt-1"
      >
        <FormField label="售后状态" htmlFor="aftersale-filter-status">
          <Select
            id="aftersale-filter-status"
            value={draft.status}
            options={AFTER_SALE_STATUS_OPTIONS}
            onChange={(event) => updateField('status', event.target.value)}
          />
        </FormField>
        <FormField label="售后类型" htmlFor="aftersale-filter-type">
          <Select
            id="aftersale-filter-type"
            value={draft.type}
            options={AFTER_SALE_TYPE_OPTIONS}
            onChange={(event) => updateField('type', event.target.value)}
          />
        </FormField>
        <FormField label="订单号" htmlFor="aftersale-filter-orderNo">
          <Input
            id="aftersale-filter-orderNo"
            value={draft.orderNo}
            onChange={(event) => updateField('orderNo', event.target.value)}
            placeholder="请输入订单号"
          />
        </FormField>
        <FormField label="售后单号" htmlFor="aftersale-filter-afterSaleNo">
          <Input
            id="aftersale-filter-afterSaleNo"
            value={draft.afterSaleNo}
            onChange={(event) => updateField('afterSaleNo', event.target.value)}
            placeholder="请输入售后单号"
          />
        </FormField>
        <FormField label="申请开始日期" htmlFor="aftersale-filter-startDate">
          <Input
            id="aftersale-filter-startDate"
            type="date"
            value={draft.startDate}
            onChange={(event) => updateField('startDate', event.target.value)}
          />
        </FormField>
        <FormField label="申请结束日期" htmlFor="aftersale-filter-endDate" error={dateError}>
          <Input
            id="aftersale-filter-endDate"
            type="date"
            value={draft.endDate}
            onChange={(event) => updateField('endDate', event.target.value)}
            invalid={Boolean(dateError)}
          />
        </FormField>
      </FilterBar>

      {listQuery.isError && !listQuery.data ? (
        <AfterSaleListError
          message={getErrorMessage(listQuery.error, '售后列表加载失败，请稍后重试')}
          code={getApiErrorCode(listQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={listQuery.isFetching}
        />
      ) : (
        <Card padding="sm">
          {refreshError ? (
            <div
              role="alert"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon name="alert-circle" size={14} className="shrink-0" />
                <span className="break-words">刷新失败：{getErrorMessage(refreshError)}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                loading={listQuery.isFetching}
                onClick={() => void handleRefresh()}
              >
                重试
              </Button>
            </div>
          ) : null}

          <DataTable<AdminAfterSaleItemDto>
            columns={columns}
            data={items}
            rowKey="afterSaleNo"
            loading={listQuery.isLoading}
            title={`售后列表（共 ${total.toLocaleString('zh-CN')} 单）`}
            showColumnSettings
            columnStorageKey="admin-after-sales-columns"
            minWidth={1330}
            empty={
              <Empty
                size="sm"
                icon="rotate-ccw"
                title="暂无售后单"
                description="未找到符合条件的售后记录，请调整筛选条件后重试"
              />
            }
            pagination={{
              page,
              size,
              total,
              onChange: handlePageChange,
              pageSizeOptions: [10, 20, 50, 100],
            }}
          />
        </Card>
      )}
    </div>
  );
}
