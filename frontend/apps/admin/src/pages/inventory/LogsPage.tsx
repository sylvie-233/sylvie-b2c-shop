import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { QueryErrorState } from './QueryErrorState';
import {
  STOCK_CHANGE_TYPE_MAP,
  STOCK_CHANGE_TYPE_OPTIONS,
  formatSignedQty,
} from './inventoryConstants';

type StockLogDto = components['schemas']['StockLogDto'];
type PageStockLogDto = components['schemas']['PageStockLogDto'];

interface LogFilterState {
  skuId: string;
  productId: string;
  changeType: string;
  bizNo: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: LogFilterState = {
  skuId: '',
  productId: '',
  changeType: '',
  bizNo: '',
  startDate: '',
  endDate: '',
};

const PAGE_SIZE_OPTIONS = [10, 15, 20, 50, 100];

function sameFilters(a: LogFilterState, b: LogFilterState): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function fetchLogs(
  filters: LogFilterState,
  page: number,
  size: number,
): Promise<PageStockLogDto> {
  const query: {
    skuId?: number;
    productId?: number;
    changeType?: number;
    bizNo?: string;
    startDate?: string;
    endDate?: string;
    page: number;
    size: number;
  } = { page, size };

  if (filters.skuId) {
    const skuId = Number(filters.skuId);
    if (Number.isInteger(skuId) && skuId > 0) query.skuId = skuId;
  }
  if (filters.productId) {
    const productId = Number(filters.productId);
    if (Number.isInteger(productId) && productId > 0) query.productId = productId;
  }
  if (filters.changeType !== '') {
    const changeType = Number(filters.changeType);
    if (Number.isInteger(changeType)) query.changeType = changeType;
  }
  if (filters.bizNo) query.bizNo = filters.bizNo;
  if (filters.startDate) query.startDate = filters.startDate;
  if (filters.endDate) query.endDate = filters.endDate;

  return apiCall(adminClient.GET('/api/admin/inventory/logs', { params: { query } }));
}

function StockTransition({ before, after }: { before: number; after: number }) {
  return (
    <span className="inline-flex items-center justify-end gap-1 text-xs whitespace-nowrap tabular-nums">
      <span className="text-ink-500">{before.toLocaleString('zh-CN')}</span>
      <Icon name="arrow-right" size={12} className="text-ink-300" />
      <span className="font-medium text-ink-900">{after.toLocaleString('zh-CN')}</span>
    </span>
  );
}

function DateTimeCell({ value }: { value: string }) {
  const formatted = formatDateTime(value, { withSeconds: true });
  if (!formatted) return <span className="text-ink-400">—</span>;
  const [datePart, timePart] = formatted.split(' ');
  return (
    <span className="flex flex-col text-xs leading-5 text-ink-600">
      <span className="whitespace-nowrap">{datePart}</span>
      {timePart ? <span className="whitespace-nowrap text-ink-400">{timePart}</span> : null}
    </span>
  );
}

/** 库存流水：按 SKU、商品、变动类型、业务单号与日期范围追溯库存变动明细。 */
export default function LogsPage() {
  const toast = useToast();

  const [draft, setDraft] = useState<LogFilterState>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<LogFilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(15);

  const listQuery = useQuery({
    queryKey: ['admin', 'inventory', 'logs', filters, page, size],
    queryFn: () => fetchLogs(filters, page, size),
  });

  const applyFilters = (next: LogFilterState) => {
    const same = sameFilters(next, filters);
    setDraft(next);
    setFilters(next);
    if (same) {
      if (page !== 1) setPage(1);
      else void listQuery.refetch();
    } else {
      setPage(1);
    }
  };

  const handleSearch = () => {
    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      toast.error('开始日期不能晚于结束日期');
      return;
    }
    applyFilters({
      ...draft,
      skuId: draft.skuId.trim(),
      productId: draft.productId.trim(),
      bizNo: draft.bizNo.trim(),
    });
  };

  const handleReset = () => {
    applyFilters(EMPTY_FILTERS);
  };

