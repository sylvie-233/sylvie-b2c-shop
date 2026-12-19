'use client';

import { useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { Button, FormField, Icon, Modal, Textarea, useToast } from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';

type AfterSaleDetailDto = ApiSchemas['AfterSaleDetailDto'];

export interface AppealModalProps {
  open: boolean;
  afterSaleNo: string;
  rejectReason?: string;
  onClose: () => void;
  onSuccess: (detail: AfterSaleDetailDto) => void;
}

export function AppealModal({
  open,
  afterSaleNo,
  rejectReason,
  onClose,
  onSuccess,
}: AppealModalProps) {
  const toast = useToast();

  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setError(null);
    setSubmitting(false);
  }, [open, afterSaleNo]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('请填写申诉原因');
      toast.warning('请填写申诉原因');
      return;
    }
    if (trimmed.length > 500) {
      setError('申诉原因不能超过 500 字');
      toast.warning('申诉原因不能超过 500 字');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const detail = await apiCall(
        portalClient.POST('/api/portal/after-sales/{no}/appeal', {
          params: { path: { no: afterSaleNo } },
          body: { reason: trimmed },
        }),
      );
      toast.success('申诉已提交，等待商家重新审核');
      onSuccess(detail);
      onClose();
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="申请申诉"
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
            提交申诉
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {rejectReason ? (
          <div className="rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-xs leading-5 text-ink-600">
            <span className="font-medium text-ink-800">商家拒绝原因：</span>
            {rejectReason}
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        ) : null}

        <FormField
          label="申诉原因"
          required
          hint={`请清晰描述申诉理由与相关凭证说明，提交后售后单将重新进入待审核（${reason.length}/500）`}
          htmlFor="appeal-reason"
        >
          <Textarea
            id="appeal-reason"
            value={reason}
            maxLength={500}
            rows={5}
            placeholder="请说明您对拒绝结果的异议及理由，例如商品实际情况、已提供的凭证等"
            invalid={Boolean(error) || reason.length > 500}
            onChange={(event) => {
              setReason(event.target.value);
              setError(null);
            }}
          />
        </FormField>

        <div className="flex items-start gap-2 rounded-xl bg-warning-50 px-3.5 py-3 text-xs leading-5 text-warning-700">
          <Icon name="info" size={15} className="mt-0.5 shrink-0" />
          <p>每个售后单仅可申诉一次，提交后商家会重新审核，请确认内容准确后再提交。</p>
        </div>
      </div>
    </Modal>
  );
}

export default AppealModal;
