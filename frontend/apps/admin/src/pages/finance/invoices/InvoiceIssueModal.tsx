import { useState } from 'react';
import { Button, FormField, Modal, Textarea, useToast } from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { formatDateTimeOrDash } from '../financeMeta';
import type { InvoiceDto, InvoiceRemarkRequest } from '../types';

const REMARK_MAX_LENGTH = 255;

export interface InvoiceIssueModalProps {
  invoice: InvoiceDto;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

/** 开具发票弹窗：仅待开票可用，可填写备注，开具时间由后端记录。 */
export function InvoiceIssueModal({ invoice, onClose, onSuccess }: InvoiceIssueModalProps) {
  const toast = useToast();
  const [remark, setRemark] = useState(invoice.remark ?? '');
  const [remarkError, setRemarkError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    const trimmed = remark.trim();
    if (trimmed.length > REMARK_MAX_LENGTH) {
      setRemarkError(`备注不能超过 ${REMARK_MAX_LENGTH} 字`);
      return;
    }

    const body: InvoiceRemarkRequest = { remark: trimmed };
    setSubmitting(true);
    try {
      await apiCall<InvoiceDto>(
        adminClient.PUT('/api/admin/finance/invoices/{id}/issue', {
          params: { path: { id: invoice.id } },
          body,
        }),
      );
      toast.success(`发票 ${invoice.invoiceNo} 已开具`);
      await onSuccess();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, '开具发票失败，请稍后重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="开具发票"

      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={handleClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="invoice-issue-form" size="md" loading={submitting}>
            确认开具
          </Button>
        </>
      }
    >
      <form
        id="invoice-issue-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-4"
      >
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-ink-100 bg-ink-50/60 p-4 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">发票号</dt>
            <dd className="mt-0.5 font-mono text-[13px] font-medium break-all text-ink-900">
              {invoice.invoiceNo}
            </dd>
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
            <dt className="text-xs text-ink-500">接收邮箱</dt>
            <dd className="mt-0.5 text-xs break-all text-ink-800">{invoice.email || '—'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">发票抬头</dt>
            <dd className="mt-0.5 break-all text-ink-900">{invoice.title}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">税号</dt>
            <dd className="mt-0.5 font-mono text-xs break-all text-ink-800">
              {invoice.taxNo || '—'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">发票内容</dt>
            <dd className="mt-0.5 text-ink-900">{invoice.content || '—'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-500">登记时间</dt>
            <dd className="mt-0.5 text-xs text-ink-800">
              {formatDateTimeOrDash(invoice.createdAt)}
            </dd>
          </div>
        </dl>

        <FormField
          label="开票备注"
          htmlFor="invoice-issue-remark"
          error={remarkError}

        >
          <Textarea
            id="invoice-issue-remark"
            rows={3}
            maxLength={REMARK_MAX_LENGTH}
            value={remark}
            invalid={Boolean(remarkError)}
            disabled={submitting}
            placeholder="填写开票备注（可选）"
            onChange={(event) => {
              setRemark(event.target.value);
              if (remarkError) setRemarkError(undefined);
            }}
          />
        </FormField>
      </form>
    </Modal>
  );
}

export default InvoiceIssueModal;