  const handlePaginationChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
  };

  const columns: DataTableColumn<StockLogDto>[] = [
    {
      key: 'createdAt',
      title: '时间',
      width: 104,
      render: (row) => <DateTimeCell value={row.createdAt} />,
    },
    {
      key: 'product',
      title: '商品 / 规格 / 编码',
      width: 190,
      render: (row) => (
        <div className="max-w-[190px]">
          <p className="line-clamp-2 text-sm font-medium text-ink-900" title={row.productName}>
            {row.productName || `商品 #${row.productId}`}
          </p>
          <p
            className="mt-0.5 truncate text-xs text-ink-500"
            title={`${row.skuName || '默认规格'}${row.skuCode ? ` · ${row.skuCode}` : ''}`}
          >
            {row.skuName || '默认规格'}
            {row.skuCode ? ` · ${row.skuCode}` : ` · SKU #${row.skuId}`}
          </p>
        </div>
      ),
    },
    {
      key: 'changeType',
      title: '类型',
      width: 92,
      render: (row) => (
        <StatusBadge
          map={STOCK_CHANGE_TYPE_MAP}
          value={row.changeType}
          label={row.changeTypeText || undefined}
          size="sm"
        />
      ),
    },
    {
      key: 'changeQty',
      title: '变动数量',
      width: 74,
      align: 'right',
      render: (row) => (
        <span
          className={cn(
            'font-semibold tabular-nums',
            row.changeQty > 0
              ? 'text-success-600'
              : row.changeQty < 0
                ? 'text-danger-600'
                : 'text-ink-500',
          )}
        >
          {formatSignedQty(row.changeQty)}
        </span>
      ),
    },
    {
      key: 'stockTransition',
      title: '变动前 / 后库存',
      width: 110,
      align: 'right',
      render: (row) => <StockTransition before={row.beforeStock} after={row.afterStock} />,
    },
    {
      key: 'lockedTransition',
      title: '前 / 后锁定',
      width: 86,
      align: 'right',
      render: (row) => <StockTransition before={row.beforeLocked} after={row.afterLocked} />,
    },
    {
      key: 'bizNo',
      title: '业务单号',
      width: 138,
      render: (row) =>
        row.bizNo ? (
          <span className="font-mono text-xs break-all text-ink-700" title={row.bizNo}>
            {row.bizNo}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'remark',
      title: '备注',
      width: 116,
      render: (row) =>
        row.remark ? (
          <span
            className="block max-w-[116px] truncate text-xs text-ink-600"
            title={row.remark}
          >
            {row.remark}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'operatorId',
      title: '操作人',
      width: 96,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600">
          {row.operatorId > 0 ? `管理员 #${row.operatorId}` : '系统'}
        </span>
      ),
    },
  ];

  const showErrorState = listQuery.isError && !listQuery.data && !listQuery.isLoading;

  return (
    <div className="space-y-5">
      <PageHeader
        title="库存流水"
        description="追溯入库、出库、锁定、扣减、释放与盘点调整等库存变动"
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={listQuery.isFetching}
        extra={
          <Button
            variant="outline"
            size="md"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={listQuery.isFetching}
            onClick={() => void listQuery.refetch()}
          >
            刷新
          </Button>
        }
      >
        <FormField label="SKU ID" htmlFor="log-sku-id">
          <Input
            id="log-sku-id"
            type="number"
            min={1}
            inputMode="numeric"
            placeholder="如 1"
            value={draft.skuId}
            onChange={(event) => setDraft((prev) => ({ ...prev, skuId: event.target.value }))}
          />
        </FormField>
        <FormField label="商品 ID" htmlFor="log-product-id">
          <Input
            id="log-product-id"
            type="number"
            min={1}
            inputMode="numeric"
            placeholder="如 1"
            value={draft.productId}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, productId: event.target.value }))
            }
          />
        </FormField>
        <FormField label="变动类型" htmlFor="log-change-type">
          <Select
            id="log-change-type"
            options={STOCK_CHANGE_TYPE_OPTIONS}
            value={draft.changeType}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, changeType: event.target.value }))
            }
          />
        </FormField>
        <FormField label="业务单号" htmlFor="log-biz-no">
          <Input
            id="log-biz-no"
            placeholder="订单号 / 盘点单号"
            value={draft.bizNo}
            onChange={(event) => setDraft((prev) => ({ ...prev, bizNo: event.target.value }))}
          />
        </FormField>
        <FormField label="开始日期" htmlFor="log-start-date">
          <Input
            id="log-start-date"
            type="date"
            value={draft.startDate}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, startDate: event.target.value }))
            }
          />
        </FormField>
        <FormField label="结束日期" htmlFor="log-end-date">
          <Input
            id="log-end-date"
            type="date"
            value={draft.endDate}
            onChange={(event) => setDraft((prev) => ({ ...prev, endDate: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {showErrorState ? (
        <QueryErrorState
          title="库存流水加载失败"
          message={getErrorMessage(listQuery.error, '无法获取库存流水，请稍后重试')}
          code={getApiErrorCode(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
          retrying={listQuery.isFetching}
        />
      ) : (
        <>
          {listQuery.isError && listQuery.data ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="alert-circle" size={16} className="shrink-0" />
                <span className="break-words">刷新失败：{getErrorMessage(listQuery.error)}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                loading={listQuery.isFetching}
                onClick={() => void listQuery.refetch()}
              >
                重试
              </Button>
            </div>
          ) : null}

          <DataTable
            columns={columns}
            data={listQuery.data?.list ?? []}
            loading={listQuery.isLoading}
            rowKey="id"
            minWidth={1040}
            showColumnSettings
            columnStorageKey="sylvie-admin-inventory-logs-columns"
            title={
              listQuery.data
                ? `库存流水（共 ${listQuery.data.total.toLocaleString('zh-CN')} 条）`
                : '库存流水'
            }
            empty={
              <Empty
                size="sm"
                icon="history"
                title="暂无库存流水"
                description="没有符合条件的库存变动记录，调整筛选条件后重试"
              />
            }
            pagination={
              listQuery.data
                ? {
                    page,
                    size,
                    total: listQuery.data.total,
                    onChange: handlePaginationChange,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    showSizeChanger: true,
                  }
                : undefined
            }
          />
        </>
      )}
    </div>
  );
}
