import { useState } from 'react';
import type { components } from '@sylvie/api-client';
import { Button, FormField, Icon, Input, Modal, useToast } from '@sylvie/ui';
import { centsToYuan, formatDateTime, formatMoney, yuanToCents } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { isPositiveAmount } from './afterSaleMeta';

type AfterSaleDetailDto = components['schemas']['AfterSaleDetailDto'];

const FORM_ID = 'after-sale-refund-form';
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export interface RefundModalProps {
  detail: AfterSaleDetailDto;
  onClose: () => void;
  onUpdated: (detail: AfterSaleDetailDto) => void;
}

/** 执行/重试退款：默认取审核金额，金额不得高于审核金额；失败原因来自最近一次失败日志。 */
export function RefundModal({ detail, onClose, onUpdated }: RefundModalProps) {
  const toast = useToast();
  const approvedCents = yuanToCents(
    isPositiveAmount(detail.approvedAmount) ? detail.approvedAmount : detail.applyAmount,
  );
  const defaultAmount = isPositiveAmount(detail.approvedAmount)
    ? detail.approvedAmount
    : detail.applyAmount;

  const failureLog = [...detail.logs]
    .reverse()
    .find((log) => log.action.includes('退款失败') || log.action.includes('售后完成失败'));

  const [amount, setAmount] = useState(defaultAmount);
  const [error, setError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;

    const raw = amount.trim();
    let cents: number | null = null;
    let nextError: string | undefined;

    if (!raw) {
      nextError = '请输入退款金额';
    } else if (!AMOUNT_PATTERN.test(raw)) {
      nextError = '金额格式不正确，请输入最多两位小数的金额';
    } else {
      try {
        cents = yuanToCents(raw);
        if (cents <= 0) nextError = '退款金额必须大于 0';
        else if (cents > approvedCents) {
          nextError = `退款金额不能高于审核金额 ${formatMoney(defaultAmount)}`;
        }
      } catch {
        nextError = '金额格式不正确，请输入最多两位小数的金额';
      }
    }

    setError(nextError);
    setSubmitError(null);
    if (nextError || cents === null) return;

    setSubmitting(true);
    try {
      const updated = await apiCall<AfterSaleDetailDto>(
        adminClient.POST('/api/admin/after-sales/{no}/refund', {
          params: { path: { no: detail.afterSaleNo } },
          body: { amount: centsToYuan(cents) },
        }),
      );
      onUpdated(updated);
      if (updated.status === 5) {
        toast.success('退款成功，售后已完成');
      } else if (updated.status === 3) {
        toast.warning('退款仍未成功，请查看失败原因后重试');
      } else {
        toast.success('退款已提交处理');
      }
      onClose();
    } catch (err) {
      const message = getErrorMessage(err, '执行退款失败，请稍后重试');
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
      title={failureLog ? '重试退款' : '执行退款'}
      description={`售后单 ${detail.afterSaleNo} · 审核金额 ${formatMoney(defaultAmount)}`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            {failureLog ? '重试退款' : '确认退款'}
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
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-ink-100 bg-surface-subtle p-3.5 text-xs">
          <div>
            <p className="text-ink-500">审核金额</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(defaultAmount)}
            </p>
          </div>
          <div>
            <p className="text-ink-500">订单实付</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(detail.order.payAmount)}
            </p>
          </div>
          <div>
            <p className="text-ink-500">已退金额</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(detail.refundAmount)}
            </p>
          </div>
        </div>

        {failureLog ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium">上次退款执行失败</p>
              <p className="mt-1 break-words">{failureLog.remark || '未返回具体失败原因'}</p>
              <p className="mt-1 text-[11px] text-danger-600/80">
                {formatDateTime(failureLog.createdAt)}
              </p>
            </div>
          </div>
        ) : null}

        <div className="rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-xs leading-5 text-info-700">
          {detail.refundNo
            ? `将重试退款单 ${detail.refundNo}；若重试不可用则按相同售后单号重新发起退款（幂等处理）。`
            : '将按售后单号创建退款单并立即发起退款，请确认金额无误。'}
        </div>

        <FormField
          label="退款金额"
          required
          htmlFor="after-sale-refund-amount"
          error={error}
          hint={`默认取审核金额，不得高于审核金额 ${formatMoney(defaultAmount)}`}
        >
          <Input
            id="after-sale-refund-amount"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              if (error) setError(undefined);
              if (submitError) setSubmitError(null);
            }}
            placeholder="请输入退款金额"
            inputMode="decimal"
            invalid={Boolean(error)}
            disabled={submitting}
            rightSlot={<span className="text-xs text-ink-400">元</span>}
            autoFocus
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

export default RefundModal;
