import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  DataTable,
  Empty,
  FormField,
  Icon,
  Select,
  StatusBadge,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { QueryErrorState } from './QueryErrorState';
import { StocktakeCreateModal } from './StocktakeCreateModal';
import { StocktakeDetailDrawer } from './StocktakeDetailDrawer';
import {
  STOCKTAKE_STATUS_MAP,
  STOCKTAKE_STATUS_OPTIONS,
  formatInventoryTime,
} from './inventoryConstants';

type StocktakeItemDto = components['schemas']['StocktakeItemDto'];
type StocktakeDetailDto = components['schemas']['StocktakeDetailDto'];
type PageStocktakeItemDto = components['schemas']['PageStocktakeItemDto'];

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

async function fetchStocktakes(
  statusFilter: string,
  page: number,
  size: number,
): Promise<PageStocktakeItemDto> {
  const query: { status?: number; page: number; size: number } = { page, size };
  if (statusFilter !== '') {
    const status = Number(statusFilter);
    if (status === 0 || status === 1 || status === 2) query.status = status;
  }
  return apiCall(adminClient.GET('/api/admin/inventory/stocktakes', { params: { query } }));
}

/** 盘点管理：列表筛选、新建盘点单、打开详情录入实盘并完成/取消盘点。 */
export default function StocktakesPage() {
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('inventory:stocktake');

  const [draftStatus, setDraftStatus] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const listQuery = useQuery({
    queryKey: ['admin', 'inventory', 'stocktakes', 'list', statusFilter, page, size],
    queryFn: () => fetchStocktakes(statusFilter, page, size),
  });

  const applyStatus = (nextStatus: string) => {
    const same = nextStatus === statusFilter;
    setDraftStatus(nextStatus);
    setStatusFilter(nextStatus);
    if (same) {
      if (page !== 1) setPage(1);
      else void listQuery.refetch();
    } else {
      setPage(1);
    }
  };

  const handleSearch = () => {
    applyStatus(draftStatus);
  };

  const handleReset = () => {
    applyStatus('');
  };

  const handlePaginationChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
  };

  const handleCreated = (detail: StocktakeDetailDto) => {
    setCreateOpen(false);
    queryClient.setQueryData(['admin', 'inventory', 'stocktakes', 'detail', detail.id], detail);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory', 'stocktakes', 'list'] });
    setDetailId(detail.id);
  };

  const columns: DataTableColumn<StocktakeItemDto>[] = [
    {
      key: 'stocktakeNo',
      title: '盘点单号',
      width: 190,
      render: (row) => (
        <span className="font-mono text-[13px] font-medium text-ink-900">{row.stocktakeNo}</span>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: (row) => (
        <StatusBadge map={STOCKTAKE_STATUS_MAP} value={row.status} size="sm" />
      ),
    },
    {
      key: 'itemCount',
      title: '明细数',
      width: 84,
      align: 'right',
      render: (row) => (
        <span className="text-ink-700 tabular-nums">{row.itemCount.toLocaleString('zh-CN')}</span>
      ),
    },
    {
      key: 'diffCount',
      title: '差异数',
      width: 84,
      align: 'right',
      render: (row) => (
        <span
          className={
            row.diffCount > 0
              ? 'font-semibold text-danger-600 tabular-nums'
              : 'text-ink-400 tabular-nums'
          }
        >
          {row.diffCount.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'remark',
      title: '备注',
      width: 200,
      render: (row) =>
        row.remark ? (
          <span className="block max-w-[200px] truncate text-sm text-ink-600" title={row.remark}>
            {row.remark}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'createdAt',
      title: '创建时间',
      width: 150,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600">
          {formatInventoryTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'finishedAt',
      title: '完成时间',
      width: 150,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600">
          {formatInventoryTime(row.finishedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 132,
      align: 'right',
      render: (row) => {
        const editable = row.status === 0 && canManage;
        return (
          <Button
            size="sm"
            variant={editable ? 'outline' : 'ghost'}
            leftIcon={<Icon name={editable ? 'edit' : 'eye'} size={14} />}
            onClick={() => setDetailId(row.id)}
          >
            {editable ? '录入盘点' : '查看详情'}
          </Button>
        );
      },
    },
  ];

  const showErrorState = listQuery.isError && !listQuery.data && !listQuery.isLoading;

  return (
    <div className="space-y-5">
      <PageHeader
        title="盘点管理"
        description="创建盘点单、录入实盘数量并处理库存差异"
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
                onClick={() => setCreateOpen(true)}
              >
                新建盘点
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
        <FormField label="盘点状态" htmlFor="stocktake-status-filter">
          <Select
            id="stocktake-status-filter"
            options={STOCKTAKE_STATUS_OPTIONS}
            value={draftStatus}
            onChange={(event) => setDraftStatus(event.target.value)}
          />
        </FormField>
      </FilterBar>

      {showErrorState ? (
        <QueryErrorState
          title="盘点单列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取盘点单列表，请稍后重试')}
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
            columnStorageKey="sylvie-admin-inventory-stocktakes-columns"
            title={
              listQuery.data
                ? `盘点单列表（共 ${listQuery.data.total.toLocaleString('zh-CN')} 条）`
                : '盘点单列表'
            }
            empty={
              <Empty
                size="sm"
                icon="clipboard-check"
                title="暂无盘点单"
                description="点击“新建盘点”创建盘点单，录入实盘数量并处理库存差异"
                action={
                  canManage ? (
                    <Button
                      size="sm"
                      leftIcon={<Icon name="plus" size={14} />}
                      onClick={() => setCreateOpen(true)}
                    >
                      新建盘点
                    </Button>
                  ) : undefined
                }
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

      <StocktakeDetailDrawer stocktakeId={detailId} onClose={() => setDetailId(null)} />

      {createOpen ? (
        <StocktakeCreateModal
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      ) : null}
    </div>
  );
}
