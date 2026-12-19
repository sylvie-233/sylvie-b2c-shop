import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Input,
  Modal,
  Select,
  Textarea,
  cn,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { STOCK_ADJUST_TYPE_OPTIONS } from './inventoryConstants';

type StockItemDto = components['schemas']['StockItemDto'];

type AdjustChangeType = '0' | '1' | '6';

const MAX_QTY = 2147483647;

export interface StockAdjustModalProps {
  stock: StockItemDto;
  onClose: () => void;
}

function StockStat({ label, value, tone }: { label: string; value: number; tone?: 'warning' }) {
  return (
    <div className="rounded-xl border border-ink-100 bg-surface px-3 py-2">
      <p className="text-[11px] text-ink-500">{label}</p>
      <p
        className={cn(
          'mt-0.5 text-base font-semibold tabular-nums',
          tone === 'warning' ? 'text-warning-700' : 'text-ink-900',
        )}
      >
        {value.toLocaleString('zh-CN')}
      </p>
    </div>
  );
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

/**
 * 库存调整弹窗：
 * - 0 入库：数量为正整数，增加在库总量；
 * - 1 出库：数量为正整数，不超过可用库存；
 * - 6 盘点调整：数量为有符号增量（可正可负），调整后可用库存不得为负。
 */
export function StockAdjustModal({ stock, onClose }: StockAdjustModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [changeType, setChangeType] = useState<AdjustChangeType>('0');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ quantity?: string; reason?: string }>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const numericType: 0 | 1 | 6 = changeType === '0' ? 0 : changeType === '1' ? 1 : 6;
  const trimmedQty = quantity.trim();
  const parsedQty = /^[+-]?\d+$/.test(trimmedQty) ? Number(trimmedQty) : NaN;
  const isQtyInteger =
    Number.isSafeInteger(parsedQty) && Math.abs(parsedQty) <= MAX_QTY;

  let preview: { afterStock: number; afterAvailable: number } | null = null;
  if (isQtyInteger) {
    if (numericType === 0 && parsedQty > 0) {
      preview = { afterStock: stock.stock + parsedQty, afterAvailable: stock.available + parsedQty };
    } else if (numericType === 1 && parsedQty > 0 && parsedQty <= stock.available) {
      preview = { afterStock: stock.stock - parsedQty, afterAvailable: stock.available - parsedQty };
    } else if (numericType === 6 && parsedQty !== 0 && stock.available + parsedQty >= 0) {
      preview = { afterStock: stock.stock + parsedQty, afterAvailable: stock.available + parsedQty };
    }
  }

  const typeHint =
    numericType === 0
      ? '入库将增加在库总量，数量需为正整数。'
      : numericType === 1
        ? `出库将减少在库总量，数量需为正整数且不能超过当前可用库存（${stock.available}）。`
        : `盘点调整按有符号增量调整在库总量：正数增加、负数减少；调整后可用库存不能为负（当前可用 ${stock.available}）。`;

  const quantityHint =
    numericType === 6
      ? '填写有符号增量，例如 -3 表示盘亏 3 件、5 表示盘盈 5 件'
      : '填写正整数，例如 10';

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const validate = (): { ok: true; value: number } | { ok: false } => {
    const nextErrors: { quantity?: string; reason?: string } = {};
    let value = NaN;

    if (!trimmedQty) {
      nextErrors.quantity = '请输入调整数量';
    } else if (!/^[+-]?\d+$/.test(trimmedQty)) {
      nextErrors.quantity = '数量必须为整数';
    } else {
      value = Number(trimmedQty);
      if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_QTY) {
        nextErrors.quantity = '数量超出有效范围';
      } else if (numericType !== 6 && value <= 0) {
        nextErrors.quantity = '入库/出库数量必须为正整数';
      } else if (numericType === 6 && value === 0) {
        nextErrors.quantity = '盘点调整数量不能为 0';
      } else if (numericType === 1 && value > stock.available) {
        nextErrors.quantity = `出库数量不能超过可用库存（${stock.available}）`;
      } else if (numericType === 6 && stock.available + value < 0) {
        nextErrors.quantity = `调整后可用库存不能为负（当前可用 ${stock.available}）`;
      }
    }

    const reasonText = reason.trim();
    if (!reasonText) {
      nextErrors.reason = '请填写调整原因';
    } else if (reasonText.length > 255) {
      nextErrors.reason = '调整原因不能超过 255 个字符';
    }

    setErrors(nextErrors);
    if (nextErrors.quantity || nextErrors.reason) return { ok: false };
    return { ok: true, value };
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const result = validate();
    if (!result.ok) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      await apiCall(
        adminClient.POST('/api/admin/inventory/stocks/adjust', {
          body: {
            skuId: stock.skuId,
            changeType: numericType,
            quantity: result.value,
            reason: reason.trim(),
          },
        }),
      );
      await queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      toast.success(
        `已调整「${stock.productName || stock.skuName || stock.skuCode || `SKU #${stock.skuId}`}」库存`,
      );
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '库存调整失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="调整库存"
      description={`${stock.productName || `商品 #${stock.productId}`} · ${stock.skuName || '默认规格'}${stock.skuCode ? ` · ${stock.skuCode}` : ''}`}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      showCloseButton={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            取消
          </Button>
          <Button loading={submitting} onClick={() => void handleSubmit()}>
            确认调整
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-ink-200 bg-ink-50/70 p-3">
          <p className="text-xs font-medium text-ink-500">当前库存</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StockStat label="在库总量" value={stock.stock} />
            <StockStat label="锁定数量" value={stock.lockedStock} />
            <StockStat
              label="可用库存"
              value={stock.available}
              tone={stock.lowStock ? 'warning' : undefined}
            />
            <StockStat label="预警阈值" value={stock.lowStockThreshold} />
          </div>
        </div>

        <FormField label="调整类型" required htmlFor="stock-adjust-type" hint={typeHint}>
          <Select
            id="stock-adjust-type"
            options={STOCK_ADJUST_TYPE_OPTIONS}
            value={changeType}
            onChange={(event) => {
              setChangeType(event.target.value as AdjustChangeType);
              setErrors((prev) => ({ ...prev, quantity: undefined }));
              setSubmitError('');
            }}
          />
        </FormField>

        <FormField
          label="调整数量"
          required
          htmlFor="stock-adjust-quantity"
          error={errors.quantity}
          hint={errors.quantity ? undefined : quantityHint}
        >
          <Input
            id="stock-adjust-quantity"
            type="number"
            step={1}
            inputMode="numeric"
            invalid={Boolean(errors.quantity)}
            placeholder={numericType === 6 ? '如 -3 或 5' : '请输入正整数'}
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value);
              if (errors.quantity) setErrors((prev) => ({ ...prev, quantity: undefined }));
              setSubmitError('');
            }}
          />
        </FormField>

        {preview ? (
          <div className="rounded-xl border border-ink-200 bg-surface px-3 py-2.5 text-xs text-ink-600">
            调整后预计：在库{' '}
            <span className="font-semibold text-ink-900 tabular-nums">
              {preview.afterStock.toLocaleString('zh-CN')}
            </span>
            ，可用{' '}
            <span
              className={cn(
                'font-semibold tabular-nums',
                preview.afterAvailable <= stock.lowStockThreshold
                  ? 'text-warning-700'
                  : 'text-ink-900',
              )}
            >
              {preview.afterAvailable.toLocaleString('zh-CN')}
            </span>
            {preview.afterAvailable <= stock.lowStockThreshold ? '（将低于预警阈值）' : ''}
          </div>
        ) : null}

        <FormField
          label="调整原因"
          required
          htmlFor="stock-adjust-reason"
          error={errors.reason}
        >
          <Textarea
            id="stock-adjust-reason"
            rows={3}
            maxLength={255}
            invalid={Boolean(errors.reason)}
            placeholder="请填写调整原因，如：采购入库、仓库损耗、盘点差异等"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (errors.reason) setErrors((prev) => ({ ...prev, reason: undefined }));
              setSubmitError('');
            }}
          />
        </FormField>
        <div className="-mt-2 text-right text-xs text-ink-400">{reason.length}/255</div>
        {submitError ? <InlineAlert>{submitError}</InlineAlert> : null}
      </div>
    </Modal>
  );
}

export default StockAdjustModal;
