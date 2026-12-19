import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Textarea, useToast } from '@sylvie/ui';
import { centsToYuan, formatMoney, yuanToCents } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import type { AdminOrderDetailDto } from './orderMeta';

const FORM_ID = 'order-price-form';
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export interface PriceModalProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
  onUpdated: (detail: AdminOrderDetailDto) => void;
}

interface PriceErrors {
  payAmount?: string;
  reason?: string;
}

/** 订单改价：仅待付款订单可用，新应付金额需大于 0、不高于原应付且不低于成本价。 */
export function PriceModal({ order, onClose, onUpdated }: PriceModalProps) {
  const toast = useToast();
  const [payAmount, setPayAmount] = useState(order.payAmount);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<PriceErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const originalCents = yuanToCents(order.payAmount);
  const costCents = yuanToCents(order.costAmount);

  const handleSubmit = async () => {
    if (submitting) return;

    const nextErrors: PriceErrors = {};
    const raw = payAmount.trim();
    let newCents: number | null = null;

    if (!raw) {
      nextErrors.payAmount = '请输入新的应付金额';
    } else if (!AMOUNT_PATTERN.test(raw)) {
      nextErrors.payAmount = '金额格式不正确，请输入最多两位小数的金额';
    } else {
      try {
        newCents = yuanToCents(raw);
      } catch {
        nextErrors.payAmount = '金额格式不正确，请输入最多两位小数的金额';
      }
    }

    if (newCents !== null) {
      if (newCents <= 0) {
        nextErrors.payAmount = '应付金额必须大于 0';
      } else if (newCents > originalCents) {
        nextErrors.payAmount = `不能高于原应付金额 ${formatMoney(order.payAmount)}`;
      } else if (newCents < costCents) {
        nextErrors.payAmount = `不得低于成本价 ${formatMoney(order.costAmount)}`;
      }
    }

    const reasonText = reason.trim();
    if (!reasonText) {
      nextErrors.reason = '请填写改价原因';
    } else if (reasonText.length > 255) {
      nextErrors.reason = '改价原因不能超过 255 字';
    }

    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0 || newCents === null) return;

    setSubmitting(true);
    try {
      const detail = await apiCall<AdminOrderDetailDto>(
        adminClient.POST('/api/admin/orders/{no}/price', {
          params: { path: { no: order.orderNo } },
          body: { payAmount: centsToYuan(newCents), reason: reasonText },
        }),
      );
      onUpdated(detail);
      toast.success('订单改价成功');
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '改价失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="订单改价"
      description={`订单号 ${order.orderNo} · 仅待付款订单可改价`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            确认改价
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
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
          <div>
            <p className="text-xs text-ink-500">原应付金额</p>
            <p className="mt-1 text-base font-semibold text-ink-900 tabular-nums">
              {formatMoney(order.payAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-500">商品成本</p>
            <p className="mt-1 text-base font-semibold text-ink-900 tabular-nums">
              {formatMoney(order.costAmount)}
            </p>
          </div>
        </div>

        <FormField
          label="新应付金额"
          required
          htmlFor="order-price-amount"
          error={errors.payAmount}
          hint="需大于 0，且不高于原应付金额、不低于成本价"
        >
          <Input
            id="order-price-amount"
            value={payAmount}
            onChange={(event) => {
              setPayAmount(event.target.value);
              if (errors.payAmount) setErrors((prev) => ({ ...prev, payAmount: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请输入新的应付金额"
            inputMode="decimal"
            invalid={Boolean(errors.payAmount)}
            disabled={submitting}
            rightSlot={<span className="text-xs text-ink-400">元</span>}
            autoFocus
          />
        </FormField>

        <FormField label="改价原因" required htmlFor="order-price-reason" error={errors.reason}>
          <Textarea
            id="order-price-reason"
            rows={3}
            maxLength={255}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (errors.reason) setErrors((prev) => ({ ...prev, reason: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请填写改价原因（必填，最多 255 字）"
            invalid={Boolean(errors.reason)}
            disabled={submitting}
          />
        </FormField>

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

export default PriceModal;
