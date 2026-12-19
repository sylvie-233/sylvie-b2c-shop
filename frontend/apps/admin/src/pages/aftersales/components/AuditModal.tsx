import { useState } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Input,
  Modal,
  Radio,
  Tag,
  Textarea,
  useToast,
  cn,
} from '@sylvie/ui';
import { centsToYuan, formatMoney, yuanToCents } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { getAfterSaleTypeMeta } from './afterSaleMeta';

type AfterSaleDetailDto = components['schemas']['AfterSaleDetailDto'];

const FORM_ID = 'after-sale-audit-form';
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export interface AuditModalProps {
  detail: AfterSaleDetailDto;
  onClose: () => void;
  onUpdated: (detail: AfterSaleDetailDto) => void;
}

interface AuditErrors {
  approvedAmount?: string;
  rejectReason?: string;
}

/** 售后审核：同意（可按类型调整审核金额）或拒绝（必填拒绝原因）。 */
export function AuditModal({ detail, onClose, onUpdated }: AuditModalProps) {
  const toast = useToast();
  const typeMeta = getAfterSaleTypeMeta(detail.type);
  const applyCents = yuanToCents(detail.applyAmount);

  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [approvedAmount, setApprovedAmount] = useState(
    detail.type === 2 ? '0.00' : detail.applyAmount,
  );
  const [rejectReason, setRejectReason] = useState('');
  const [errors, setErrors] = useState<AuditErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;

    const nextErrors: AuditErrors = {};
    let approvedCents: number | null = null;

    if (decision === 'approve') {
      if (detail.type !== 2) {
        const raw = approvedAmount.trim();
        if (!raw) {
          nextErrors.approvedAmount = '请输入审核金额';
        } else if (!AMOUNT_PATTERN.test(raw)) {
          nextErrors.approvedAmount = '金额格式不正确，请输入最多两位小数的金额';
        } else {
          try {
            const cents = yuanToCents(raw);
            if (cents <= 0) {
              nextErrors.approvedAmount = '审核金额必须大于 0';
            } else if (cents > applyCents) {
              nextErrors.approvedAmount = `不能高于申请金额 ${formatMoney(detail.applyAmount)}`;
            } else {
              approvedCents = cents;
            }
          } catch {
            nextErrors.approvedAmount = '金额格式不正确，请输入最多两位小数的金额';
          }
        }
      }
    } else {
      const text = rejectReason.trim();
      if (!text) nextErrors.rejectReason = '请填写拒绝原因';
      else if (text.length > 255) nextErrors.rejectReason = '拒绝原因不能超过 255 字';
    }

    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0) return;
    if (decision === 'approve' && detail.type !== 2 && approvedCents === null) return;

    setSubmitting(true);
    try {
      const body =
        decision === 'approve'
          ? {
              approved: true,
              approvedAmount: detail.type === 2 ? undefined : centsToYuan(approvedCents as number),
            }
          : { approved: false, rejectReason: rejectReason.trim() };

      const updated = await apiCall<AfterSaleDetailDto>(
        adminClient.POST('/api/admin/after-sales/{no}/audit', {
          params: { path: { no: detail.afterSaleNo } },
          body,
        }),
      );
      onUpdated(updated);
      if (decision === 'reject') {
        toast.success('已拒绝售后申请');
      } else if (detail.type === 0) {
        if (updated.status === 5) toast.success('审核通过，退款已完成');
        else if (updated.status === 3) {
          toast.warning('审核已通过，但退款执行失败，请查看失败原因后重试');
        } else {
          toast.success('审核已通过');
        }
      } else if (detail.type === 1) {
        toast.success('审核已通过，等待买家寄回商品');
      } else {
        toast.success('审核已通过，等待买家寄回换货商品');
      }
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '售后审核失败，请稍后重试');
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
      title="售后审核"
      description={`售后单 ${detail.afterSaleNo} · 请核对申请信息后作出审核决定`}
      size="lg"
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant={decision === 'reject' ? 'danger' : 'primary'}
            loading={submitting}
          >
            {decision === 'reject' ? '确认拒绝' : '同意售后'}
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
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-ink-100 bg-surface-subtle p-3.5 text-xs sm:grid-cols-4">
          <div>
            <p className="text-ink-500">售后类型</p>
            <div className="mt-1">
              <Tag tone={typeMeta.tone} variant="soft" size="sm">
                {typeMeta.label}
              </Tag>
            </div>
          </div>
          <div>
            <p className="text-ink-500">申请数量</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              × {detail.quantity}
            </p>
          </div>
          <div>
            <p className="text-ink-500">申请金额</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(detail.applyAmount)}
            </p>
          </div>
          <div>
            <p className="text-ink-500">订单实付</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(detail.order.payAmount)}
            </p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-ink-800">审核决定</p>
          <div
            role="radiogroup"
            aria-label="审核决定"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <div
              className={cn(
                'flex items-start rounded-xl border p-3 transition-colors',
                decision === 'approve'
                  ? 'border-brand-400 bg-brand-50/60'
                  : 'border-ink-200 bg-surface hover:border-ink-300',
                submitting && 'opacity-70',
              )}
            >
              <Radio
                name="after-sale-audit-decision"
                value="approve"
                checked={decision === 'approve'}
                onChange={() => {
                  setDecision('approve');
                  setErrors({});
                  if (submitError) setSubmitError(null);
                }}
                disabled={submitting}
                label="同意售后"
                description={
                  detail.type === 0
                    ? '立即按审核金额发起退款'
                    : detail.type === 1
                      ? '进入待寄回，收货后退款'
                      : '进入待寄回，收货后换货发货'
                }
              />
            </div>
            <div
              className={cn(
                'flex items-start rounded-xl border p-3 transition-colors',
                decision === 'reject'
                  ? 'border-danger-300 bg-danger-50/60'
                  : 'border-ink-200 bg-surface hover:border-ink-300',
                submitting && 'opacity-70',
              )}
            >
              <Radio
                name="after-sale-audit-decision"
                value="reject"
                checked={decision === 'reject'}
                onChange={() => {
                  setDecision('reject');
                  setErrors({});
                  if (submitError) setSubmitError(null);
                }}
                disabled={submitting}
                label="拒绝申请"
                description="订单恢复原状态，需填写拒绝原因"
              />
            </div>
          </div>
        </div>

        {decision === 'approve' ? (
          detail.type === 2 ? (
            <div className="rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-xs leading-5 text-info-700">
              换货类型审核通过后售后单进入「待寄回」，买家寄回且商家确认收货后进入「换货发货」，审核金额固定为
              0。
            </div>
          ) : (
            <FormField
              label="审核金额"
              required
              htmlFor="after-sale-approved-amount"
              error={errors.approvedAmount}
              hint={
                detail.type === 0
                  ? `默认取申请金额，同意后立即发起退款，退款成功售后单自动完成（最高 ${formatMoney(detail.applyAmount)}）`
                  : `默认取申请金额，确认收货后退款（最高 ${formatMoney(detail.applyAmount)}）`
              }
            >
              <Input
                id="after-sale-approved-amount"
                value={approvedAmount}
                onChange={(event) => {
                  setApprovedAmount(event.target.value);
                  if (errors.approvedAmount) {
                    setErrors((prev) => ({ ...prev, approvedAmount: undefined }));
                  }
                  if (submitError) setSubmitError(null);
                }}
                placeholder="请输入审核金额"
                inputMode="decimal"
                invalid={Boolean(errors.approvedAmount)}
                disabled={submitting}
                rightSlot={<span className="text-xs text-ink-400">元</span>}
              />
            </FormField>
          )
        ) : (
          <FormField
            label="拒绝原因"
            required
            htmlFor="after-sale-reject-reason"
            error={errors.rejectReason}
          >
            <Textarea
              id="after-sale-reject-reason"
              rows={3}
              maxLength={255}
              value={rejectReason}
              onChange={(event) => {
                setRejectReason(event.target.value);
                if (errors.rejectReason) {
                  setErrors((prev) => ({ ...prev, rejectReason: undefined }));
                }
                if (submitError) setSubmitError(null);
              }}
              placeholder="请填写拒绝原因（必填，最多 255 字），买家可见并可据此申诉"
              invalid={Boolean(errors.rejectReason)}
              disabled={submitting}
            />
          </FormField>
        )}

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

export default AuditModal;
