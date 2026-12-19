import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { QueryErrorState } from './QueryErrorState';
import { StockAdjustModal } from './StockAdjustModal';
import { useCategoryOptions } from './categories';
import { LOW_STOCK_MAP } from './inventoryConstants';

type StockItemDto = components['schemas']['StockItemDto'];
type PageStockItemDto = components['schemas']['PageStockItemDto'];

interface StockFilterState {
  keyword: string;
  categoryId: string;
  lowStockOnly: string;
}

const EMPTY_FILTERS: StockFilterState = {
  keyword: '',
  categoryId: '',
  lowStockOnly: '',
};

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const LOW_STOCK_FILTER_OPTIONS = [
  { value: '', label: '全部库存' },
  { value: 'true', label: '仅看低库存' },
];

function sameFilters(a: StockFilterState, b: StockFilterState): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function fetchStocks(
  filters: StockFilterState,
  page: number,
  size: number,
): Promise<PageStockItemDto> {
  const query: {
    keyword?: string;
    categoryId?: number;
    lowStockOnly?: boolean;
    page: number;
    size: number;
  } = { page, size };

  const keyword = filters.keyword.trim();
  if (keyword) query.keyword = keyword;
  if (filters.categoryId.trim() !== '') {
    const categoryId = Number(filters.categoryId);
    if (Number.isInteger(categoryId) && categoryId > 0) query.categoryId = categoryId;
  }
  if (filters.lowStockOnly === 'true') query.lowStockOnly = true;

  return apiCall(adminClient.GET('/api/admin/inventory/stocks', { params: { query } }));
}

async function fetchAlerts(): Promise<StockItemDto[]> {
  return apiCall(adminClient.GET('/api/admin/inventory/alerts'));
}

