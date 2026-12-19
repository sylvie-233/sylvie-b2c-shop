import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { REFUND_STATUS, formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import {
  PAY_CHANNEL_OPTIONS,
  REFUND_STATUS_OPTIONS,
  channelLabel,
  channelTone,
  formatDateTimeOrDash,
} from './financeMeta';
import { QueryErrorState } from './components/QueryErrorState';
import type { PageRefundAdminDto, RefundAdminDto } from './types';

const PAGE_SIZE = 15;

interface RefundFilters {
  channel: string;
  status: string;
  orderNo: string;
  refundNo: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: RefundFilters = {
  channel: '',
  status: '',
  orderNo: '',
  refundNo: '',
  startDate: '',
  endDate: '',
};

async function fetchRefunds(filters: RefundFilters, page: number): Promise<PageRefundAdminDto> {
  return apiCall<PageRefundAdminDto>(
    adminClient.GET('/api/admin/finance/refunds', {
      params: {
        query: {
          channel: filters.channel ? Number(filters.channel) : undefined,
          status: filters.status ? Number(filters.status) : undefined,
          orderNo: filters.orderNo.trim() || undefined,
          refundNo: filters.refundNo.trim() || undefined,
          startDate: filters.startDate || undefined,
          endDate: filters.endDate || undefined,
          page,
          size: PAGE_SIZE,
        },
      },
    }),
  );
}

const columns: DataTableColumn<RefundAdminDto>[] = [
  {
    key: 'refundNo',
    title: '退款单号',
    render: (row) => (
      <span className="font-mono text-[13px] font-medium whitespace-nowrap text-ink-900">
        {row.refundNo || '—'}
      </span>
    ),
  },
  {
    key: 'paymentNo',
    title: '支付单号',
    render: (row) => (
      <span className="font-mono text-xs whitespace-nowrap text-ink-600">
        {row.paymentNo || '—'}
      </span>
    ),
  },
  {
    key: 'orderNo',
    title: '订单号',
    render: (row) => (
      <span className="font-mono text-[13px] whitespace-nowrap text-ink-700">
        {row.orderNo || '—'}
      </span>
    ),
  },
  {
    key: 'afterSaleNo',
    title: '售后单号',
    render: (row) =>
      row.afterSaleNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-600">{row.afterSaleNo}</span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'userId',
    title: '用户ID',
    align: 'right',
    width: 90,
    render: (row) => <span className="tabular-nums">{row.userId}</span>,
  },
  {
    key: 'channel',
    title: '渠道',
    render: (row) => (
      <Tag tone={channelTone(row.channel)} variant="soft" size="sm">
        {channelLabel(row.channel)}
      </Tag>
    ),
  },
  {
    key: 'amount',
    title: '金额',
    align: 'right',
    render: (row) => (
      <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">
        {formatMoney(row.amount)}
      </span>
    ),
  },
  {
    key: 'reason',
    title: '原因',
    width: 200,
    className: 'max-w-[200px]',
    render: (row) =>
      row.reason ? (
        <span className="block truncate" title={row.reason}>
          {row.reason}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'status',
    title: '状态',
    render: (row) => <StatusBadge map={REFUND_STATUS} value={row.status} size="sm" />,
  },
  {
    key: 'channelRefundNo',
    title: '渠道退款号',
    render: (row) =>
      row.channelRefundNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-600">
          {row.channelRefundNo}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'errorMsg',
    title: '失败原因',
    width: 200,
    className: 'max-w-[200px]',
    render: (row) =>
      row.errorMsg ? (
        <span className="block truncate text-danger-600" title={row.errorMsg}>
          {row.errorMsg}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'retryCount',
    title: '重试次数',
    align: 'right',
    width: 84,
    render: (row) => <span className="tabular-nums">{row.retryCount}</span>,
  },
  {
    key: 'finishedAt',
    title: '完成时间',
    render: (row) => (
      <span className="text-xs whitespace-nowrap text-ink-500">
        {formatDateTimeOrDash(row.finishedAt)}
      </span>
    ),
  },
  {
    key: 'createdAt',
    title: '创建时间',
    render: (row) => (
      <span className="text-xs whitespace-nowrap text-ink-500">
        {formatDateTimeOrDash(row.createdAt)}
      </span>
    ),
  },
];

/** 退款流水：按渠道、状态、订单号、退款单号与创建日期查询退款单（只读）。 */
export default function RefundsPage() {
  const toast = useToast();
  const [draft, setDraft] = useState<RefundFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<RefundFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [searchTick, setSearchTick] = useState(0);

  const query = useQuery({
    queryKey: ['admin', 'finance', 'refunds', applied, page, searchTick],
    queryFn: () => fetchRefunds(applied, page),
  });

  const handleSearch = () => {
    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      toast.warning('开始日期不能晚于结束日期');
      return;
    }
    setPage(1);
    setApplied({
      ...draft,
      orderNo: draft.orderNo.trim(),
      refundNo: draft.refundNo.trim(),
    });
    setSearchTick((tick) => tick + 1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
    setSearchTick((tick) => tick + 1);
  };

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('退款流水已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新退款流水失败'));
    }
  };

  const showError = query.isError && !query.data;
  const rows = query.data?.list ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title="退款流水" description="查询退款渠道流水与退款单处理状态" />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="渠道" htmlFor="refunds-channel">
          <Select
            id="refunds-channel"
            value={draft.channel}
            options={PAY_CHANNEL_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, channel: event.target.value }))}
          />
        </FormField>
        <FormField label="状态" htmlFor="refunds-status">
          <Select
            id="refunds-status"
            value={draft.status}
            options={REFUND_STATUS_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
        <FormField label="订单号" htmlFor="refunds-order-no">
          <Input
            id="refunds-order-no"
            value={draft.orderNo}
            placeholder="输入订单号"
            onChange={(event) => setDraft((prev) => ({ ...prev, orderNo: event.target.value }))}
          />
        </FormField>
        <FormField label="退款单号" htmlFor="refunds-refund-no">
          <Input
            id="refunds-refund-no"
            value={draft.refundNo}
            placeholder="输入退款单号"
            onChange={(event) => setDraft((prev) => ({ ...prev, refundNo: event.target.value }))}
          />
        </FormField>
        <FormField label="开始日期" htmlFor="refunds-start-date">
          <Input
            id="refunds-start-date"
            type="date"
            value={draft.startDate}
            max={draft.endDate || undefined}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, startDate: event.target.value }))
            }
          />
        </FormField>
        <FormField label="结束日期" htmlFor="refunds-end-date">
          <Input
            id="refunds-end-date"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            onChange={(event) => setDraft((prev) => ({ ...prev, endDate: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {showError ? (
        <QueryErrorState
          title="退款流水加载失败"
          message={getErrorMessage(query.error, '无法获取退款流水，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={query.isLoading}
          rowKey="id"
          title="退款流水明细"
          minWidth={1640}
          skeletonRows={8}
          showColumnSettings
          columnStorageKey="admin:finance:refunds:columns"
          toolbarActions={
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="refresh" size={14} />}
              loading={query.isFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
          }
          empty={
            <Empty
              size="sm"
              icon="undo"
              title="暂无退款流水"
              description="所选条件下没有退款记录，可调整渠道、状态或日期后重试"
            />
          }
          pagination={{
            page,
            size: PAGE_SIZE,
            total: query.data?.total ?? 0,
            onChange: (nextPage) => setPage(nextPage),
            showSizeChanger: false,
          }}
        />
      )}
    </div>
  );
}
