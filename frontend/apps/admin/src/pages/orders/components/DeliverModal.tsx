import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Select, Textarea, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import {
  EXPRESS_COMPANY_OPTIONS,
  getExpressCompanyName,
  type AdminOrderDetailDto,
} from './orderMeta';

const FORM_ID = 'order-deliver-form';

export interface DeliverModalProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
  onUpdated: (detail: AdminOrderDetailDto) => void;
}

interface DeliverErrors {
  companyCode?: string;
  trackingNo?: string;
  remark?: string;
}

/** 待发货订单发货：选择快递公司并填写物流单号。 */
export function DeliverModal({ order, onClose, onUpdated }: DeliverModalProps) {
  const toast = useToast();
  const [companyCode, setCompanyCode] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<DeliverErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;

    const nextErrors: DeliverErrors = {};
    if (!companyCode) nextErrors.companyCode = '请选择快递公司';
    const tracking = trackingNo.trim();
    if (!tracking) nextErrors.trackingNo = '请输入物流单号';
    else if (tracking.length > 64) nextErrors.trackingNo = '物流单号不能超过 64 字';
    const remarkText = remark.trim();
    if (remarkText.length > 255) nextErrors.remark = '发货备注不能超过 255 字';

    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const detail = await apiCall<AdminOrderDetailDto>(
        adminClient.POST('/api/admin/orders/{no}/deliver', {
          params: { path: { no: order.orderNo } },
          body: {
            expressCompanyCode: companyCode,
            expressCompanyName: getExpressCompanyName(companyCode),
            trackingNo: tracking,
            remark: remarkText || undefined,
          },
        }),
      );
      onUpdated(detail);
      toast.success('订单发货成功');
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '发货失败，请稍后重试');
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
      title="订单发货"
      description={`订单号 ${order.orderNo} · 仅待发货订单可发货`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            确认发货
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
        <div className="rounded-xl border border-ink-100 bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-ink-600">
          <p className="font-medium text-ink-800">
            收货人：{order.receiver.name}{' '}
            <span className="font-mono font-normal text-ink-600">{order.receiver.phone}</span>
          </p>
          <p className="mt-1">
            收货地址：{order.receiver.province} {order.receiver.city} {order.receiver.district}{' '}
            {order.receiver.address}
          </p>
        </div>

        <FormField
          label="快递公司"
          required
          htmlFor="order-deliver-company"
          error={errors.companyCode}
        >
          <Select
            id="order-deliver-company"
            value={companyCode}
            options={EXPRESS_COMPANY_OPTIONS}
            onChange={(event) => {
              setCompanyCode(event.target.value);
              if (errors.companyCode) setErrors((prev) => ({ ...prev, companyCode: undefined }));
              if (submitError) setSubmitError(null);
            }}
            invalid={Boolean(errors.companyCode)}
            disabled={submitting}
          />
        </FormField>

        <FormField
          label="物流单号"
          required
          htmlFor="order-deliver-tracking"
          error={errors.trackingNo}
          hint="物流单号全局唯一，最多 64 个字符"
        >
          <Input
            id="order-deliver-tracking"
            value={trackingNo}
            onChange={(event) => {
              setTrackingNo(event.target.value);
              if (errors.trackingNo) setErrors((prev) => ({ ...prev, trackingNo: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请输入物流单号"
            maxLength={64}
            invalid={Boolean(errors.trackingNo)}
            disabled={submitting}
          />
        </FormField>

        <FormField label="发货备注" htmlFor="order-deliver-remark" error={errors.remark}>
          <Textarea
            id="order-deliver-remark"
            rows={2}
            value={remark}
            onChange={(event) => {
              setRemark(event.target.value);
              if (errors.remark) setErrors((prev) => ({ ...prev, remark: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="选填，最多 255 字"
            maxLength={255}
            invalid={Boolean(errors.remark)}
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

export default DeliverModal;
