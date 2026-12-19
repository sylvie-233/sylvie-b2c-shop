import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  StatusBadge,
  Tabs,
  Tag,
  useToast,
  type DataTableColumn,
  type TabItem,
} from '@sylvie/ui';
import { ORDER_STATUS, PAY_STATUS, formatDate, formatDateTime, formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { downloadWithAuth } from '@/lib/download';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { BatchDeliverModal, type BatchDeliverSeed } from './components/BatchDeliverModal';
import {
  getPayMethodMeta,
  isAbnormalOrder,
  isPositiveAmount,
  type AdminOrderItemDto,
} from './components/orderMeta';

type PageAdminOrderItemDto = components['schemas']['PageAdminOrderItemDto'];

const DEFAULT_PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  ...([0, 1, 2, 3, 4, 5] as const).map((value) => ({
    value: String(value),
    label: ORDER_STATUS[value].label,
  })),
];

const PAY_STATUS_OPTIONS = [
  { value: '', label: '全部支付状态' },
  ...([0, 1, 2, 3] as const).map((value) => ({
    value: String(value),
    label: PAY_STATUS[value].label,
  })),
];

const PAY_METHOD_OPTIONS = [
  { value: '', label: '全部支付方式' },
  { value: '0', label: '未支付' },
  { value: '1', label: '微信支付' },
  { value: '2', label: '支付宝' },
];

