import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Empty,
  FormField,
  Icon,
  Input,
  Modal,
  Select,
  Tag,
  cn,
  useToast,
} from '@sylvie/ui';
import type { components } from '@sylvie/api-client';
import { EXPRESS_COMPANIES } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { EXPRESS_COMPANY_OPTIONS, type AdminOrderItemDto } from './orderMeta';

type BatchDeliverResponse = components['schemas']['BatchDeliverResponse'];

const FORM_ID = 'batch-deliver-form';
const MAX_ROWS = 200;

interface BatchDeliverRow {
  key: string;
  orderNo: string;
  companyCode: string;
  trackingNo: string;
  remark: string;
}

type BatchRowField = keyof Omit<BatchDeliverRow, 'key'>;
type RowErrors = Partial<Record<BatchRowField, string>>;

/** 订单列表行级「发货」快捷带入的初始值 */
export interface BatchDeliverSeed {
  orderNo?: string;
  companyCode?: string;
  trackingNo?: string;
  remark?: string;
}

let rowSeq = 0;

function createRow(seed?: BatchDeliverSeed): BatchDeliverRow {
  rowSeq += 1;
  return {
    key: `batch-row-${rowSeq}`,
    orderNo: seed?.orderNo ?? '',
    companyCode: seed?.companyCode ?? '',
    trackingNo: seed?.trackingNo ?? '',
    remark: seed?.remark ?? '',
  };
}

export interface BatchDeliverModalProps {
  /** 预填行（如从列表行操作进入时带入该订单号）；不传则默认一行空白 */
  initialRows?: BatchDeliverSeed[];
  /** 当前页订单，用于「带入当前页待发货订单」快捷填充 */
  pendingOrders?: AdminOrderItemDto[];
  onClose: () => void;
}

