import { useState } from 'react';
import type { components } from '@sylvie/api-client';
import { Button, FormField, Icon, Modal, Radio, Tag, Textarea, useToast, cn } from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { getAfterSaleTypeMeta } from './afterSaleMeta';

type AfterSaleDetailDto = components['schemas']['AfterSaleDetailDto'];

const FORM_ID = 'after-sale-receipt-form';

export interface ConfirmReceiptModalProps {
  detail: AfterSaleDetailDto;
  onClose: () => void;
  onUpdated: (detail: AfterSaleDetailDto) => void;
}

/** 售后收货确认：确认收到退回商品（进入退款/换货发货）或退回商品（回到待寄回）。 */
export function ConfirmReceiptModal({ detail, onClose, onUpdated }: ConfirmReceiptModalProps) {
  const toast = useToast();
  const typeMeta = getAfterSaleTypeMeta(detail.type);

  const [received, setReceived] = useState(true);
  const [remark, setRemark] = useState('');
  const [remarkError, setRemarkError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    const remarkText = remark.trim();
    if (remarkText.length > 255) {
      setRemarkError('备注不能超过 255 字');
      return;
    }
    setRemarkError(undefined);
    setSubmitError(null);

    setSubmitting(true);
    try {
      const updated = await apiCall<AfterSaleDetailDto>(
        adminClient.POST('/api/admin/after-sales/{no}/confirm-receipt', {
          params: { path: { no: detail.afterSaleNo } },
          body: { received, remark: remarkText || undefined },
        }),
      );
      onUpdated(updated);
      if (!received) {
        toast.success('已退回商品，等待买家重新寄回');
      } else if (detail.type === 1) {
        if (updated.status === 5) toast.success('已确认收货，退款已完成');
        else if (updated.status === 3) {
          toast.warning('已确认收货，但退款执行失败，请查看失败原因并重试');
        } else {
          toast.success('已确认收货');
        }
      } else if (detail.type === 2) {
        toast.success('已确认收货，请继续安排换货发货');
      } else {
        toast.success('已确认收货');
      }
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '确认收货失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const hint = !received
    ? '选择退回商品后，售后单将回到「待寄回」状态，买家可重新寄回；备注将作为退回原因（留空使用默认原因）。'
    : detail.type === 2
      ? '确认收货后售后单进入「换货发货」，请随后安排换货商品重新发出。'
      : `确认收货后将立即发起退款，退款成功售后单自动完成（审核金额 ${formatMoney(detail.approvedAmount)}）。`;

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="收货确认"
      description={`售后单 ${detail.afterSaleNo} · 核对退回商品后确认是否收货`}
      size="lg"
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            {received ? '确认收货' : '退回商品'}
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
            <p className="text-ink-500">审核金额</p>
            <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
              {formatMoney(detail.approvedAmount)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-ink-500">退回物流</p>
            <p
              className="mt-1 truncate text-xs font-medium text-ink-800"
              title={detail.returnTrackingNo}
            >
              {detail.returnCompanyName || detail.returnTrackingNo
                ? `${detail.returnCompanyName || '快递'} ${detail.returnTrackingNo}`
                : '未填写'}
            </p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-ink-800">收货结果</p>
          <div
            role="radiogroup"
            aria-label="收货结果"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <div
              className={cn(
                'flex items-start rounded-xl border p-3 transition-colors',
                received
                  ? 'border-brand-400 bg-brand-50/60'
                  : 'border-ink-200 bg-surface hover:border-ink-300',
                submitting && 'opacity-70',
              )}
            >
              <Radio
                name="after-sale-receipt-result"
                value="received"
                checked={received}
                onChange={() => {
                  setReceived(true);
                  if (submitError) setSubmitError(null);
                }}
                disabled={submitting}
                label="已收到退回商品"
                description={detail.type === 2 ? '进入换货发货' : '进入退款流程'}
              />
            </div>
            <div
              className={cn(
                'flex items-start rounded-xl border p-3 transition-colors',
                !received
                  ? 'border-danger-300 bg-danger-50/60'
                  : 'border-ink-200 bg-surface hover:border-ink-300',
                submitting && 'opacity-70',
              )}
            >
              <Radio
                name="after-sale-receipt-result"
                value="rejected"
                checked={!received}
                onChange={() => {
                  setReceived(false);
                  if (submitError) setSubmitError(null);
                }}
                disabled={submitting}
                label="未收到 / 影响二次销售"
                description="退回至待寄回，等待买家重新寄回"
              />
            </div>
          </div>
        </div>

        <div
          className={cn(
            'rounded-xl border px-3.5 py-3 text-xs leading-5',
            received
              ? 'border-info-200 bg-info-50 text-info-700'
              : 'border-warning-200 bg-warning-50 text-warning-700',
          )}
        >
          {hint}
        </div>

        <FormField label="备注" htmlFor="after-sale-receipt-remark" error={remarkError}>
          <Textarea
            id="after-sale-receipt-remark"
            rows={3}
            maxLength={255}
            value={remark}
            onChange={(event) => {
              setRemark(event.target.value);
              if (remarkError) setRemarkError(undefined);
              if (submitError) setSubmitError(null);
            }}
            placeholder="选填，最多 255 字（如：外包装破损、商品与描述一致等）"
            invalid={Boolean(remarkError)}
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

export default ConfirmReceiptModal;
