import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
import { formatMoney } from '@sylvie/shared';
import { getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import {
  channelLabel,
  channelTone,
  formatDateTimeOrDash,
  isPositiveIntegerText,
} from '../financeMeta';
import { QueryErrorState } from '../components/QueryErrorState';
import type { DiffDto, PageDiffDto } from '../types';
import { fetchDiffs } from './api';
import {
  DIFF_STATUS,
  DIFF_STATUS_OPTIONS,
  diffTypeLabel,
  diffTypeTone,
} from './constants';
import { DiffHandleModal } from './DiffHandleModal';

const PAGE_SIZE = 15;

interface DiffFilters {
  billId: string;
  status: string;
}

async function fetchDiffList(filters: DiffFilters, page: number): Promise<PageDiffDto> {
  const billIdText = filters.billId.trim();
  return fetchDiffs({
    billId: billIdText ? Number(billIdText) : undefined,
    status: filters.status ? Number(filters.status) : undefined,
    page,
    size: PAGE_SIZE,
  });
}

export interface DiffsTabProps {
  initialBillId?: string;
}

/** 对账差异处理：按账单/处理状态筛选，支持标记已处理或已忽略并记录备注。 */
export function DiffsTab({ initialBillId }: DiffsTabProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canHandle = hasPerm('finance:bill_import');

  const [draft, setDraft] = useState<DiffFilters>(() => ({
    billId: initialBillId ?? '',
    status: '',
  }));
  const [applied, setApplied] = useState<DiffFilters>(() => ({
    billId: initialBillId ?? '',
    status: '',
  }));
  const [page, setPage] = useState(1);
  const [searchTick, setSearchTick] = useState(0);
  const [handleTarget, setHandleTarget] = useState<DiffDto | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'finance', 'reconciliation', 'diffs', applied, page, searchTick],
    queryFn: () => fetchDiffList(applied, page),
  });

  const columns = useMemo<DataTableColumn<DiffDto>[]>(() => {
    const list: DataTableColumn<DiffDto>[] = [
      {
        key: 'billId',
        title: '账单ID',
        render: (row) => (
          <span className="font-mono text-xs whitespace-nowrap text-ink-700 tabular-nums">
            #{row.billId}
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
        key: 'channelTradeNo',
        title: '渠道交易号',
        render: (row) =>
          row.channelTradeNo ? (
            <span className="font-mono text-xs whitespace-nowrap text-ink-700">
              {row.channelTradeNo}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'paymentNo',
        title: '支付单号',
        render: (row) =>
          row.paymentNo ? (
            <span className="font-mono text-xs whitespace-nowrap text-ink-700">
              {row.paymentNo}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'diffType',
        title: '差异类型',
        render: (row) => (
          <Tag tone={diffTypeTone(row.diffType)} variant="soft" size="sm">
            {diffTypeLabel(row.diffType, row.diffTypeText)}
          </Tag>
        ),
      },
      {
        key: 'systemAmount',
        title: '系统金额',
        align: 'right',
        render: (row) => (
          <span className="whitespace-nowrap tabular-nums">{formatMoney(row.systemAmount)}</span>
        ),
      },
      {
        key: 'channelAmount',
        title: '渠道金额',
        align: 'right',
        render: (row) => (
          <span className="whitespace-nowrap tabular-nums">{formatMoney(row.channelAmount)}</span>
        ),
      },
      {
        key: 'status',
        title: '状态',
        render: (row) => <StatusBadge map={DIFF_STATUS} value={row.status} size="sm" />,
      },
      {
        key: 'handleRemark',
        title: '处理备注',
        width: 200,
        className: 'max-w-[200px]',
        render: (row) =>
          row.handleRemark ? (
            <span className="block truncate" title={row.handleRemark}>
              {row.handleRemark}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'handledBy',
        title: '处理人',
        render: (row) =>
          row.handledBy ? (
            <span className="whitespace-nowrap text-ink-700">管理员 #{row.handledBy}</span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'handledAt',
        title: '处理时间',
        render: (row) => (
          <span className="text-xs whitespace-nowrap text-ink-500">
            {formatDateTimeOrDash(row.handledAt)}
          </span>
        ),
      },
    ];

    if (canHandle) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 100,
        render: (row) => (
          <Button variant="link" size="sm" onClick={() => setHandleTarget(row)}>
            {row.status === 0 ? '处理' : '重新处理'}
          </Button>
        ),
      });
    }

    return list;
  }, [canHandle]);

  const handleSearch = () => {
    const billIdText = draft.billId.trim();
    if (billIdText && !isPositiveIntegerText(billIdText)) {
      toast.warning('账单 ID 需为正整数');
      return;
    }
    setPage(1);
    setApplied({ billId: billIdText, status: draft.status });
    setSearchTick((tick) => tick + 1);
  };

  const handleReset = () => {
    const empty: DiffFilters = { billId: '', status: '' };
    setDraft(empty);
    setApplied(empty);
    setPage(1);
    setSearchTick((tick) => tick + 1);
  };

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('对账差异已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新对账差异失败'));
    }
  };

  const handleHandleSuccess = async () => {
    await queryClient.invalidateQueries({
      queryKey: ['admin', 'finance', 'reconciliation', 'diffs'],
    });
  };

  const showError = query.isError && !query.data;
  const rows = query.data?.list ?? [];

  return (
    <div className="space-y-4">
      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="账单 ID" htmlFor="diffs-bill-id">
          <Input
            id="diffs-bill-id"
            value={draft.billId}
            inputMode="numeric"
            placeholder="输入对账单 ID"
            onChange={(event) => setDraft((prev) => ({ ...prev, billId: event.target.value }))}
          />
        </FormField>
        <FormField label="处理状态" htmlFor="diffs-status">
          <Select
            id="diffs-status"
            value={draft.status}
            options={DIFF_STATUS_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {showError ? (
        <QueryErrorState
          title="对账差异加载失败"
          message={getErrorMessage(query.error, '无法获取对账差异列表，请稍后重试')}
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
          title="对账差异列表"
          minWidth={1480}
          skeletonRows={8}
          showColumnSettings
          columnStorageKey="admin:finance:reconciliation:diffs:columns"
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
              icon="alert-circle"
              title="暂无对账差异"
              description="当前筛选条件下没有对账差异记录，可调整账单 ID 或处理状态"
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

      {handleTarget ? (
        <DiffHandleModal
          diff={handleTarget}
          onClose={() => setHandleTarget(null)}
          onSuccess={handleHandleSuccess}
        />
      ) : null}
    </div>
  );
}

export default DiffsTab;
