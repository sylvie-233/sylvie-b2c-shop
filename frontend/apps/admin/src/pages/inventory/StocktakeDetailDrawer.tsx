import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Empty,
  Icon,
  Input,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { QueryErrorState } from './QueryErrorState';
import {
  STOCKTAKE_STATUS_MAP,
  formatInventoryTime,
  formatSignedQty,
} from './inventoryConstants';

type StocktakeItemRowDto = components['schemas']['StocktakeItemRowDto'];
type StocktakeItemInput = components['schemas']['StocktakeItemInput'];

const INT32_MAX = 2147483647;

interface DraftRow extends StocktakeItemRowDto {
  raw: string;
  actual: number | null;
  diff: number | null;
}

export interface StocktakeDetailDrawerProps {
  stocktakeId: number | null;
  onClose: () => void;
}

function detailQueryKey(id: number | null) {
  return ['admin', 'inventory', 'stocktakes', 'detail', id] as const;
}

function parseActual(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 0 || value > INT32_MAX) return null;
  return value;
}

function DrawerSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="正在加载盘点单详情">
      <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-6 w-16" radius="lg" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
      <Skeleton className="h-12 w-full" radius="xl" />
      <Skeleton className="h-64 w-full" radius="xl" />
    </div>
  );
}

/** 盘点单详情抽屉：编辑实盘库存、自动计算差异、保存录入、完成或取消盘点。 */
export function StocktakeDetailDrawer({ stocktakeId, onClose }: StocktakeDetailDrawerProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('inventory:stocktake');

  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: detailQueryKey(stocktakeId),
    queryFn: () => {
      if (stocktakeId === null) throw new Error('盘点单不存在');
      return apiCall(
        adminClient.GET('/api/admin/inventory/stocktakes/{id}', {
          params: { path: { id: stocktakeId } },
        }),
      );
    },
    enabled: stocktakeId !== null,
    staleTime: 0,
  });

  const detail = detailQuery.data && detailQuery.data.id === stocktakeId ? detailQuery.data : undefined;

  const rows = useMemo<DraftRow[]>(() => {
    if (!detail) return [];
    return detail.items.map((item) => {
      const raw = drafts[item.id] ?? String(item.actualStock);
      const actual = parseActual(raw);
      return {
        ...item,
        raw,
        actual,
        diff: actual === null ? null : actual - item.systemStock,
      };
    });
  }, [detail, drafts]);

  const isDirty = useMemo(() => {
    if (!detail) return false;
    return detail.items.some((item) => {
      const raw = drafts[item.id];
      if (raw === undefined) return false;
      return raw.trim() !== String(item.actualStock);
    });
  }, [detail, drafts]);

  const invalidCount = rows.filter((row) => row.actual === null).length;
  const diffRowCount = rows.filter((row) => row.diff !== null && row.diff !== 0).length;
  const diffRows = rows.filter((row) => row.diff !== null && row.diff !== 0);

  useEffect(() => {
    if (stocktakeId === null) {
      setDrafts({});
      setActionError('');
      setFinishOpen(false);
      setCancelOpen(false);
      return;
    }
    if (!detail) return;
    if (isDirty) return;
    setDrafts(
      Object.fromEntries(detail.items.map((item) => [item.id, String(item.actualStock)])),
    );
    setActionError('');
  }, [stocktakeId, detail, isDirty]);

  const handleActualChange = (itemId: number, value: string) => {
    setDrafts((prev) => ({ ...prev, [itemId]: value }));
    if (actionError) setActionError('');
  };

  const buildInputs = ():
    | { ok: true; items: StocktakeItemInput[] }
    | { ok: false; message: string } => {
    if (!detail) return { ok: false, message: '盘点单数据尚未加载完成' };
    const inputs: StocktakeItemInput[] = [];
    for (const row of rows) {
      if (row.actual === null) {
        const label = row.productName || row.skuName || row.skuCode || `SKU #${row.skuId}`;
        return { ok: false, message: `“${label}”的实盘库存必须为 0 或正整数` };
      }
      inputs.push({ itemId: row.id, actualStock: row.actual });
    }
    return { ok: true, items: inputs };
  };

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleSave = async () => {
    if (!detail || detail.status !== 0 || saving) return;
    const built = buildInputs();
    if (!built.ok) {
      setActionError(built.message);
      toast.error(built.message);
      return;
    }
    setSaving(true);
    setActionError('');
    try {
      const updated = await apiCall(
        adminClient.PUT('/api/admin/inventory/stocktakes/{id}/items', {
          params: { path: { id: detail.id } },
          body: { items: built.items },
        }),
      );
      queryClient.setQueryData(detailQueryKey(updated.id), updated);
      setDrafts(
        Object.fromEntries(updated.items.map((item) => [item.id, String(item.actualStock)])),
      );
      await queryClient.invalidateQueries({
        queryKey: ['admin', 'inventory', 'stocktakes', 'list'],
      });
      toast.success('盘点结果已保存');
    } catch (error) {
      const message = getErrorMessage(error, '保存盘点结果失败，请稍后重试');
      setActionError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const openFinishConfirm = () => {
    if (!detail || detail.status !== 0) return;
    const built = buildInputs();
    if (!built.ok) {
      setActionError(built.message);
      toast.error(built.message);
      return;
    }
    setActionError('');
    setFinishOpen(true);
  };

  const handleFinishConfirm = async () => {
    if (!detail) return;
    const built = buildInputs();
    if (!built.ok) {
      setActionError(built.message);
      toast.error(built.message);
      throw new Error(built.message);
    }
    try {
      const updated = await apiCall(
        adminClient.POST('/api/admin/inventory/stocktakes/{id}/finish', {
          params: { path: { id: detail.id } },
          body: { items: built.items },
        }),
      );
      queryClient.setQueryData(detailQueryKey(updated.id), updated);
      setDrafts(
        Object.fromEntries(updated.items.map((item) => [item.id, String(item.actualStock)])),
      );
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['admin', 'inventory', 'stocktakes', 'list'],
        }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'inventory', 'stocks'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'inventory', 'alerts'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'inventory', 'logs'] }),
      ]);
      toast.success('盘点已完成，差异数量已写入库存');
    } catch (error) {
      const message = getErrorMessage(error, '完成盘点失败，请稍后重试');
      setActionError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleCancelConfirm = async () => {
    if (!detail) return;
    try {
      const updated = await apiCall(
        adminClient.POST('/api/admin/inventory/stocktakes/{id}/cancel', {
          params: { path: { id: detail.id } },
        }),
      );
      queryClient.setQueryData(detailQueryKey(updated.id), updated);
      setDrafts(
        Object.fromEntries(updated.items.map((item) => [item.id, String(item.actualStock)])),
      );
      setActionError('');
      await queryClient.invalidateQueries({
        queryKey: ['admin', 'inventory', 'stocktakes', 'list'],
      });
      toast.success('盘点单已取消');
    } catch (error) {
      const message = getErrorMessage(error, '取消盘点失败，请稍后重试');
      setActionError(message);
      toast.error(message);
      throw error;
    }
  };

  const columns: DataTableColumn<DraftRow>[] = [
    {
      key: 'product',
      title: '商品 / SKU',
      width: 260,
      render: (row) => (
        <div className="max-w-[260px]">
          <p className="line-clamp-2 text-sm font-medium text-ink-900" title={row.productName}>
            {row.productName || `商品 #${row.skuId}`}
          </p>
          <p
            className="mt-0.5 truncate text-xs text-ink-500"
            title={`${row.skuName || '默认规格'}${row.skuCode ? ` · ${row.skuCode}` : ''}`}
          >
            {row.skuName || '默认规格'}
            {row.skuCode ? ` · ${row.skuCode}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'systemStock',
      title: '系统库存',
      width: 90,
      align: 'right',
      render: (row) => (
        <span className="font-medium text-ink-900 tabular-nums">
          {row.systemStock.toLocaleString('zh-CN')}
        </span>
      ),
    },
    {
      key: 'actualStock',
      title: '实盘库存',
      width: 132,
      align: 'right',
      render: (row) => {
        if (detail?.status !== 0 || !canManage) {
          return (
            <span className="font-medium text-ink-900 tabular-nums">
              {(row.actual ?? row.actualStock).toLocaleString('zh-CN')}
            </span>
          );
        }
        return (
          <div className="flex flex-col items-end gap-1">
            <Input
              size="sm"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              invalid={row.actual === null}
              value={row.raw}
              aria-label={`${row.productName || `SKU #${row.skuId}`} 实盘库存`}
              disabled={saving}
              onChange={(event) => handleActualChange(row.id, event.target.value)}
              className="w-24 text-right tabular-nums"
            />
            {row.actual === null ? (
              <span className="text-[11px] text-danger-600">请输入非负整数</span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'diff',
      title: '差异',
      width: 96,
      align: 'right',
      render: (row) => {
        if (row.diff === null) {
          return <span className="text-xs text-danger-600">—</span>;
        }
        return (
          <span
            className={cn(
              'font-semibold tabular-nums',
              row.diff > 0
                ? 'text-success-600'
                : row.diff < 0
                  ? 'text-danger-600'
                  : 'text-ink-500',
            )}
            title={row.diff > 0 ? '盘盈' : row.diff < 0 ? '盘亏' : '无差异'}
          >
            {formatSignedQty(row.diff)}
          </span>
        );
      },
    },
  ];

  const loading = stocktakeId !== null && detailQuery.isLoading && !detail;
  const errorNoData = Boolean(stocktakeId !== null && detailQuery.isError && !detail);
  const displayDiffCount = detail?.status === 0 ? diffRowCount : (detail?.diffCount ?? 0);

  return (
    <>
      <Drawer
        open={stocktakeId !== null && !finishOpen && !cancelOpen}
        onClose={handleClose}
        title="盘点详情"
        description={
          detail
            ? `盘点单 ${detail.stocktakeNo}`
            : stocktakeId !== null
              ? `盘点单 #${stocktakeId}`
              : undefined
        }
        size="xl"
        closeOnOverlayClick={!saving}
        closeOnEscape={!saving}
        footer={
          detail ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="outline" onClick={handleClose} disabled={saving}>
                关闭
              </Button>
              {detail.status === 0 && canManage ? (
                <>
                  <Button
                    variant="outline"
                    className="text-danger-600 hover:border-danger-300 hover:bg-danger-50"
                    disabled={saving}
                    onClick={() => setCancelOpen(true)}
                  >
                    取消盘点
                  </Button>
                  <Button
                    variant="outline"
                    loading={saving}
                    disabled={saving || !isDirty}
                    onClick={() => void handleSave()}
                  >
                    保存录入
                  </Button>
                  <Button loading={saving} disabled={saving} onClick={openFinishConfirm}>
                    完成盘点
                  </Button>
                </>
              ) : null}
            </div>
          ) : undefined
        }
      >
        {loading ? (
          <DrawerSkeleton />
        ) : errorNoData ? (
          <QueryErrorState
            compact
            title="盘点单详情加载失败"
            message={getErrorMessage(detailQuery.error, '无法获取盘点单详情，请稍后重试')}
            code={getApiErrorCode(detailQuery.error)}
            onRetry={() => void detailQuery.refetch()}
            retrying={detailQuery.isFetching}
          />
        ) : detail ? (
          <div className="space-y-4">
            {detailQuery.isError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="alert-circle" size={16} className="shrink-0" />
                  <span className="break-words">
                    刷新失败：{getErrorMessage(detailQuery.error)}
                  </span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  loading={detailQuery.isFetching}
                  onClick={() => void detailQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : null}

            <section className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold text-ink-900">
                    {detail.stocktakeNo}
                  </p>
                  <p className="mt-1 text-xs text-ink-500">
                    创建人：{detail.operatorId > 0 ? `管理员 #${detail.operatorId}` : '系统'}
                  </p>
                </div>
                <StatusBadge map={STOCKTAKE_STATUS_MAP} value={detail.status} dot />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-ink-500">明细数</dt>
                  <dd className="mt-1 font-medium text-ink-900 tabular-nums">
                    {detail.itemCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">差异数</dt>
                  <dd
                    className={cn(
                      'mt-1 font-medium tabular-nums',
                      displayDiffCount > 0 ? 'text-danger-600' : 'text-ink-900',
                    )}
                  >
                    {displayDiffCount}
                    {detail.status === 0 && invalidCount > 0
                      ? `（另 ${invalidCount} 行待填写）`
                      : ''}
                    {detail.status === 0 && isDirty && invalidCount === 0 ? '（未保存）' : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">创建时间</dt>
                  <dd className="mt-1 text-ink-800">{formatInventoryTime(detail.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">完成时间</dt>
                  <dd className="mt-1 text-ink-800">{formatInventoryTime(detail.finishedAt)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-ink-500">备注</dt>
                  <dd className="mt-1 break-words text-ink-800">{detail.remark || '—'}</dd>
                </div>
              </dl>
            </section>

            {detail.status === 0 ? (
              canManage ? (
                <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-sm text-info-700">
                  <span className="flex min-w-0 items-start gap-2">
                    <Icon name="info" size={16} className="mt-0.5 shrink-0" />
                    <span className="leading-6">
                      录入实盘库存后差异自动计算（差异 = 实盘库存 − 系统库存）。可先保存继续核对；完成盘点后将按差异自动调整库存，且不可撤销。
                    </span>
                  </span>
                  {isDirty ? (
                    <Tag tone="warning" variant="soft" size="sm" dot>
                      有未保存修改
                    </Tag>
                  ) : (
                    <Tag tone="neutral" variant="soft" size="sm">
                      已与系统同步
                    </Tag>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-sm text-warning-700">
                  <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
                  <span className="leading-6">
                    当前账号没有盘点操作权限（inventory:stocktake），仅可查看盘点明细。
                  </span>
                </div>
              )
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface px-3.5 py-3 text-sm text-ink-600">
                <Icon name="info" size={16} className="mt-0.5 shrink-0 text-ink-400" />
                <span className="leading-6">
                  {detail.status === 1
                    ? '该盘点单已完成，差异数量已在完成时写入库存流水，明细仅供查看。'
                    : '该盘点单已取消，已录入的实盘数据未生效，明细仅供查看。'}
                </span>
              </div>
            )}

            <div>
              <DataTable
                columns={columns}
                data={rows}
                rowKey="id"
                minWidth={620}
                showColumnSettings={false}
                title={`盘点明细（共 ${rows.length} 行）`}
                rowClassName={(row) =>
                  row.diff !== null && row.diff !== 0 ? 'bg-warning-50/40' : ''
                }
                empty={
                  <Empty
                    size="sm"
                    icon="clipboard-check"
                    title="暂无盘点明细"
                    description="该盘点单没有可盘点的明细行"
                  />
                }
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
              <span>
                共 {rows.length} 行，差异 {diffRowCount} 行
                {invalidCount > 0 ? `，待修正 ${invalidCount} 行` : ''}
              </span>
              {detail.status === 0 ? <span>实盘库存请填写 0 或正整数</span> : null}
            </div>

            {actionError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700"
              >
                <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
                <span className="break-words">{actionError}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title="完成盘点？"
        description="完成后将按各 SKU 的差异数量自动调整库存，盘点单不可再编辑或取消。"
        tone="warning"
        confirmText="确认完成盘点"
        onConfirm={handleFinishConfirm}
      >
        {detail ? (
          <div className="space-y-2 rounded-xl bg-ink-50 p-3">
            <p className="text-sm text-ink-700">
              盘点单：
              <span className="font-mono font-medium text-ink-900">{detail.stocktakeNo}</span>
            </p>
            <p className="text-sm text-ink-700">
              明细 {rows.length} 行，其中差异 {diffRowCount} 行，将写入库存流水。
            </p>
            {diffRows.length > 0 ? (
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-ink-200 bg-surface p-2 text-xs">
                {diffRows.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-3">
                    <span
                      className="min-w-0 truncate text-ink-700"
                      title={row.productName || `SKU #${row.skuId}`}
                    >
                      {row.productName || `SKU #${row.skuId}`}
                      {row.skuName ? ` / ${row.skuName}` : ''}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 font-semibold tabular-nums',
                        (row.diff ?? 0) > 0 ? 'text-success-600' : 'text-danger-600',
                      )}
                    >
                      {formatSignedQty(row.diff ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-500">
                所有明细实盘与系统库存一致，完成盘点不会调整库存。
              </p>
            )}
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="取消盘点单？"
        description="取消后该盘点单将标记为“已取消”，已录入的实盘数据不会生效且无法恢复。"
        tone="danger"
        confirmText="确认取消盘点"
        onConfirm={handleCancelConfirm}
      >
        {detail ? (
          <div className="rounded-xl bg-ink-50 p-3">
            <p className="text-sm text-ink-700">
              盘点单：
              <span className="font-mono font-medium text-ink-900">{detail.stocktakeNo}</span>
            </p>
            {isDirty ? (
              <p className="mt-1 text-xs text-warning-700">当前有未保存的实盘录入，取消后将一并丢弃。</p>
            ) : null}
          </div>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

export default StocktakeDetailDrawer;