/** 批量发货：动态行录入，逐单独立处理并展示成功/失败结果，失败项可修改后重试。 */
export function BatchDeliverModal({
  initialRows,
  pendingOrders = [],
  onClose,
}: BatchDeliverModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [rows, setRows] = useState<BatchDeliverRow[]>(() => {
    if (initialRows && initialRows.length > 0) {
      return initialRows.slice(0, MAX_ROWS).map((seed) => createRow(seed));
    }
    return [createRow()];
  });
  const [errors, setErrors] = useState<Record<string, RowErrors>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BatchDeliverResponse | null>(null);

  const deliverableOrders = useMemo(
    () => pendingOrders.filter((order) => order.orderStatus === 1),
    [pendingOrders],
  );

  const updateRow = (key: string, field: BatchRowField, value: string) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
    setErrors((prev) => {
      if (!prev[key]?.[field]) return prev;
      const nextRow = { ...prev[key] };
      delete nextRow[field];
      return { ...prev, [key]: nextRow };
    });
    if (globalError) setGlobalError(null);
    if (submitError) setSubmitError(null);
  };

  const addRow = () => {
    if (rows.length >= MAX_ROWS) {
      toast.warning(`单次批量发货最多 ${MAX_ROWS} 单`);
      return;
    }
    setRows((prev) => [...prev, createRow()]);
    setSubmitError(null);
  };

  const removeRow = (key: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.key !== key)));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const fillDeliverable = () => {
    if (deliverableOrders.length === 0) {
      toast.info('当前页没有待发货订单');
      return;
    }
    const existing = new Set(rows.map((row) => row.orderNo.trim()).filter(Boolean));
    const toAdd = deliverableOrders.filter((order) => !existing.has(order.orderNo));
    if (toAdd.length === 0) {
      toast.info('当前页待发货订单已全部在列表中');
      return;
    }
    if (rows.length + toAdd.length > MAX_ROWS) {
      toast.warning(`单次批量发货最多 ${MAX_ROWS} 单`);
      return;
    }
    setRows((prev) => {
      const isSingleBlank =
        prev.length === 1 &&
        !prev[0].orderNo.trim() &&
        !prev[0].companyCode &&
        !prev[0].trackingNo.trim() &&
        !prev[0].remark.trim();
      const base = isSingleBlank ? [] : prev;
      return [...base, ...toAdd.map((order) => createRow({ orderNo: order.orderNo }))];
    });
    setErrors({});
    setGlobalError(null);
    setSubmitError(null);
  };

  const validateRows = (): {
    ok: boolean;
    rowErrors: Record<string, RowErrors>;
    message?: string;
  } => {
    const rowErrors: Record<string, RowErrors> = {};
    const orderNoMap = new Map<string, string[]>();
    const trackingMap = new Map<string, string[]>();

    for (const row of rows) {
      const rowErr: RowErrors = {};
      const orderNo = row.orderNo.trim();
      const trackingNo = row.trackingNo.trim();

      if (!orderNo) rowErr.orderNo = '请输入订单号';
      if (!row.companyCode) rowErr.companyCode = '请选择快递公司';
      if (!trackingNo) rowErr.trackingNo = '请输入物流单号';
      else if (trackingNo.length > 64) rowErr.trackingNo = '物流单号不能超过 64 字';
      if (row.remark.trim().length > 255) rowErr.remark = '备注不能超过 255 字';

      if (Object.keys(rowErr).length > 0) rowErrors[row.key] = rowErr;

      if (orderNo) {
        const keys = orderNoMap.get(orderNo) ?? [];
        keys.push(row.key);
        orderNoMap.set(orderNo, keys);
      }
      if (trackingNo) {
        const keys = trackingMap.get(trackingNo) ?? [];
        keys.push(row.key);
        trackingMap.set(trackingNo, keys);
      }
    }

    for (const keys of orderNoMap.values()) {
      if (keys.length > 1) {
        for (const key of keys) {
          rowErrors[key] = { ...rowErrors[key], orderNo: '订单号在列表中重复' };
        }
      }
    }
    for (const keys of trackingMap.values()) {
      if (keys.length > 1) {
        for (const key of keys) {
          rowErrors[key] = { ...rowErrors[key], trackingNo: '物流单号在列表中重复' };
        }
      }
    }

    if (rows.length === 0) {
      return { ok: false, rowErrors, message: '请至少添加一条发货信息' };
    }
    if (rows.length > MAX_ROWS) {
      return { ok: false, rowErrors, message: `单次批量发货最多 ${MAX_ROWS} 单` };
    }
    if (Object.keys(rowErrors).length > 0) {
      return { ok: false, rowErrors, message: '请检查并修正标红的发货信息后重试' };
    }
    return { ok: true, rowErrors };
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const validation = validateRows();
    setErrors(validation.rowErrors);
    setGlobalError(validation.message ?? null);
    setSubmitError(null);
    if (!validation.ok) return;

    const items = rows.map((row) => {
      const company = EXPRESS_COMPANIES.find((item) => item.code === row.companyCode);
      return {
        orderNo: row.orderNo.trim(),
        expressCompanyCode: row.companyCode,
        expressCompanyName: company?.label ?? row.companyCode,
        trackingNo: row.trackingNo.trim(),
        remark: row.remark.trim() || undefined,
      };
    });

    setSubmitting(true);
    try {
      const response = await apiCall<BatchDeliverResponse>(
        adminClient.POST('/api/admin/orders/batch-deliver', { body: { items } }),
      );
      setResult(response);
      setErrors({});
      setGlobalError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      if (response.failCount === 0) {
        toast.success(`批量发货成功，共 ${response.successCount} 单`);
      } else {
        toast.warning(
          `批量发货完成：成功 ${response.successCount} 单，失败 ${response.failCount} 单`,
        );
      }
    } catch (error) {
      const message = getErrorMessage(error, '批量发货失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForNext = () => {
    setRows([createRow()]);
    setResult(null);
    setErrors({});
    setGlobalError(null);
    setSubmitError(null);
  };

  const retryFailed = () => {
    if (!result) return;
    const failedOrderNos = new Set(
      result.results.filter((item) => !item.success && item.orderNo).map((item) => item.orderNo),
    );
    const next = rows
      .filter((row) => failedOrderNos.has(row.orderNo.trim()))
      .map((row) => ({ ...row, key: createRow().key }));
    setRows(next.length > 0 ? next : [createRow()]);
    setResult(null);
    setErrors({});
    setGlobalError(null);
    setSubmitError(null);
  };

  if (result) {
    const total = result.successCount + result.failCount;
    return (
      <Modal
        open
        onClose={onClose}
        title="批量发货结果"
        description={`共提交 ${total} 单 · 成功 ${result.successCount} 单 · 失败 ${result.failCount} 单`}
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              关闭
            </Button>
            {result.failCount > 0 ? (
              <Button onClick={retryFailed}>修改失败项</Button>
            ) : (
              <Button onClick={resetForNext}>继续发货</Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="success" variant="soft" icon="check-circle">
              成功 {result.successCount} 单
            </Tag>
            {result.failCount > 0 ? (
              <Tag tone="danger" variant="soft" icon="x-circle">
                失败 {result.failCount} 单
              </Tag>
            ) : (
              <Tag tone="neutral" variant="soft" icon="info">
                全部发货成功
              </Tag>
            )}
          </div>

          {result.results.length === 0 ? (
            <Empty
              size="sm"
              icon="file-text"
              title="暂无发货结果"
              description="没有可展示的处理结果"
            />
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-200">
              {result.results.map((item, index) => (
                <li
                  key={`${item.orderNo}-${index}`}
                  className={cn(
                    'flex flex-wrap items-start gap-3 px-4 py-3 text-sm',
                    !item.success && 'bg-danger-50/50',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                      item.success
                        ? 'bg-success-50 text-success-600'
                        : 'bg-danger-50 text-danger-600',
                    )}
                  >
                    <Icon name={item.success ? 'check' : 'x'} size={12} strokeWidth={3} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[13px] font-medium text-ink-900">
                      {item.orderNo || '（空订单号）'}
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 text-xs leading-5 break-words',
                        item.success ? 'text-ink-500' : 'text-danger-700',
                      )}
                    >
                      {item.success ? item.message || '发货成功' : item.message || '发货失败'}
                    </p>
                  </div>
                  <Tag tone={item.success ? 'success' : 'danger'} variant="soft" size="sm">
                    {item.success ? '成功' : '失败'}
                  </Tag>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="批量发货"
      description="逐条填写待发货订单的快递信息，单次最多 200 单；单条失败不影响其他订单。"
      size="xl"
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            loading={submitting}
            leftIcon={<Icon name="truck" size={15} />}
          >
            确认发货（{rows.length} 单）
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Icon name="plus" size={14} />}
              onClick={addRow}
              disabled={submitting || rows.length >= MAX_ROWS}
            >
              添加一行
            </Button>
            {deliverableOrders.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Icon name="truck" size={14} />}
                onClick={fillDeliverable}
                disabled={submitting}
              >
                带入当前页待发货订单（{deliverableOrders.length}）
              </Button>
            ) : null}
          </div>
          <span className="text-xs text-ink-500 tabular-nums">
            已添加 {rows.length} / {MAX_ROWS} 单
          </span>
        </div>

        {globalError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3 py-2.5 text-xs leading-5 text-warning-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{globalError}</span>
          </div>
        ) : null}

        <div className="space-y-3">
          {rows.map((row, index) => {
            const rowErr = errors[row.key] ?? {};
            return (
              <div key={row.key} className="rounded-xl border border-ink-200 bg-surface p-3.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-ink-100 text-[11px] text-ink-600 tabular-nums">
                      {index + 1}
                    </span>
                    第 {index + 1} 单
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    leftIcon={<Icon name="trash" size={13} />}
                    onClick={() => removeRow(row.key)}
                    disabled={submitting || rows.length <= 1}
                  >
                    移除
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FormField
                    label="订单号"
                    required
                    htmlFor={`batch-orderNo-${row.key}`}
                    error={rowErr.orderNo}
                  >
                    <Input
                      id={`batch-orderNo-${row.key}`}
                      value={row.orderNo}
                      onChange={(event) => updateRow(row.key, 'orderNo', event.target.value)}
                      placeholder="请输入订单号"
                      invalid={Boolean(rowErr.orderNo)}
                      disabled={submitting}
                    />
                  </FormField>
                  <FormField
                    label="快递公司"
                    required
                    htmlFor={`batch-company-${row.key}`}
                    error={rowErr.companyCode}
                  >
                    <Select
                      id={`batch-company-${row.key}`}
                      value={row.companyCode}
                      options={EXPRESS_COMPANY_OPTIONS}
                      onChange={(event) => updateRow(row.key, 'companyCode', event.target.value)}
                      invalid={Boolean(rowErr.companyCode)}
                      disabled={submitting}
                    />
                  </FormField>
                  <FormField
                    label="物流单号"
                    required
                    htmlFor={`batch-tracking-${row.key}`}
                    error={rowErr.trackingNo}
                  >
                    <Input
                      id={`batch-tracking-${row.key}`}
                      value={row.trackingNo}
                      onChange={(event) => updateRow(row.key, 'trackingNo', event.target.value)}
                      placeholder="请输入物流单号"
                      maxLength={64}
                      invalid={Boolean(rowErr.trackingNo)}
                      disabled={submitting}
                    />
                  </FormField>
                  <FormField label="备注" htmlFor={`batch-remark-${row.key}`} error={rowErr.remark}>
                    <Input
                      id={`batch-remark-${row.key}`}
                      value={row.remark}
                      onChange={(event) => updateRow(row.key, 'remark', event.target.value)}
                      placeholder="选填，最多 255 字"
                      maxLength={255}
                      invalid={Boolean(rowErr.remark)}
                      disabled={submitting}
                    />
                  </FormField>
                </div>
              </div>
            );
          })}
        </div>

        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2.5 text-xs leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{submitError}</span>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

export default BatchDeliverModal;
