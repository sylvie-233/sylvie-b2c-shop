import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Checkbox,
  DataTable,
  Empty,
  Icon,
  Modal,
  Radio,
  SearchInput,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';

type StockItemDto = components['schemas']['StockItemDto'];
type PageStockItemDto = components['schemas']['PageStockItemDto'];
type StocktakeDetailDto = components['schemas']['StocktakeDetailDto'];

const PICKER_PAGE_SIZE = 8;

type CreateMode = 'all' | 'selected';

export interface StocktakeCreateModalProps {
  onClose: () => void;
  onCreated: (detail: StocktakeDetailDto) => void;
}

function InlineAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="mt-3 flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2.5 text-sm text-danger-700"
    >
      <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
      <span className="break-words">{children}</span>
    </div>
  );
}

async function fetchPickerStocks(
  keyword: string,
  page: number,
): Promise<PageStockItemDto> {
  const query: { keyword?: string; page: number; size: number } = {
    page,
    size: PICKER_PAGE_SIZE,
  };
  if (keyword) query.keyword = keyword;
  return apiCall(adminClient.GET('/api/admin/inventory/stocks', { params: { query } }));
}

/** 新建盘点单：盘点全部有库存 SKU，或搜索并多选指定 SKU。 */
export function StocktakeCreateModal({ onClose, onCreated }: StocktakeCreateModalProps) {
  const toast = useToast();

  const [mode, setMode] = useState<CreateMode>('all');
  const [keywordDraft, setKeywordDraft] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Map<number, StockItemDto>>(() => new Map());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const stocksQuery = useQuery({
    queryKey: ['admin', 'inventory', 'stocks', 'picker', appliedKeyword, page],
    queryFn: () => fetchPickerStocks(appliedKeyword, page),
    enabled: mode === 'selected',
    staleTime: 15_000,
  });

  const pageList = stocksQuery.data?.list ?? [];
  const selectedList = Array.from(selected.values());
  const allPageSelected =
    pageList.length > 0 && pageList.every((stock) => selected.has(stock.skuId));
  const somePageSelected =
    !allPageSelected && pageList.some((stock) => selected.has(stock.skuId));

  const applyKeyword = (nextKeyword: string) => {
    const normalized = nextKeyword.trim();
    const same = normalized === appliedKeyword;
    setKeywordDraft(normalized);
    setAppliedKeyword(normalized);
    if (same) {
      if (page !== 1) setPage(1);
      else void stocksQuery.refetch();
    } else {
      setPage(1);
    }
  };

  const toggleStock = (stock: StockItemDto) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(stock.skuId)) next.delete(stock.skuId);
      else next.set(stock.skuId, stock);
      return next;
    });
  };

  const toggleCurrentPage = () => {
    setSelected((prev) => {
      const next = new Map(prev);
      const allSelected =
        pageList.length > 0 && pageList.every((stock) => next.has(stock.skuId));
      if (allSelected) {
        for (const stock of pageList) next.delete(stock.skuId);
      } else {
        for (const stock of pageList) next.set(stock.skuId, stock);
      }
      return next;
    });
  };

  const removeSelected = (skuId: number) => {
    setSelected((prev) => {
      if (!prev.has(skuId)) return prev;
      const next = new Map(prev);
      next.delete(skuId);
      return next;
    });
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (mode === 'selected' && selected.size === 0) {
      setSubmitError('请至少选择一个需要盘点的 SKU');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const skuIds = mode === 'selected' ? Array.from(selected.keys()) : undefined;
      const detail = await apiCall(
        adminClient.POST('/api/admin/inventory/stocktakes', {
          body: skuIds ? { skuIds } : {},
        }),
      );
      toast.success(`盘点单 ${detail.stocktakeNo} 已创建`);
      onCreated(detail);
    } catch (error) {
      const message = getErrorMessage(error, '创建盘点单失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const pickerColumns: DataTableColumn<StockItemDto>[] = [
    {
      key: 'select',
      title: (
        <Checkbox
          checked={allPageSelected}
          indeterminate={somePageSelected}
          disabled={pageList.length === 0}
          onChange={toggleCurrentPage}
          aria-label="全选本页 SKU"
        />
      ),
      width: 46,
      render: (row) => (
        <Checkbox
          checked={selected.has(row.skuId)}
          onChange={() => toggleStock(row)}
          aria-label={`选择 ${row.productName || `SKU #${row.skuId}`}`}
        />
      ),
    },
    {
      key: 'product',
      title: '商品 / SKU',
      render: (row) => (
        <div className="flex max-w-[360px] items-center gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
            {row.imageUrl ? (
              <img
                src={row.imageUrl}
                alt={row.productName || row.skuName || '商品图片'}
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
            <p className="truncate text-sm font-medium text-ink-900" title={row.productName}>
              {row.productName || `商品 #${row.productId}`}
            </p>
            <p className="mt-0.5 truncate text-xs text-ink-500" title={row.skuName}>
              {row.skuName || '默认规格'}
              {row.skuCode ? ` · ${row.skuCode}` : ` · SKU #${row.skuId}`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'available',
      title: '可用库存',
      width: 96,
      align: 'right',
      render: (row) => (
        <span
          className={cn(
            'font-medium tabular-nums',
            row.lowStock ? 'text-warning-700' : 'text-ink-900',
          )}
        >
          {row.available.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'stock',
      title: '在库总量',
      width: 96,
      align: 'right',
      render: (row) => (
        <span className="text-ink-600 tabular-nums">{row.stock.toLocaleString('zh-CN')}</span>
      ),
    },
  ];

  const pickerEmpty = stocksQuery.isError ? (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <p className="max-w-md text-sm break-words text-danger-700">
        库存列表加载失败：{getErrorMessage(stocksQuery.error)}
      </p>
      <Button
        variant="outline"
        size="sm"
        leftIcon={<Icon name="refresh" size={14} />}
        loading={stocksQuery.isFetching}
        onClick={() => void stocksQuery.refetch()}
      >
        重试
      </Button>
    </div>
  ) : (
    <Empty
      size="sm"
      icon="boxes"
      title="暂无可选 SKU"
      description={
        appliedKeyword ? '没有匹配关键词的库存 SKU，换个关键词试试' : '暂无可盘点的库存 SKU'
      }
    />
  );

  return (
    <Modal
      open
      onClose={handleClose}
      title="新建盘点单"
      description="可选择盘点全部有库存 SKU，或指定部分 SKU 生成盘点明细"
      size="xl"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      showCloseButton={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            取消
          </Button>
          <Button
            loading={submitting}
            disabled={mode === 'selected' && selected.size === 0}
            onClick={() => void handleSubmit()}
          >
            {mode === 'selected' && selected.size > 0
              ? `开始盘点（${selected.size} 个 SKU）`
              : '开始盘点'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div
            className={cn(
              'rounded-xl border p-3 transition-colors',
              mode === 'all'
                ? 'border-brand-500 bg-brand-50/50'
                : 'border-ink-200 hover:border-ink-300',
            )}
          >
            <Radio
              name="stocktake-mode"
              value="all"
              checked={mode === 'all'}
              disabled={submitting}
              onChange={() => setMode('all')}
              label={<span className="font-medium text-ink-900">盘点全部 SKU</span>}
              description="为当前全部有库存的 SKU 生成盘点明细"
            />
          </div>
          <div
            className={cn(
              'rounded-xl border p-3 transition-colors',
              mode === 'selected'
                ? 'border-brand-500 bg-brand-50/50'
                : 'border-ink-200 hover:border-ink-300',
            )}
          >
            <Radio
              name="stocktake-mode"
              value="selected"
              checked={mode === 'selected'}
              disabled={submitting}
              onChange={() => setMode('selected')}
              label={<span className="font-medium text-ink-900">指定 SKU 盘点</span>}
              description="从库存列表中搜索并勾选一个或多个 SKU"
            />
          </div>
        </div>

        {mode === 'all' ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-sm text-info-700">
            <Icon name="info" size={16} className="mt-0.5 shrink-0" />
            <span className="leading-6">
              系统将为当前全部有库存的 SKU 生成盘点明细，实盘库存默认等于系统库存；创建后可在盘点详情中录入实盘数量。
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchInput
                placeholder="搜索商品名 / SKU 名 / 编码"
                value={keywordDraft}
                onChange={setKeywordDraft}
                onSearch={applyKeyword}
                disabled={submitting}
              />
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  leftIcon={<Icon name="rotate-ccw" size={15} />}
                  disabled={submitting}
                  onClick={() => applyKeyword('')}
                >
                  重置
                </Button>
                <Button
                  leftIcon={<Icon name="search" size={15} />}
                  disabled={submitting}
                  onClick={() => applyKeyword(keywordDraft)}
                >
                  搜索
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-ink-50/70 px-3.5 py-2.5">
              <span className="text-sm text-ink-700">
                已选{' '}
                <span className="font-semibold text-brand-600 tabular-nums">{selected.size}</span>{' '}
                个 SKU
                {selected.size > 0 ? '（跨页保留选择）' : ''}
              </span>
              {selected.size > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Icon name="trash" size={14} />}
                  disabled={submitting}
                  onClick={() => setSelected(new Map())}
                >
                  清空已选
                </Button>
              ) : null}
            </div>

            {selectedList.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedList.slice(0, 6).map((item) => (
                  <Tag
                    key={item.skuId}
                    tone="brand"
                    variant="soft"
                    size="sm"
                    closable
                    onClose={() => removeSelected(item.skuId)}
                  >
                    {item.productName || `SKU #${item.skuId}`}
                    {item.skuName ? ` / ${item.skuName}` : ''}
                  </Tag>
                ))}
                {selectedList.length > 6 ? (
                  <Tag tone="neutral" variant="soft" size="sm">
                    +{selectedList.length - 6} 个
                  </Tag>
                ) : null}
              </div>
            ) : null}

            <DataTable
              columns={pickerColumns}
              data={pageList}
              loading={stocksQuery.isLoading || stocksQuery.isFetching}
              rowKey="skuId"
              minWidth={560}
              showColumnSettings={false}
              skeletonRows={5}
              empty={pickerEmpty}
              pagination={
                stocksQuery.data
                  ? {
                      page,
                      size: PICKER_PAGE_SIZE,
                      total: stocksQuery.data.total,
                      onChange: (nextPage) => setPage(nextPage),
                      pageSizeOptions: [PICKER_PAGE_SIZE],
                      showSizeChanger: false,
                    }
                  : undefined
              }
            />
          </div>
        )}

        {submitError ? <InlineAlert>{submitError}</InlineAlert> : null}
      </div>
    </Modal>
  );
}

export default StocktakeCreateModal;
