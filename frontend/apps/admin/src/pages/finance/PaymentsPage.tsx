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
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { PAYMENT_STATUS, formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import {
  PAY_CHANNEL_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  channelLabel,
  channelTone,
  formatDateTimeOrDash,
  isZeroAmount,
  tradeTypeLabel,
} from './financeMeta';
import { QueryErrorState } from './components/QueryErrorState';
import type { PagePaymentAdminDto, PaymentAdminDto } from './types';

const PAGE_SIZE = 15;

interface PaymentFilters {
  channel: string;
  status: string;
  orderNo: string;
  paymentNo: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: PaymentFilters = {
  channel: '',
  status: '',
  orderNo: '',
  paymentNo: '',
  startDate: '',
  endDate: '',
};

async function fetchPayments(filters: PaymentFilters, page: number): Promise<PagePaymentAdminDto> {
  return apiCall<PagePaymentAdminDto>(
    adminClient.GET('/api/admin/finance/payments', {
      params: {
        query: {
          channel: filters.channel ? Number(filters.channel) : undefined,
          status: filters.status ? Number(filters.status) : undefined,
          orderNo: filters.orderNo.trim() || undefined,
          paymentNo: filters.paymentNo.trim() || undefined,
          startDate: filters.startDate || undefined,
          endDate: filters.endDate || undefined,
          page,
          size: PAGE_SIZE,
        },
      },
    }),
  );
}

const columns: DataTableColumn<PaymentAdminDto>[] = [
  {
    key: 'paymentNo',
    title: '支付单号',
    render: (row) => (
      <span className="font-mono text-[13px] font-medium whitespace-nowrap text-ink-900">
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
    key: 'tradeType',
    title: '交易类型',
    render: (row) => <span className="whitespace-nowrap">{tradeTypeLabel(row.tradeType)}</span>,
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
    key: 'refundedAmount',
    title: '已退',
    align: 'right',
    render: (row) => (
      <span
        className={cn(
          'whitespace-nowrap tabular-nums',
          isZeroAmount(row.refundedAmount) ? 'text-ink-400' : 'font-medium text-danger-600',
        )}
      >
        {formatMoney(row.refundedAmount)}
      </span>
    ),
  },
  {
    key: 'status',
    title: '状态',
    render: (row) => <StatusBadge map={PAYMENT_STATUS} value={row.status} size="sm" />,
  },
  {
    key: 'transactionNo',
    title: '渠道交易号',
    render: (row) =>
      row.transactionNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-600">
          {row.transactionNo}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'paidAt',
    title: '支付时间',
    render: (row) => (
      <span className="text-xs whitespace-nowrap text-ink-500">
        {formatDateTimeOrDash(row.paidAt)}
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

/** 收款流水：按渠道、状态、订单号、支付单号与创建日期查询支付单（只读）。 */
export default function PaymentsPage() {
  const toast = useToast();
  const [draft, setDraft] = useState<PaymentFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<PaymentFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [searchTick, setSearchTick] = useState(0);

  const query = useQuery({
    queryKey: ['admin', 'finance', 'payments', applied, page, searchTick],
    queryFn: () => fetchPayments(applied, page),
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
      paymentNo: draft.paymentNo.trim(),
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
      toast.success('收款流水已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新收款流水失败'));
    }
  };

  const showError = query.isError && !query.data;
  const rows = query.data?.list ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title="收款流水" description="查询支付渠道流水与支付单状态" />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="渠道" htmlFor="payments-channel">
          <Select
            id="payments-channel"
            value={draft.channel}
            options={PAY_CHANNEL_OPTIONS}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, channel: event.target.value }))
            }
          />
        </FormField>
        <FormField label="状态" htmlFor="payments-status">
          <Select
            id="payments-status"
            value={draft.status}
            options={PAYMENT_STATUS_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
        <FormField label="订单号" htmlFor="payments-order-no">
          <Input
            id="payments-order-no"
            value={draft.orderNo}
            placeholder="输入订单号"
            onChange={(event) => setDraft((prev) => ({ ...prev, orderNo: event.target.value }))}
          />
        </FormField>
        <FormField label="支付单号" htmlFor="payments-payment-no">
          <Input
            id="payments-payment-no"
            value={draft.paymentNo}
            placeholder="输入支付单号"
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, paymentNo: event.target.value }))
            }
          />
        </FormField>
        <FormField label="开始日期" htmlFor="payments-start-date">
          <Input
            id="payments-start-date"
            type="date"
            value={draft.startDate}
            max={draft.endDate || undefined}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, startDate: event.target.value }))
            }
          />
        </FormField>
        <FormField label="结束日期" htmlFor="payments-end-date">
          <Input
            id="payments-end-date"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, endDate: event.target.value }))
            }
          />
        </FormField>
      </FilterBar>

      {showError ? (
        <QueryErrorState
          title="收款流水加载失败"
          message={getErrorMessage(query.error, '无法获取收款流水，请稍后重试')}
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
          title="收款流水明细"
          minWidth={1180}
          skeletonRows={8}
          showColumnSettings
          columnStorageKey="admin:finance:payments:columns"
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
              icon="receipt"
              title="暂无收款流水"
              description="所选条件下没有支付记录，可调整渠道、状态或日期后重试"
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
