import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Empty,
  FormField,
  Icon,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { getApiErrorCode, getErrorMessage } from '@/lib/api';
import { FilterBar } from '@/components/FilterBar';
import {
  PAY_CHANNEL_OPTIONS,
  channelLabel,
  channelTone,
  formatDateTimeOrDash,
} from '../financeMeta';
import { QueryErrorState } from '../components/QueryErrorState';
import type { BillDto } from '../types';
import { fetchBills } from './api';
import { BILL_STATUS, BILL_STATUS_OPTIONS } from './constants';
import { BillDetailDrawer } from './BillDetailDrawer';

const PAGE_SIZE = 10;

interface BillFilters {
  channel: string;
  status: string;
}

const EMPTY_FILTERS: BillFilters = { channel: '', status: '' };

function buildBillColumns(onView: (bill: BillDto) => void): DataTableColumn<BillDto>[] {
  return [
    {
      key: 'billNo',
      title: '账单号',
      render: (row) => (
        <span className="font-mono text-[13px] font-medium whitespace-nowrap text-ink-900">
          {row.billNo || '—'}
        </span>
      ),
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
      key: 'billDate',
      title: '账单日期',
      render: (row) => <span className="whitespace-nowrap tabular-nums">{row.billDate}</span>,
    },
    {
      key: 'fileName',
      title: '文件',
      width: 190,
      className: 'max-w-[190px]',
      render: (row) =>
        row.fileName ? (
          <span className="block truncate text-xs text-ink-600" title={row.fileName}>
            {row.fileName}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'totalCount',
      title: '总笔数',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.totalCount.toLocaleString('zh-CN')}</span>,
    },
    {
      key: 'totalAmount',
      title: '总金额',
      align: 'right',
      render: (row) => (
        <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">
          {formatMoney(row.totalAmount)}
        </span>
      ),
    },
    {
      key: 'matchedCount',
      title: '匹配',
      align: 'right',
      render: (row) => (
        <span className="text-success-700 tabular-nums">
          {row.matchedCount.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'diffCount',
      title: '差异',
      align: 'right',
      render: (row) =>
        row.diffCount > 0 ? (
          <Tag tone="danger" variant="soft" size="sm">
            {row.diffCount}
          </Tag>
        ) : (
          <span className="text-ink-400 tabular-nums">0</span>
        ),
    },
    {
      key: 'status',
      title: '状态',
      render: (row) => <StatusBadge map={BILL_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'importedBy',
      title: '导入人',
      render: (row) =>
        row.importedBy ? (
          <span className="whitespace-nowrap text-ink-700">管理员 #{row.importedBy}</span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'importedAt',
      title: '导入时间',
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-500">
          {formatDateTimeOrDash(row.importedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 84,
      render: (row) => (
        <Button variant="link" size="sm" onClick={() => onView(row)}>
          查看
        </Button>
      ),
    },
  ];
}

export interface BillsTabProps {
  onViewDiffs: (billId: number) => void;
}

/** 对账单列表：渠道/状态筛选、查看账单详情与差异。 */
export function BillsTab({ onViewDiffs }: BillsTabProps) {
  const toast = useToast();
  const [draft, setDraft] = useState<BillFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<BillFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [searchTick, setSearchTick] = useState(0);
  const [selectedBill, setSelectedBill] = useState<BillDto | null>(null);

  const columns = useMemo(() => buildBillColumns(setSelectedBill), [setSelectedBill]);

  const query = useQuery({
    queryKey: ['admin', 'finance', 'reconciliation', 'bills', applied, page, searchTick],
    queryFn: () =>
      fetchBills({
        channel: applied.channel ? Number(applied.channel) : undefined,
        status: applied.status ? Number(applied.status) : undefined,
        page,
        size: PAGE_SIZE,
      }),
  });

  const handleSearch = () => {
    setPage(1);
    setApplied({ ...draft });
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
      toast.success('对账单已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新对账单失败'));
    }
  };

  const showError = query.isError && !query.data;
  const rows = query.data?.list ?? [];

  return (
    <div className="space-y-4">
      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="渠道" htmlFor="bills-channel">
          <Select
            id="bills-channel"
            value={draft.channel}
            options={PAY_CHANNEL_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, channel: event.target.value }))}
          />
        </FormField>
        <FormField label="状态" htmlFor="bills-status">
          <Select
            id="bills-status"
            value={draft.status}
            options={BILL_STATUS_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {showError ? (
        <QueryErrorState
          title="对账单加载失败"
          message={getErrorMessage(query.error, '无法获取对账单列表，请稍后重试')}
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
          title="对账单列表"
          minWidth={1260}
          skeletonRows={6}
          showColumnSettings
          columnStorageKey="admin:finance:reconciliation:bills:columns"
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
              icon="file-check"
              title="暂无对账单"
              description="尚未导入渠道对账单，或当前筛选条件下没有记录"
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

      <BillDetailDrawer
        open={selectedBill !== null}
        bill={selectedBill}
        onClose={() => setSelectedBill(null)}
        onViewDiffs={onViewDiffs}
      />
    </div>
  );
}

export default BillsTab;
