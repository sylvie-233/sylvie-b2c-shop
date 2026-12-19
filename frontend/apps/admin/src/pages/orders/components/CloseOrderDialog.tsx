import { useState } from 'react';
import { ConfirmDialog, FormField, Icon, Textarea, useToast } from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import type { AdminOrderDetailDto } from './orderMeta';

export interface CloseOrderDialogProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
  onUpdated: (detail: AdminOrderDetailDto) => void;
}

/** 关闭待付款订单：危险操作，使用 ConfirmDialog 二次确认并要求填写原因。 */
export function CloseOrderDialog({ order, onClose, onUpdated }: CloseOrderDialogProps) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) throw new Error('正在提交，请稍候');
    const text = reason.trim();
    if (!text) {
      setError('请填写关闭原因');
      throw new Error('请填写关闭原因');
    }
    if (text.length > 255) {
      setError('关闭原因不能超过 255 字');
      throw new Error('关闭原因不能超过 255 字');
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const detail = await apiCall<AdminOrderDetailDto>(
        adminClient.POST('/api/admin/orders/{no}/close', {
          params: { path: { no: order.orderNo } },
          body: { reason: text },
        }),
      );
      onUpdated(detail);
      toast.success('订单已关闭');
    } catch (err) {
      const message = getErrorMessage(err, '关闭订单失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      title="确认关闭订单？"
      description={`订单号 ${order.orderNo} · 应付金额 ${formatMoney(order.payAmount)}`}
      tone="danger"
      confirmText="确认关闭"
      cancelText="取消"
      confirmDisabled={!reason.trim() || submitting}
      loading={submitting}
      onConfirm={handleConfirm}
    >
      <div className="space-y-3">
        <p>
          关闭后订单不可恢复，系统将释放预占库存、退回优惠券与积分，并关闭待支付单。请填写关闭原因：
        </p>
        <FormField label="关闭原因" required htmlFor="order-close-reason" error={error}>
          <Textarea
            id="order-close-reason"
            rows={3}
            maxLength={255}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (error) setError(undefined);
              if (submitError) setSubmitError(null);
            }}
            placeholder="请填写关闭原因（必填，最多 255 字）"
            invalid={Boolean(error)}
            disabled={submitting}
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
      </div>
    </ConfirmDialog>
  );
}

export default CloseOrderDialog;
