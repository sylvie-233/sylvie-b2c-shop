import { useState } from 'react';
import { ConfirmDialog, FormField, Icon, Textarea, useToast } from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { formatDateTimeOrDash } from '../financeMeta';
import type { InvoiceDto } from '../types';

const REMARK_MAX_LENGTH = 255;

export interface InvoiceRedFlushDialogProps {
  invoice: InvoiceDto;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

/** 发票红冲二次确认弹窗：可填写备注，确认后不可恢复。 */
export function InvoiceRedFlushDialog({
  invoice,
  onClose,
  onSuccess,
}: InvoiceRedFlushDialogProps) {
  const toast = useToast();
  const [remark, setRemark] = useState(invoice.remark ?? '');
  const [remarkError, setRemarkError] = useState<string | undefined>();

  const handleConfirm = async () => {
    const trimmed = remark.trim();
    if (trimmed.length > REMARK_MAX_LENGTH) {
      setRemarkError(`红冲备注不能超过 ${REMARK_MAX_LENGTH} 字`);
      throw new Error('红冲备注过长');
    }

    try {
      await apiCall<InvoiceDto>(
        adminClient.PUT('/api/admin/finance/invoices/{id}/red-flush', {
          params: { path: { id: invoice.id } },
          body: { remark: trimmed },
        }),
      );
      toast.success(`发票 ${invoice.invoiceNo} 已红冲`);
      await onSuccess();
    } catch (error) {
      toast.error(getErrorMessage(error, '发票红冲失败，请稍后重试'));
      throw error;
    }
  };

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={handleConfirm}
      title="发票红冲"
      description="红冲后发票状态将变更为「已红冲」，且不可恢复，请确认信息无误"
      confirmText="确认红冲"
      cancelText="取消"
      tone="danger"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50/70 p-3.5 text-sm text-danger-700">
          <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
          <p>
            即将对发票{' '}
            <span className="font-mono font-semibold">{invoice.invoiceNo}</span>{' '}
            执行红冲，请确认该操作符合财务规范。
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border border-ink-100 bg-ink-50/60 p-3.5 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">发票抬头</dt>
            <dd className="mt-0.5 font-medium break-all text-ink-900">{invoice.title}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">开票金额</dt>
            <dd className="mt-0.5 font-semibold text-ink-900 tabular-nums">
              {formatMoney(invoice.amount)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">订单号</dt>
            <dd className="mt-0.5 font-mono text-xs break-all text-ink-800">
              {invoice.orderNo || '—'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">开票时间</dt>
            <dd className="mt-0.5 text-xs text-ink-800">
              {formatDateTimeOrDash(invoice.invoicedAt)}
            </dd>
          </div>
        </dl>

        <FormField
          label="红冲备注"
          htmlFor="invoice-red-flush-remark"
          error={remarkError}
          hint={`可选，最多 ${REMARK_MAX_LENGTH} 字；将更新发票备注字段`}
        >
          <Textarea
            id="invoice-red-flush-remark"
            rows={3}
            maxLength={REMARK_MAX_LENGTH}
            value={remark}
            invalid={Boolean(remarkError)}
            placeholder="填写红冲原因或备注（可选）"
            onChange={(event) => {
              setRemark(event.target.value);
              if (remarkError) setRemarkError(undefined);
            }}
          />
        </FormField>
      </div>
    </ConfirmDialog>
  );
}

export default InvoiceRedFlushDialog;
