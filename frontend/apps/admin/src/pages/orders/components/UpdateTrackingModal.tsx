import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Select, Textarea, useToast } from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import {
  buildExpressCompanyOptions,
  getExpressCompanyName,
  type AdminOrderDetailDto,
} from './orderMeta';

const FORM_ID = 'order-tracking-form';

export interface UpdateTrackingModalProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
  onUpdated: (detail: AdminOrderDetailDto) => void;
}

interface TrackingErrors {
  companyCode?: string;
  trackingNo?: string;
  reason?: string;
}

/** 已发货 24 小时内修改物流单号与快递公司（需填写修改原因）。 */
export function UpdateTrackingModal({ order, onClose, onUpdated }: UpdateTrackingModalProps) {
  const toast = useToast();
  const latestDelivery =
    order.deliveries.length > 0 ? order.deliveries[order.deliveries.length - 1] : null;

  const [companyCode, setCompanyCode] = useState(latestDelivery?.companyCode ?? '');
  const [trackingNo, setTrackingNo] = useState(latestDelivery?.trackingNo ?? '');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<TrackingErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const companyOptions = buildExpressCompanyOptions(
    latestDelivery ? { code: latestDelivery.companyCode, name: latestDelivery.companyName } : null,
  );

  const handleSubmit = async () => {
    if (submitting) return;

    const nextErrors: TrackingErrors = {};
    if (!companyCode) nextErrors.companyCode = '请选择快递公司';
    const tracking = trackingNo.trim();
    if (!tracking) nextErrors.trackingNo = '请输入新的物流单号';
    else if (tracking.length > 64) nextErrors.trackingNo = '物流单号不能超过 64 字';
    const reasonText = reason.trim();
    if (!reasonText) nextErrors.reason = '请填写修改原因';
    else if (reasonText.length > 255) nextErrors.reason = '修改原因不能超过 255 字';

    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const fallbackName =
        latestDelivery && latestDelivery.companyCode === companyCode
          ? latestDelivery.companyName
          : undefined;
      const detail = await apiCall<AdminOrderDetailDto>(
        adminClient.POST('/api/admin/orders/{no}/deliver/update', {
          params: { path: { no: order.orderNo } },
          body: {
            trackingNo: tracking,
            expressCompanyCode: companyCode,
            expressCompanyName: getExpressCompanyName(companyCode, fallbackName),
            reason: reasonText,
          },
        }),
      );
      onUpdated(detail);
      toast.success('物流单号已修改');
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '修改物流单号失败，请稍后重试');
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
      title="修改物流"
      description={`订单号 ${order.orderNo} · 仅发货后 24 小时内可修改`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            保存修改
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
        {latestDelivery ? (
          <div className="rounded-xl border border-ink-100 bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-ink-600">
            <span className="font-medium text-ink-700">当前物流：</span>
            {latestDelivery.companyName || '—'}{' '}
            <span className="font-mono text-ink-700">{latestDelivery.trackingNo}</span>
            {order.deliveredAt ? (
              <span className="ml-2 text-ink-400">发货于 {formatDateTime(order.deliveredAt)}</span>
            ) : null}
          </div>
        ) : null}

        <FormField
          label="快递公司"
          required
          htmlFor="order-tracking-company"
          error={errors.companyCode}
        >
          <Select
            id="order-tracking-company"
            value={companyCode}
            options={companyOptions}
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
          label="新物流单号"
          required
          htmlFor="order-tracking-no"
          error={errors.trackingNo}
          hint="物流单号全局唯一，最多 64 个字符"
        >
          <Input
            id="order-tracking-no"
            value={trackingNo}
            onChange={(event) => {
              setTrackingNo(event.target.value);
              if (errors.trackingNo) setErrors((prev) => ({ ...prev, trackingNo: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请输入新的物流单号"
            maxLength={64}
            invalid={Boolean(errors.trackingNo)}
            disabled={submitting}
          />
        </FormField>

        <FormField label="修改原因" required htmlFor="order-tracking-reason" error={errors.reason}>
          <Textarea
            id="order-tracking-reason"
            rows={3}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (errors.reason) setErrors((prev) => ({ ...prev, reason: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请填写修改原因（必填，最多 255 字）"
            maxLength={255}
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

export default UpdateTrackingModal;