interface OrderFilters {
  orderNo: string;
  mobile: string;
  receiverName: string;
  productName: string;
  userId: string;
  status: string;
  payStatus: string;
  payMethod: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: OrderFilters = {
  orderNo: '',
  mobile: '',
  receiverName: '',
  productName: '',
  userId: '',
  status: '',
  payStatus: '',
  payMethod: '',
  startDate: '',
  endDate: '',
};

interface FilterErrors {
  userId?: string;
  date?: string;
}

function createInitialFilters(searchParams: URLSearchParams): OrderFilters {
  const status = searchParams.get('status') ?? '';
  const userId = searchParams.get('userId') ?? '';
  return {
    ...EMPTY_FILTERS,
    status: /^[0-5]$/.test(status) ? status : '',
    userId: /^[1-9]\d*$/.test(userId) ? userId : '',
  };
}

function buildOrderQuery(filters: OrderFilters, page: number, size: number) {
  return {
    orderNo: filters.orderNo.trim() || undefined,
    userId: filters.userId.trim() ? Number(filters.userId.trim()) : undefined,
    mobile: filters.mobile.trim() || undefined,
    receiverName: filters.receiverName.trim() || undefined,
    productName: filters.productName.trim() || undefined,
    status: filters.status !== '' ? Number(filters.status) : undefined,
    payStatus: filters.payStatus !== '' ? Number(filters.payStatus) : undefined,
    payMethod: filters.payMethod !== '' ? Number(filters.payMethod) : undefined,
    startDate: filters.startDate || undefined,
    endDate: filters.endDate || undefined,
    page,
    size,
  };
}

function buildOrderExportParams(filters: OrderFilters): URLSearchParams {
  const params = new URLSearchParams();
  const entries: Array<[string, string]> = [
    ['orderNo', filters.orderNo.trim()],
    ['userId', filters.userId.trim()],
    ['mobile', filters.mobile.trim()],
    ['receiverName', filters.receiverName.trim()],
    ['productName', filters.productName.trim()],
    ['status', filters.status],
    ['payStatus', filters.payStatus],
    ['payMethod', filters.payMethod],
    ['startDate', filters.startDate],
    ['endDate', filters.endDate],
  ];
  for (const [key, value] of entries) {
    if (value) params.set(key, value);
  }
  return params;
}

function OrderListError({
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
        <h2 className="mt-4 text-base font-semibold text-ink-900">订单列表加载失败</h2>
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

/** 订单列表：多维筛选、分页、异常订单视图、批量发货与 CSV 导出。 */
export default function OrderListPage() {
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const lastNavKeyRef = useRef(location.key);

  const [draft, setDraft] = useState<OrderFilters>(() => createInitialFilters(searchParams));
  const [applied, setApplied] = useState<OrderFilters>(() => createInitialFilters(searchParams));
  const [filterErrors, setFilterErrors] = useState<FilterErrors>({});
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  const [tab, setTab] = useState<'all' | 'abnormal'>('all');
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchSeed, setBatchSeed] = useState<BatchDeliverSeed[] | null>(null);
  const [exporting, setExporting] = useState(false);

  const canDeliver = hasPerm('order:deliver');
  const canExport = hasPerm('order:export');
  const canViewMembers = hasPerm('member:view');

  // 支持从看板「待发货」或会员详情跳转时通过 URL 传入筛选条件；URL 变化时以 URL 为准重置筛选
  useEffect(() => {
    if (location.key === lastNavKeyRef.current) return;
    lastNavKeyRef.current = location.key;
    const next = createInitialFilters(searchParams);
    setDraft(next);
    setApplied(next);
    setFilterErrors({});
    setPage(1);
    setTab('all');
  }, [location.key, searchParams]);

  const ordersQuery = useQuery({
    queryKey: ['admin', 'orders', 'list', applied, page, size],
    queryFn: () =>
      apiCall<PageAdminOrderItemDto>(
        adminClient.GET('/api/admin/orders', {
          params: { query: buildOrderQuery(applied, page, size) },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const abnormalQuery = useQuery({
    queryKey: ['admin', 'orders', 'abnormal'],
    queryFn: () => apiCall<AdminOrderItemDto[]>(adminClient.GET('/api/admin/orders/abnormal')),
    staleTime: 15_000,
  });

  const isAbnormal = tab === 'abnormal';
  const orders = ordersQuery.data?.list ?? [];
  const total = ordersQuery.data?.total ?? 0;
  const tableData: AdminOrderItemDto[] = isAbnormal ? (abnormalQuery.data ?? []) : orders;
  const tableLoading = isAbnormal ? abnormalQuery.isLoading : ordersQuery.isLoading;
  const activeFetching = isAbnormal ? abnormalQuery.isFetching : ordersQuery.isFetching;
  const activeError = isAbnormal ? abnormalQuery.error : ordersQuery.error;
  const hasActiveData = isAbnormal ? Boolean(abnormalQuery.data) : Boolean(ordersQuery.data);
  const showInitialError = Boolean(activeError) && !hasActiveData;
  const refreshError = activeError && hasActiveData ? activeError : null;

  const updateField = <K extends keyof OrderFilters>(key: K, value: OrderFilters[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (key === 'userId') setFilterErrors((prev) => ({ ...prev, userId: undefined }));
    if (key === 'startDate' || key === 'endDate') {
      setFilterErrors((prev) => ({ ...prev, date: undefined }));
    }
  };

  const handleSearch = () => {
    const nextErrors: FilterErrors = {};
    const userId = draft.userId.trim();
    if (userId && !/^[1-9]\d*$/.test(userId)) {
      nextErrors.userId = '用户 ID 需为正整数';
    }
    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      nextErrors.date = '开始日期不能晚于结束日期';
    }
    setFilterErrors(nextErrors);
    if (nextErrors.userId || nextErrors.date) return;

    setApplied({
      ...draft,
      orderNo: draft.orderNo.trim(),
      mobile: draft.mobile.trim(),
      receiverName: draft.receiverName.trim(),
      productName: draft.productName.trim(),
      userId,
    });
    setPage(1);
    setTab('all');
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setFilterErrors({});
    setPage(1);
    setTab('all');
  };

  const handleRefresh = async () => {
    const result = isAbnormal ? await abnormalQuery.refetch() : await ordersQuery.refetch();
    if (result.isSuccess) {
      toast.success('订单列表已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新订单列表失败'));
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

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const qs = buildOrderExportParams(applied).toString();
      const fallbackName = `orders_${formatDate(new Date()).replace(/-/g, '')}.csv`;
      await downloadWithAuth(`/api/admin/orders/export${qs ? `?${qs}` : ''}`, fallbackName);
      toast.success('订单导出已开始，请查看浏览器下载');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出订单失败，请稍后重试'));
    } finally {
      setExporting(false);
    }
  };

  const openBatchDeliver = useCallback((seed?: BatchDeliverSeed[]) => {
    setBatchSeed(seed ?? null);
    setBatchOpen(true);
  }, []);

  const handleBatchClose = useCallback(() => {
    setBatchOpen(false);
    setBatchSeed(null);
  }, []);

  const columns = useMemo<DataTableColumn<AdminOrderItemDto>[]>(
    () => [
      {
        key: 'orderNo',
        title: '订单号',
        width: 172,
        render: (row) => (
          <div className="space-y-1">
            <Link
              to={`/orders/${row.orderNo}`}
              className="block rounded-sm font-mono text-[13px] font-medium text-ink-900 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              {row.orderNo}
            </Link>
            {isAbnormalOrder(row) ? (
              <Tag tone="danger" variant="soft" size="sm" icon="alert-circle">
                异常
              </Tag>
            ) : null}
          </div>
        ),
      },
      {
        key: 'userId',
        title: '用户 ID',
        width: 82,
        render: (row) =>
          canViewMembers ? (
            <Link
              to={`/members/${row.userId}`}
              className="rounded-sm font-mono text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              #{row.userId}
            </Link>
          ) : (
            <span className="font-mono text-xs text-ink-600">#{row.userId}</span>
          ),
      },
      {
        key: 'receiver',
        title: '收货人 / 手机',
        width: 136,
        render: (row) => (
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink-900">{row.receiverName || '—'}</p>
            <p className="font-mono text-xs text-ink-500">{row.receiverPhone || '—'}</p>
          </div>
        ),
      },
      {
        key: 'status',
        title: '订单 / 支付状态',
        width: 124,
        render: (row) => (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge map={ORDER_STATUS} value={row.orderStatus} size="sm" />
            <StatusBadge map={PAY_STATUS} value={row.payStatus} size="sm" />
          </div>
        ),
      },
      {
        key: 'productSummary',
        title: '商品摘要',
        width: 210,
        render: (row) => (
          <div className="max-w-[210px]">
            <p className="truncate text-sm text-ink-800" title={row.productSummary}>
              {row.productSummary || '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-400">共 {row.itemCount} 种商品</p>
          </div>
        ),
      },
      {
        key: 'payAmount',
        title: '应付金额',
        align: 'right',
        width: 122,
        render: (row) => (
          <div className="space-y-0.5 whitespace-nowrap">
            <p className="text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(row.payAmount)}
            </p>
            {isPositiveAmount(row.refundedAmount) ? (
              <p className="text-[11px] text-danger-600 tabular-nums">
                已退 {formatMoney(row.refundedAmount)}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'payMethod',
        title: '支付方式',
        width: 96,
        render: (row) => {
          const meta = getPayMethodMeta(row.payMethod);
          return (
            <Tag tone={meta.tone} variant="soft" size="sm">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        key: 'times',
        title: '下单 / 支付 / 发货时间',
        width: 170,
        render: (row) => (
          <div className="space-y-0.5 text-[11px] leading-5 whitespace-nowrap">
            <div className="flex gap-1.5">
              <span className="w-6 shrink-0 text-ink-400">下单</span>
              <span className="text-ink-700 tabular-nums">
                {formatDateTime(row.createdAt) || '—'}
              </span>
            </div>
            <div className="flex gap-1.5">
              <span className="w-6 shrink-0 text-ink-400">支付</span>
              <span className={row.paidAt ? 'text-ink-700 tabular-nums' : 'text-ink-400'}>
                {row.paidAt ? formatDateTime(row.paidAt) : '—'}
              </span>
            </div>
            <div className="flex gap-1.5">
              <span className="w-6 shrink-0 text-ink-400">发货</span>
              <span className={row.deliveredAt ? 'text-ink-700 tabular-nums' : 'text-ink-400'}>
                {row.deliveredAt ? formatDateTime(row.deliveredAt) : '—'}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'trackingNo',
        title: '物流单号',
        width: 150,
        render: (row) =>
          row.trackingNo ? (
            <span
              className="block max-w-[150px] truncate font-mono text-xs text-ink-700"
              title={row.trackingNo}
            >
              {row.trackingNo}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'actions',
        title: '操作',
        width: 100,
        align: 'right',
        render: (row) => (
          <div className="flex items-center justify-end gap-3 whitespace-nowrap">
            <Link
              to={`/orders/${row.orderNo}`}
              className="rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              详情
            </Link>
            {canDeliver && !isAbnormal && row.orderStatus === 1 ? (
              <button
                type="button"
                onClick={() => openBatchDeliver([{ orderNo: row.orderNo }])}
                className="rounded-md text-xs font-medium text-ink-600 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                发货
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [canDeliver, canViewMembers, isAbnormal, openBatchDeliver],
  );

  const tabItems = useMemo<TabItem[]>(
    () => [
      { value: 'all', label: '全部订单' },
      {
        value: 'abnormal',
        label: '异常订单',
        badge: abnormalQuery.data ? (
          <Tag tone={abnormalQuery.data.length > 0 ? 'danger' : 'neutral'} variant="soft" size="sm">
            {abnormalQuery.data.length}
          </Tag>
        ) : undefined,
      },
    ],
    [abnormalQuery.data],
  );

  const pendingOrders = !isAbnormal ? orders : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="订单列表"
        description="查询订单、处理发货与异常订单，支持按筛选条件导出明细"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={activeFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canDeliver ? (
              <Button leftIcon={<Icon name="truck" size={15} />} onClick={() => openBatchDeliver()}>
                批量发货
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={ordersQuery.isFetching || abnormalQuery.isFetching}
      >
        <FormField label="订单号" htmlFor="order-filter-orderNo">
          <Input
            id="order-filter-orderNo"
            value={draft.orderNo}
            onChange={(event) => updateField('orderNo', event.target.value)}
            placeholder="请输入订单号"
          />
        </FormField>
        <FormField label="收货人手机" htmlFor="order-filter-mobile">
          <Input
            id="order-filter-mobile"
            value={draft.mobile}
            onChange={(event) => updateField('mobile', event.target.value)}
            placeholder="请输入收货手机号"
            inputMode="tel"
          />
        </FormField>
        <FormField label="收货人姓名" htmlFor="order-filter-receiver">
          <Input
            id="order-filter-receiver"
            value={draft.receiverName}
            onChange={(event) => updateField('receiverName', event.target.value)}
            placeholder="请输入收货人姓名"
          />
        </FormField>
        <FormField label="商品名称" htmlFor="order-filter-product">
          <Input
            id="order-filter-product"
            value={draft.productName}
            onChange={(event) => updateField('productName', event.target.value)}
            placeholder="请输入商品名称关键词"
          />
        </FormField>
        <FormField label="用户 ID" htmlFor="order-filter-userId" error={filterErrors.userId}>
          <Input
            id="order-filter-userId"
            value={draft.userId}
            onChange={(event) => updateField('userId', event.target.value)}
            placeholder="请输入会员 ID"
            inputMode="numeric"
            invalid={Boolean(filterErrors.userId)}
          />
        </FormField>
        <FormField label="订单状态" htmlFor="order-filter-status">
          <Select
            id="order-filter-status"
            value={draft.status}
            options={STATUS_OPTIONS}
            onChange={(event) => updateField('status', event.target.value)}
          />
        </FormField>
        <FormField label="支付状态" htmlFor="order-filter-payStatus">
          <Select
            id="order-filter-payStatus"
            value={draft.payStatus}
            options={PAY_STATUS_OPTIONS}
            onChange={(event) => updateField('payStatus', event.target.value)}
          />
        </FormField>
        <FormField label="支付方式" htmlFor="order-filter-payMethod">
          <Select
            id="order-filter-payMethod"
            value={draft.payMethod}
            options={PAY_METHOD_OPTIONS}
            onChange={(event) => updateField('payMethod', event.target.value)}
          />
        </FormField>
        <FormField label="下单开始日期" htmlFor="order-filter-startDate">
          <Input
            id="order-filter-startDate"
            type="date"
            value={draft.startDate}
            onChange={(event) => updateField('startDate', event.target.value)}
          />
        </FormField>
        <FormField label="下单结束日期" htmlFor="order-filter-endDate" error={filterErrors.date}>
          <Input
            id="order-filter-endDate"
            type="date"
            value={draft.endDate}
            onChange={(event) => updateField('endDate', event.target.value)}
            invalid={Boolean(filterErrors.date)}
          />
        </FormField>
      </FilterBar>

      <div className="space-y-3">
        <Tabs
          items={tabItems}
          value={tab}
          onValueChange={(value) => setTab(value === 'abnormal' ? 'abnormal' : 'all')}
          variant="line"
          aria-label="订单视图切换"
        />

        {showInitialError ? (
          <OrderListError
            message={getErrorMessage(activeError, '订单列表加载失败，请稍后重试')}
            code={getApiErrorCode(activeError)}
            onRetry={() => void handleRefresh()}
            retrying={activeFetching}
          />
        ) : (
          <Card padding="sm">
            {isAbnormal ? (
              <div
                role="note"
                className="mb-3 flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-xs leading-5 text-warning-700"
              >
                <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
                <span className="min-w-0">
                  异常订单包含「已支付但仍为待付款」或「已取消/关闭但已支付未退款」的订单，不受上方筛选条件影响。请核对支付回调与退款进度后进入详情处理。
                </span>
              </div>
            ) : null}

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
                  loading={activeFetching}
                  onClick={() => void handleRefresh()}
                >
                  重试
                </Button>
              </div>
            ) : null}

            <DataTable<AdminOrderItemDto>
              columns={columns}
              data={tableData}
              rowKey="orderNo"
              loading={tableLoading}
              title={
                isAbnormal
                  ? `异常订单（共 ${tableData.length} 单）`
                  : `订单列表（共 ${total.toLocaleString('zh-CN')} 单）`
              }
              showColumnSettings
              columnStorageKey="admin-orders-columns"
              onExport={!isAbnormal && canExport ? () => void handleExport() : undefined}
              exportLabel="导出 CSV"
              exportLoading={exporting}
              minWidth={1360}
              empty={
                isAbnormal ? (
                  <Empty
                    size="sm"
                    icon="check-circle"
                    title="暂无异常订单"
                    description="当前没有支付与订单状态不一致的异常记录"
                  />
                ) : (
                  <Empty
                    size="sm"
                    icon="file-text"
                    title="暂无订单"
                    description="未找到符合条件的订单，请调整筛选条件后重试"
                  />
                )
              }
              pagination={
                !isAbnormal
                  ? {
                      page,
                      size,
                      total,
                      onChange: handlePageChange,
                      pageSizeOptions: [10, 20, 50, 100],
                    }
                  : undefined
              }
            />
          </Card>
        )}
      </div>

      {batchOpen ? (
        <BatchDeliverModal
          initialRows={batchSeed ?? undefined}
          pendingOrders={pendingOrders}
          onClose={handleBatchClose}
        />
      ) : null}
    </div>
  );
}
