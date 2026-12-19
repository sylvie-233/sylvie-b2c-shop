import { useState } from 'react';
import { Button, FormField, Icon, Modal, Textarea, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import type { AdminOrderDetailDto } from './orderMeta';

const FORM_ID = 'order-remark-form';
const MAX_REMARK_LENGTH = 300;

export interface RemarkModalProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
  onUpdated: (detail: AdminOrderDetailDto) => void;
}

/** 编辑商家备注（仅内部可见，留空保存可清空）。 */
export function RemarkModal({ order, onClose, onUpdated }: RemarkModalProps) {
  const toast = useToast();
  const [remark, setRemark] = useState(order.adminRemark ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    if (remark.trim().length > MAX_REMARK_LENGTH) {
      setSubmitError(`商家备注不能超过 ${MAX_REMARK_LENGTH} 字`);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const detail = await apiCall<AdminOrderDetailDto>(
        adminClient.POST('/api/admin/orders/{no}/remark', {
          params: { path: { no: order.orderNo } },
          body: { remark: remark.trim() },
        }),
      );
      onUpdated(detail);
      toast.success('商家备注已保存');
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '保存商家备注失败，请稍后重试');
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
      title="商家备注"
      description={`订单号 ${order.orderNo} · 备注仅后台内部可见`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            保存备注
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
        <FormField
          label="备注内容"
          htmlFor="order-admin-remark"
          hint="最多 300 字；留空并保存可清空备注"
        >
          <Textarea
            id="order-admin-remark"
            rows={5}
            value={remark}
            onChange={(event) => {
              setRemark(event.target.value);
              if (submitError) setSubmitError(null);
            }}
            placeholder="请输入商家备注"
            maxLength={MAX_REMARK_LENGTH}
            invalid={Boolean(submitError)}
            disabled={submitting}
            autoFocus
          />
        </FormField>
        <div className="flex items-center justify-between text-xs text-ink-400">
          <span>买家不可见，仅用于内部跟进与客服协同</span>
          <span className="tabular-nums">
            {remark.length}/{MAX_REMARK_LENGTH}
          </span>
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

export default RemarkModal;