/** 库存查询：低库存预警摘要、筛选分页查看 SKU 库存，并支持入库/出库/盘点调整。 */
export default function StocksPage() {
  const { hasPerm } = useAdminPerm();
  const canAdjust = hasPerm('inventory:adjust');
  const canViewCategories = hasPerm('category:view');
  const [searchParams] = useSearchParams();

  const [draft, setDraft] = useState<StockFilterState>(() => ({
    keyword: '',
    categoryId: '',
    lowStockOnly: searchParams.get('lowStock') === '1' ? 'true' : '',
  }));
  const [filters, setFilters] = useState<StockFilterState>(() => ({
    keyword: '',
    categoryId: '',
    lowStockOnly: searchParams.get('lowStock') === '1' ? 'true' : '',
  }));
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [adjustTarget, setAdjustTarget] = useState<StockItemDto | null>(null);

  const categoriesQuery = useCategoryOptions(canViewCategories);
  const categoryOptions = useMemo(
    () => [
      { value: '', label: '全部类目' },
      ...categoriesQuery.flat.map((item) => ({ value: String(item.id), label: item.label })),
    ],
    [categoriesQuery.flat],
  );

  const listQuery = useQuery({
    queryKey: ['admin', 'inventory', 'stocks', 'list', filters, page, size],
    queryFn: () => fetchStocks(filters, page, size),
  });

  const alertsQuery = useQuery({
    queryKey: ['admin', 'inventory', 'alerts'],
    queryFn: fetchAlerts,
    staleTime: 30_000,
  });

  const alerts = alertsQuery.data ?? [];
  const alertCount = alerts.length;
  const previewAlerts = alerts.slice(0, 4);
  const useCategorySelect = canViewCategories && !categoriesQuery.isError;

  const applyFilters = (next: StockFilterState) => {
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
    applyFilters({
      ...draft,
      keyword: draft.keyword.trim(),
      categoryId: draft.categoryId.trim(),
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

  const toggleLowStockOnly = (enabled: boolean) => {
    applyFilters({ ...filters, lowStockOnly: enabled ? 'true' : '' });
  };

  const columns: DataTableColumn<StockItemDto>[] = [
    {
      key: 'product',
      title: '商品',
      width: 240,
      render: (row) => (
        <div className="flex max-w-[240px] items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
            {row.imageUrl ? (
              <img
                src={row.imageUrl}
                alt={row.productName || row.skuName || '商品图片'}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-ink-400">
                <Icon name="package" size={18} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="line-clamp-2 text-sm font-medium text-ink-900"
              title={row.productName}
            >
              {row.productName || `商品 #${row.productId}`}
            </p>
            <p className="mt-0.5 truncate text-xs text-ink-500" title={row.skuName}>
              {row.skuName || '默认规格'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'skuCode',
      title: 'SKU 编码',
      width: 118,
      render: (row) =>
        row.skuCode ? (
          <span className="font-mono text-xs text-ink-700">{row.skuCode}</span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'category',
      title: '类目',
      width: 98,
      render: (row) => {
        if (!row.categoryId) return <span className="text-ink-400">—</span>;
        const categoryName = categoriesQuery.nameById.get(row.categoryId);
        return (
          <span className="text-xs text-ink-700" title={categoryName}>
            {categoryName ?? `类目 #${row.categoryId}`}
          </span>
        );
      },
    },
    {
      key: 'stock',
      title: '总库存',
      width: 78,
      align: 'right',
      render: (row) => (
        <span className="font-medium text-ink-900 tabular-nums">
          {row.stock.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'lockedStock',
      title: '锁定',
      width: 70,
      align: 'right',
      render: (row) => (
        <span
          className={cn(
            'tabular-nums',
            row.lockedStock > 0 ? 'font-medium text-warning-700' : 'text-ink-500',
          )}
        >
          {row.lockedStock.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'available',
      title: '可用',
      width: 78,
      align: 'right',
      render: (row) => (
        <span
          className={cn(
            'font-semibold tabular-nums',
            row.lowStock ? 'text-danger-600' : 'text-ink-900',
          )}
        >
          {row.available.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'lowStockThreshold',
      title: '预警阈值',
      width: 82,
      align: 'right',
      render: (row) => (
        <span className="text-ink-600 tabular-nums">
          {row.lowStockThreshold.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 90,
      render: (row) => (
        <StatusBadge map={LOW_STOCK_MAP} value={String(row.lowStock)} size="sm" />
      ),
    },
    {
      key: 'salesCount',
      title: '销量',
      width: 70,
      align: 'right',
      render: (row) => (
        <span className="text-ink-700 tabular-nums">
          {row.salesCount.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 120,
      align: 'right',
      render: (row) =>
        canAdjust ? (
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Icon name="sliders" size={13} />}
            onClick={() => setAdjustTarget(row)}
          >
            调整库存
          </Button>
        ) : (
          <span className="text-xs text-ink-400">—</span>
        ),
    },
  ];

  const showErrorState = listQuery.isError && !listQuery.data && !listQuery.isLoading;

  return (
    <div className="space-y-5">
      <PageHeader
        title="库存查询"
        description="查看 SKU 实时库存、预占情况与低库存预警，并支持手工调整库存"
      />

      {/* 低库存预警摘要 */}
      <Card
        className={cn(
          alertCount > 0 && !alertsQuery.isError
            ? 'border-warning-200 bg-warning-50/60'
            : 'border-ink-200/80',
        )}
      >
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className={cn(
                  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                  alertsQuery.isError
                    ? 'bg-danger-50 text-danger-600'
                    : alertCount > 0
                      ? 'bg-warning-100 text-warning-700'
                      : 'bg-success-50 text-success-600',
                )}
              >
                <Icon
                  name={alertCount > 0 || alertsQuery.isError ? 'alert-circle' : 'check-circle'}
                  size={20}
                />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-ink-900">低库存预警</h2>
                  {alertsQuery.isLoading ? (
                    <Skeleton className="h-5 w-28" radius="lg" />
                  ) : alertsQuery.isError ? (
                    <Tag tone="danger" variant="soft" size="sm">
                      加载失败
                    </Tag>
                  ) : alertCount > 0 ? (
                    <Tag tone="warning" variant="soft" size="sm" dot>
                      {alertCount} 个 SKU 需补货
                    </Tag>
                  ) : (
                    <Tag tone="success" variant="soft" size="sm" dot>
                      库存充足
                    </Tag>
                  )}
                </div>
                {alertsQuery.isLoading ? (
                  <Skeleton className="mt-2 h-4 w-72 max-w-full" />
                ) : alertsQuery.isError ? (
                  <p className="mt-1 text-sm break-words text-danger-700">
                    预警信息加载失败：{getErrorMessage(alertsQuery.error)}
                  </p>
                ) : alertCount > 0 ? (
                  <>
                    <p className="mt-1 text-sm text-ink-600">
                      以下 SKU 可用库存已不高于预警阈值，请及时补货或调整库存：
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {previewAlerts.map((item) => (
                        <Tag key={item.skuId} tone="warning" variant="soft" size="sm">
                          {item.productName || `SKU #${item.skuId}`}
                          {item.skuName ? ` / ${item.skuName}` : ''} · 可用 {item.available} / 阈值{' '}
                          {item.lowStockThreshold}
                        </Tag>
                      ))}
                      {alertCount > previewAlerts.length ? (
                        <Tag tone="neutral" variant="soft" size="sm">
                          +{alertCount - previewAlerts.length} 个
                        </Tag>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-ink-600">
                    当前所有 SKU 可用库存均高于预警阈值，暂无补货提醒。
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {alertsQuery.isError ? (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="refresh" size={14} />}
                  loading={alertsQuery.isFetching}
                  onClick={() => void alertsQuery.refetch()}
                >
                  重试预警
                </Button>
              ) : null}
              {filters.lowStockOnly === 'true' ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toggleLowStockOnly(false)}
                >
                  查看全部库存
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    alertsQuery.isLoading || alertsQuery.isError || alertCount === 0
                  }
                  onClick={() => toggleLowStockOnly(true)}
                >
                  仅看低库存
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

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
            onClick={() => {
              void listQuery.refetch();
              void alertsQuery.refetch();
            }}
          >
            刷新
          </Button>
        }
      >
        <FormField label="关键词" htmlFor="stock-keyword">
          <SearchInput
            id="stock-keyword"
            placeholder="商品名 / SKU 名 / 编码"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            onSearch={handleSearch}
          />
        </FormField>
        <FormField label="类目" htmlFor="stock-category">
          {useCategorySelect ? (
            <Select
              id="stock-category"
              options={categoryOptions}
              value={draft.categoryId}
              disabled={categoriesQuery.isLoading}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, categoryId: event.target.value }))
              }
            />
          ) : (
            <Input
              id="stock-category"
              type="number"
              min={1}
              inputMode="numeric"
              placeholder="类目 ID，如 9"
              value={draft.categoryId}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, categoryId: event.target.value }))
              }
            />
          )}
        </FormField>
        <FormField label="库存状态" htmlFor="stock-low-filter">
          <Select
            id="stock-low-filter"
            options={LOW_STOCK_FILTER_OPTIONS}
            value={draft.lowStockOnly}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, lowStockOnly: event.target.value }))
            }
          />
        </FormField>
      </FilterBar>

      {showErrorState ? (
        <QueryErrorState
          title="库存列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取库存列表，请稍后重试')}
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
            rowKey="skuId"
            minWidth={1080}
            showColumnSettings
            columnStorageKey="sylvie-admin-inventory-stocks-columns"
            title={
              listQuery.data
                ? `库存列表（共 ${listQuery.data.total.toLocaleString('zh-CN')} 个 SKU）`
                : '库存列表'
            }
            rowClassName={(row) => (row.lowStock ? 'bg-warning-50/40' : '')}
            empty={
              <Empty
                size="sm"
                icon="boxes"
                title="暂无库存数据"
                description="没有符合条件的 SKU 库存，调整筛选条件后重试"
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

      {adjustTarget ? (
        <StockAdjustModal stock={adjustTarget} onClose={() => setAdjustTarget(null)} />
      ) : null}
    </div>
  );
}
