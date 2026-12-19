import { useState } from 'react';
import type { components } from '@sylvie/api-client';
import { Button, FormField, Icon, Input, Modal, Select, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { EXCHANGE_COMPANY_OPTIONS } from './afterSaleMeta';

type AfterSaleDetailDto = components['schemas']['AfterSaleDetailDto'];

const FORM_ID = 'after-sale-exchange-form';

export interface ExchangeDeliverModalProps {
  detail: AfterSaleDetailDto;
  onClose: () => void;
  onUpdated: (detail: AfterSaleDetailDto) => void;
}

interface ExchangeErrors {
  companyName?: string;
  trackingNo?: string;
}

/** 换货发货：填写换货快递公司与单号，完成后售后单直接完成。 */
export function ExchangeDeliverModal({ detail, onClose, onUpdated }: ExchangeDeliverModalProps) {
  const toast = useToast();
  const [companyName, setCompanyName] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [errors, setErrors] = useState<ExchangeErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;

    const nextErrors: ExchangeErrors = {};
    if (!companyName) nextErrors.companyName = '请选择快递公司';
    const tracking = trackingNo.trim();
    if (!tracking) nextErrors.trackingNo = '请输入换货物流单号';
    else if (tracking.length > 64) nextErrors.trackingNo = '物流单号不能超过 64 字';

    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const updated = await apiCall<AfterSaleDetailDto>(
        adminClient.POST('/api/admin/after-sales/{no}/exchange-deliver', {
          params: { path: { no: detail.afterSaleNo } },
          body: { companyName, trackingNo: tracking },
        }),
      );
      onUpdated(updated);
      toast.success('换货已发货，售后已完成');
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '换货发货失败，请稍后重试');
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
      title="换货发货"
      description={`售后单 ${detail.afterSaleNo} · 重新发出换货商品`}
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
            换货商品：{detail.item.productName}
            {detail.item.skuName ? ` · ${detail.item.skuName}` : ''}（× {detail.quantity}）
          </p>
          {detail.returnCompanyName || detail.returnTrackingNo ? (
            <p className="mt-1">
              买家退回物流：{detail.returnCompanyName || '—'}{' '}
              <span className="font-mono text-ink-700">{detail.returnTrackingNo || '—'}</span>
            </p>
          ) : null}
        </div>

        <FormField
          label="快递公司"
          required
          htmlFor="after-sale-exchange-company"
          error={errors.companyName}
        >
          <Select
            id="after-sale-exchange-company"
            value={companyName}
            options={EXCHANGE_COMPANY_OPTIONS}
            onChange={(event) => {
              setCompanyName(event.target.value);
              if (errors.companyName) setErrors((prev) => ({ ...prev, companyName: undefined }));
              if (submitError) setSubmitError(null);
            }}
            invalid={Boolean(errors.companyName)}
            disabled={submitting}
          />
        </FormField>

        <FormField
          label="换货物流单号"
          required
          htmlFor="after-sale-exchange-tracking"
          error={errors.trackingNo}
          hint="最多 64 个字符，请确保填写准确"
        >
          <Input
            id="after-sale-exchange-tracking"
            value={trackingNo}
            onChange={(event) => {
              setTrackingNo(event.target.value);
              if (errors.trackingNo) setErrors((prev) => ({ ...prev, trackingNo: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请输入换货物流单号"
            maxLength={64}
            invalid={Boolean(errors.trackingNo)}
            disabled={submitting}
          />
        </FormField>

        <div className="rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-xs leading-5 text-info-700">
          确认发货后售后单将标记为已完成，并扣减对应商品库存。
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

export default ExchangeDeliverModal;
