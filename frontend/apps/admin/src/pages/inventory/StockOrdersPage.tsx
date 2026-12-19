import { useMemo, useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Modal,
  SearchInput,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';

type StockOrderDto = components['schemas']['StockOrderDto'];
type PageStockOrderDto = components['schemas']['PageStockOrderDto'];
type StockOrderDetailDto = components['schemas']['StockOrderDetailDto'];
type StockItemDto = components['schemas']['StockItemDto'];
type PageStockItemDto = components['schemas']['PageStockItemDto'];

const TYPE_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: '0', label: '入库单' },
  { value: '1', label: '出库单' },
];
const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '待确认' },
  { value: '1', label: '已确认' },
  { value: '2', label: '已取消' },
];

const STATUS_MAP = {
  0: { label: '待确认', tone: 'warning' as const, color: '#d97706' },
  1: { label: '已确认', tone: 'success' as const, color: '#059669' },
  2: { label: '已取消', tone: 'neutral' as const, color: '#78716c' },
};

interface DraftItem {
  skuId: number;
  skuCode: string;
  productName: string;
  skuName: string;
  available: number;
  quantity: number;
}

/** 入库 / 出库单：创建多商品单据，确认后批量变更库存并写流水。 */
export default function StockOrdersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('inventory:order');

  const [draft, setDraft] = useState({ keyword: '', type: '', status: '' });
  const [applied, setApplied] = useState({ keyword: '', type: '', status: '' });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [createOpen, setCreateOpen] = useState(false);
  const [orderType, setOrderType] = useState('0');
  const [remark, setRemark] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [skuKeyword, setSkuKeyword] = useState('');
  const [skuQueryKeyword, setSkuQueryKeyword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [actionTarget, setActionTarget] = useState<{ order: StockOrderDto; action: 'confirm' | 'cancel' } | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin', 'inventory', 'stock-orders', applied, page, size],
    queryFn: () =>
      apiCall<PageStockOrderDto>(
        adminClient.GET('/api/admin/inventory/stock-orders', {
          params: {
            query: {
              keyword: applied.keyword.trim() || undefined,
              type: applied.type === '' ? undefined : Number(applied.type),
              status: applied.status === '' ? undefined : Number(applied.status),
              page,
              size,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'inventory', 'stock-orders', 'detail', detailId],
    queryFn: () =>
      apiCall<StockOrderDetailDto>(
        adminClient.GET('/api/admin/inventory/stock-orders/{id}', {
          params: { path: { id: detailId ?? 0 } },
        }),
      ),
    enabled: detailId !== null,
  });

  const skuSearchQuery = useQuery({
    queryKey: ['admin', 'inventory', 'stock-orders', 'sku-search', skuQueryKeyword],
    queryFn: () =>
      apiCall<PageStockItemDto>(
        adminClient.GET('/api/admin/inventory/stocks', {
          params: {
            query: { keyword: skuQueryKeyword || undefined, page: 1, size: 20 },
          },
        }),
      ),
    enabled: createOpen && skuQueryKeyword !== '',
  });

  const resetCreate = () => {
    setOrderType('0');
    setRemark('');
    setItems([]);
    setSkuKeyword('');
    setSkuQueryKeyword('');
  };

  const addSku = (stock: StockItemDto) => {
    if (items.some((item) => item.skuId === stock.skuId)) {
      toast.info('该 SKU 已在明细中');
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        skuId: stock.skuId,
        skuCode: stock.skuCode,
        productName: stock.productName,
        skuName: stock.skuName,
        available: stock.available,
        quantity: 1,
      },
    ]);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    if (items.length === 0) {
      toast.error('请至少添加一个商品');
      return;
    }
    if (items.some((item) => item.quantity <= 0)) {
      toast.error('商品数量必须大于 0');
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiCall<StockOrderDetailDto>(
        adminClient.POST('/api/admin/inventory/stock-orders', {
          body: {
            type: Number(orderType),
            remark: remark.trim(),
            items: items.map((item) => ({ skuId: item.skuId, quantity: item.quantity })),
          },
        }),
      );
      toast.success(`${created.typeText} ${created.orderNo} 已创建`);
      setCreateOpen(false);
      resetCreate();
      await queryClient.invalidateQueries({ queryKey: ['admin', 'inventory', 'stock-orders'] });
      setDetailId(created.id);
    } catch (error) {
      toast.error(getErrorMessage(error, '创建单据失败'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async () => {
    if (!actionTarget) return;
    const { order, action } = actionTarget;
    try {
      if (action === 'confirm') {
        await apiCall<StockOrderDetailDto>(
          adminClient.POST('/api/admin/inventory/stock-orders/{id}/confirm', {
            params: { path: { id: order.id } },
          }),
        );
        toast.success(`单据 ${order.orderNo} 已确认，库存已更新`);
      } else {
        await apiCall<StockOrderDetailDto>(
          adminClient.POST('/api/admin/inventory/stock-orders/{id}/cancel', {
            params: { path: { id: order.id } },
          }),
        );
        toast.success(`单据 ${order.orderNo} 已取消`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '操作失败'));
      throw error;
    }
  };

  const columns = useMemo<DataTableColumn<StockOrderDto>[]>(
    () => [
      {
        key: 'orderNo',
        title: '单据编号',
        width: 190,
        render: (row) => (
          <button
            type="button"
            className="font-mono text-xs font-medium text-brand-600 hover:underline"
            onClick={() => setDetailId(row.id)}
          >
            {row.orderNo}
          </button>
        ),
      },
      {
        key: 'type',
        title: '类型',
        width: 100,
        render: (row) => (
          <Tag tone={row.type === 0 ? 'success' : 'warning'} variant="soft" size="sm">
            {row.typeText}
          </Tag>
        ),
      },
      {
        key: 'status',
        title: '状态',
        width: 96,
        render: (row) => <StatusBadge meta={STATUS_MAP[row.status as 0 | 1 | 2] ?? STATUS_MAP[0]} size="sm" />,
      },
      {
        key: 'items',
        title: '明细 / 数量',
        width: 120,
        render: (row) => (
          <span className="text-sm text-ink-700">
            {row.itemCount} 条 · {row.totalQuantity} 件
          </span>
        ),
      },
      {
        key: 'remark',
        title: '备注',
        width: 220,
        render: (row) => (
          <span className="block max-w-[220px] truncate text-xs text-ink-600" title={row.remark}>
            {row.remark || '—'}
          </span>
        ),
      },
      {
        key: 'createdAt',
        title: '创建时间',
        width: 150,
        render: (row) => (
          <span className="text-xs whitespace-nowrap text-ink-600">
            {formatDateTime(row.createdAt)}
          </span>
        ),
      },
      {
        key: 'actions',
        title: '操作',
        width: 170,
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setDetailId(row.id)}>
              详情
            </Button>
            {canManage && row.status === 0 ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setActionTarget({ order: row, action: 'confirm' })}
                >
                  确认
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setActionTarget({ order: row, action: 'cancel' })}
                >
                  取消
                </Button>
              </>
            ) : null}
          </div>
        ),
      },
    ],
    [canManage],
  );

  const detail = detailQuery.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="入出库单"
        description="简化入库/出库单据：选择商品与数量并确认后批量变更库存、写入流水；入库将触发到货提醒通知"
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
                onClick={() => {
                  resetCreate();
                  setCreateOpen(true);
                }}
              >
                新建单据
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={() => {
          setPage(1);
          setApplied({ ...draft });
        }}
        onReset={() => {
          setDraft({ keyword: '', type: '', status: '' });
          setApplied({ keyword: '', type: '', status: '' });
          setPage(1);
        }}
        loading={listQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="stock-order-keyword">
          <SearchInput
            id="stock-order-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="单据编号 / 备注"
          />
        </FormField>
        <FormField label="类型" htmlFor="stock-order-type">
          <Select
            id="stock-order-type"
            options={TYPE_OPTIONS}
            value={draft.type}
            onChange={(event) => setDraft((prev) => ({ ...prev, type: event.target.value }))}
          />
        </FormField>
        <FormField label="状态" htmlFor="stock-order-status">
          <Select
            id="stock-order-status"
            options={STATUS_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      <Card className="p-4 sm:p-5">
        <DataTable
          title={listQuery.data ? `单据列表（共 ${listQuery.data.total} 张）` : '单据列表'}
          columns={columns}
          data={listQuery.data?.list ?? []}
          rowKey="id"
          loading={listQuery.isLoading}
          minWidth={1040}
          showColumnSettings
          columnStorageKey="admin-stock-orders-columns"
          pagination={{
            page,
            size,
            total: listQuery.data?.total ?? 0,
            onChange: (nextPage, nextSize) => {
              setPage(nextSize && nextSize !== size ? 1 : nextPage);
              setSize(nextSize ?? size);
            },
            pageSizeOptions: [10, 20, 50],
          }}
          empty={
            <Empty
              icon="boxes"
              title="暂无入库/出库单"
              description="新建入库单或出库单，确认后批量调整库存"
            />
          }
        />
      </Card>

      {/* 新建单据 */}
      <Modal
        open={createOpen}
        onClose={submitting ? () => undefined : () => setCreateOpen(false)}
        title="新建入库/出库单"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={submitting}>
              取消
            </Button>
            <Button type="submit" form="stock-order-form" loading={submitting}>
              创建单据
            </Button>
          </>
        }
      >
        <form id="stock-order-form" className="space-y-4" onSubmit={handleCreate}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="单据类型" required>
              <Select
                value={orderType}
                options={[
                  { value: '0', label: '入库单（增加库存）' },
                  { value: '1', label: '出库单（减少库存）' },
                ]}
                onChange={(event) => setOrderType(event.target.value)}
              />
            </FormField>
            <FormField label="备注">
              <Input
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
                maxLength={255}
                placeholder="如 采购到货 / 报损出库"
              />
            </FormField>
          </div>

          <FormField label="添加商品" hint="按商品名称 / SKU 编码搜索，点击加入明细">
            <SearchInput
              value={skuKeyword}
              onChange={setSkuKeyword}
              onSearch={() => setSkuQueryKeyword(skuKeyword.trim())}
              placeholder="输入商品名称或 SKU 编码后回车"
            />
          </FormField>

          {skuQueryKeyword !== '' ? (
            <div className="max-h-40 overflow-y-auto rounded-xl border border-ink-200">
              {skuSearchQuery.isLoading ? (
                <p className="px-3 py-3 text-xs text-ink-500">搜索中...</p>
              ) : (skuSearchQuery.data?.list ?? []).length === 0 ? (
                <p className="px-3 py-3 text-xs text-ink-500">未找到匹配的 SKU</p>
              ) : (
                <ul className="divide-y divide-ink-100">
                  {(skuSearchQuery.data?.list ?? []).map((stock) => (
                    <li key={stock.skuId}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-ink-50"
                        onClick={() => addSku(stock)}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-ink-800">
                            {stock.productName} {stock.skuName}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-ink-400">
                            {stock.skuCode} · 可用 {stock.available}
                          </span>
                        </span>
                        <Icon name="plus" size={15} className="shrink-0 text-brand-600" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <div className="rounded-xl border border-ink-200">
            {items.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-ink-400">尚未添加商品明细</p>
            ) : (
              <ul className="divide-y divide-ink-100">
                {items.map((item) => (
                  <li key={item.skuId} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink-800">
                        {item.productName} {item.skuName}
                      </p>
                      <p className="truncate font-mono text-[11px] text-ink-400">
                        {item.skuCode} · 当前可用 {item.available}
                      </p>
                    </div>
                    <Input
                      type="number"
                      min={1}
                      value={item.quantity}
                      className="w-24"
                      aria-label="数量"
                      onChange={(event) =>
                        setItems((prev) =>
                          prev.map((row) =>
                            row.skuId === item.skuId
                              ? { ...row, quantity: Math.max(1, Number(event.target.value) || 1) }
                              : row,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setItems((prev) => prev.filter((row) => row.skuId !== item.skuId))}
                    >
                      移除
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </form>
      </Modal>

      {/* 单据详情 */}
      <Modal
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title={detail ? `${detail.typeText} ${detail.orderNo}` : '单据详情'}
        size="lg"
      >
        {detailQuery.isLoading || !detail ? (
          <p className="py-8 text-center text-sm text-ink-500">加载中...</p>
        ) : detailQuery.isError ? (
          <p className="py-8 text-center text-sm text-ink-500">
            {getErrorMessage(detailQuery.error, '单据详情加载失败')}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge meta={STATUS_MAP[detail.status as 0 | 1 | 2] ?? STATUS_MAP[0]} />
              <Tag tone={detail.type === 0 ? 'success' : 'warning'} variant="soft" size="sm">
                {detail.typeText}
              </Tag>
              <span className="text-ink-500">创建于 {formatDateTime(detail.createdAt)}</span>
              {detail.confirmedAt ? (
                <span className="text-ink-500">确认于 {formatDateTime(detail.confirmedAt)}</span>
              ) : null}
            </div>
            {detail.remark ? (
              <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">备注：{detail.remark}</p>
            ) : null}
            <div className="overflow-hidden rounded-xl border border-ink-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-ink-50 text-xs text-ink-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">商品 / 规格</th>
                    <th className="px-3 py-2 font-medium">SKU 编码</th>
                    <th className="px-3 py-2 text-right font-medium">数量</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {detail.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2 text-ink-800">
                        {item.productName} {item.skuName}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-ink-600">{item.skuCode}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-ink-800">
                        {item.quantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={actionTarget !== null}
        onClose={() => setActionTarget(null)}
        tone={actionTarget?.action === 'confirm' ? 'default' : 'danger'}
        title={actionTarget?.action === 'confirm' ? '确认单据并变更库存？' : '确认取消单据？'}
        description={
          actionTarget
            ? actionTarget.action === 'confirm'
              ? `确认后将按${actionTarget.order.typeText}明细批量${actionTarget.order.type === 0 ? '增加' : '减少'}库存并写入流水，操作不可撤销。`
              : `取消后单据 ${actionTarget.order.orderNo} 不会影响库存，且不可恢复。`
            : ''
        }
        confirmText={actionTarget?.action === 'confirm' ? '确认执行' : '取消单据'}
        onConfirm={handleAction}
      />
    </div>
  );
}
