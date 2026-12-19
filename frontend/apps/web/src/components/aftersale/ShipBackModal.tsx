'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { EXPRESS_COMPANIES } from '@sylvie/shared';
import { Button, FormField, Icon, Input, Modal, Select, useToast } from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { dictQueryKey } from '@/components/orders/order-utils';

type AfterSaleDetailDto = ApiSchemas['AfterSaleDetailDto'];

export interface ShipBackModalProps {
  open: boolean;
  afterSaleNo: string;
  onClose: () => void;
  onSuccess: (detail: AfterSaleDetailDto) => void;
}

interface ShipBackErrors {
  companyName?: string;
  trackingNo?: string;
}

const FALLBACK_COMPANIES = EXPRESS_COMPANIES.map((company) => company.label);

export function ShipBackModal({ open, afterSaleNo, onClose, onSuccess }: ShipBackModalProps) {
  const toast = useToast();

  const [companyName, setCompanyName] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [errors, setErrors] = useState<ShipBackErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dictQuery = useQuery({
    queryKey: dictQueryKey('express_company'),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/dicts/{code}', {
          params: { path: { code: 'express_company' } },
        }),
      ),
    enabled: open,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!open) return;
    setCompanyName('');
    setTrackingNo('');
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, afterSaleNo]);

  const dictOptions =
    dictQuery.data && dictQuery.data.length > 0
      ? dictQuery.data.map((item) => ({ label: item.label, value: item.label }))
      : FALLBACK_COMPANIES.map((label) => ({ label, value: label }));
  const usingFallback =
    !dictQuery.isPending && (dictQuery.isError || (dictQuery.data?.length ?? 0) === 0);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const validate = (): ShipBackErrors => {
    const next: ShipBackErrors = {};
    const company = companyName.trim();
    if (!company) next.companyName = '请选择快递公司';
    const tracking = trackingNo.trim();
    if (!tracking) next.trackingNo = '请填写退回运单号';
    else if (tracking.length > 40) next.trackingNo = '运单号不能超过 40 个字符';
    return next;
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    const firstError = nextErrors.companyName ?? nextErrors.trackingNo;
    if (firstError) {
      setFormError(firstError);
      toast.warning(firstError);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const detail = await apiCall(
        portalClient.POST('/api/portal/after-sales/{no}/ship-back', {
          params: { path: { no: afterSaleNo } },
          body: {
            companyName: companyName.trim(),
            trackingNo: trackingNo.trim(),
          },
        }),
      );
      toast.success('退回物流已提交，等待商家确认收货');
      onSuccess(detail);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="填写寄回物流"
      description={`售后单号：${afterSaleNo}`}
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button variant="outline" size="md" disabled={submitting} onClick={handleClose}>
            取消
          </Button>
          <Button size="md" loading={submitting} onClick={() => void handleSubmit()}>
            提交物流信息
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <span className="break-words">{formError}</span>
          </div>
        ) : null}

        <div className="flex items-start gap-2.5 rounded-xl bg-info-50 px-3.5 py-3 text-xs leading-5 text-info-700">
          <Icon name="info" size={15} className="mt-0.5 shrink-0" />
          <p>
            请将商品妥善包装后寄回，并填写真实有效的快递公司与运单号。寄出后请保留物流凭证，商家确认收货后将为您处理退款或换货。
          </p>
        </div>

        <FormField label="快递公司" required error={errors.companyName} htmlFor="ship-back-company">
          {dictQuery.isPending ? (
            <Select
              id="ship-back-company"
              disabled
              placeholder="正在加载快递公司…"
              options={[]}
              value=""
            />
          ) : (
            <Select
              id="ship-back-company"
              value={companyName}
              placeholder="请选择快递公司"
              options={dictOptions}
              invalid={Boolean(errors.companyName)}
              onChange={(event) => {
                setCompanyName(event.target.value);
                setErrors((prev) => ({ ...prev, companyName: undefined }));
                setFormError(null);
              }}
            />
          )}
        </FormField>
        {usingFallback ? (
          <p className="-mt-2 text-[11px] leading-4 text-ink-400">
            快递公司字典加载失败，已使用常用快递公司列表。
          </p>
        ) : null}

        <FormField
          label="运单号"
          required
          error={errors.trackingNo}
          hint="请仔细核对运单号，避免填写错误影响处理进度"
          htmlFor="ship-back-tracking"
        >
          <Input
            id="ship-back-tracking"
            value={trackingNo}
            maxLength={40}
            placeholder="请输入退回快递运单号"
            autoComplete="off"
            invalid={Boolean(errors.trackingNo)}
            onChange={(event) => {
              setTrackingNo(event.target.value);
              setErrors((prev) => ({ ...prev, trackingNo: undefined }));
              setFormError(null);
            }}
          />
        </FormField>
      </div>
    </Modal>
  );
}

export default ShipBackModal;
