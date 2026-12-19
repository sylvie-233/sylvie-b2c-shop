import { useState } from 'react';
import type { components } from '@sylvie/api-client';
import { Button, FormField, Icon, Input, Modal, Textarea, cn, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { formatPoints } from './memberMeta';

type MemberAdminDto = components['schemas']['MemberAdminDto'];

const FORM_ID = 'member-points-form';
const MAX_ADJUST = 10000;
const INTEGER_PATTERN = /^[+-]?\d+$/;
const QUICK_AMOUNTS = [100, 500, -100, -500];

export interface PointsAdjustModalProps {
  member: Pick<MemberAdminDto, 'id' | 'mobile' | 'nickname' | 'pointsBalance'>;
  onClose: () => void;
  onUpdated: (member: MemberAdminDto) => void;
}

/** 手动调整会员积分：变动值非 0 且绝对值 ≤ 10000，扣减后余额不得为负，原因必填。 */
export function PointsAdjustModal({ member, onClose, onUpdated }: PointsAdjustModalProps) {
  const toast = useToast();
  const [changeQty, setChangeQty] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ changeQty?: string; reason?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const trimmedQty = changeQty.trim();
  const parsedDelta =
    INTEGER_PATTERN.test(trimmedQty) && trimmedQty !== ''
      ? Number.parseInt(trimmedQty, 10)
      : Number.NaN;
  const deltaValid =
    Number.isSafeInteger(parsedDelta) &&
    parsedDelta !== 0 &&
    Math.abs(parsedDelta) <= MAX_ADJUST &&
    member.pointsBalance + parsedDelta >= 0;
  const previewBalance = Number.isFinite(parsedDelta)
    ? member.pointsBalance + parsedDelta
    : member.pointsBalance;

  const handleSubmit = async () => {
    if (submitting) return;

    const nextErrors: { changeQty?: string; reason?: string } = {};
    let delta: number | null = null;

    if (!trimmedQty) {
      nextErrors.changeQty = '请输入积分变动值';
    } else if (!INTEGER_PATTERN.test(trimmedQty)) {
      nextErrors.changeQty = '积分变动值必须为整数（正数增加，负数扣减）';
    } else {
      const value = Number.parseInt(trimmedQty, 10);
      if (!Number.isSafeInteger(value)) {
        nextErrors.changeQty = '积分变动值超出范围';
      } else if (value === 0) {
        nextErrors.changeQty = '积分变动值不能为 0';
      } else if (Math.abs(value) > MAX_ADJUST) {
        nextErrors.changeQty = `单次调整绝对值不能超过 ${MAX_ADJUST}`;
      } else if (member.pointsBalance + value < 0) {
        nextErrors.changeQty = `积分余额不足，当前仅剩 ${formatPoints(member.pointsBalance)} 积分`;
      } else {
        delta = value;
      }
    }

    const reasonText = reason.trim();
    if (!reasonText) nextErrors.reason = '请填写调整原因';
    else if (reasonText.length > 255) nextErrors.reason = '调整原因不能超过 255 字';

    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0 || delta === null) return;

    setSubmitting(true);
    try {
      const updated = await apiCall<MemberAdminDto>(
        adminClient.POST('/api/admin/members/{id}/points', {
          params: { path: { id: member.id } },
          body: { changeQty: delta, reason: reasonText },
        }),
      );
      onUpdated(updated);
      toast.success(`积分调整成功，当前余额 ${formatPoints(updated.pointsBalance)} 积分`);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '调整积分失败，请稍后重试');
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
      title="调整积分"
      description={`会员 #${member.id} · ${member.nickname || '未设置昵称'} · ${member.mobile}`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            确认调整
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
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
          <div>
            <p className="text-xs text-ink-500">当前积分余额</p>
            <p className="mt-1 text-lg font-semibold text-ink-900 tabular-nums">
              {formatPoints(member.pointsBalance)}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-500">调整后余额（预览）</p>
            <p
              className={cn(
                'mt-1 text-lg font-semibold tabular-nums',
                Number.isFinite(parsedDelta) && parsedDelta !== 0
                  ? deltaValid
                    ? previewBalance >= 0
                      ? 'text-brand-600'
                      : 'text-danger-600'
                    : 'text-danger-600'
                  : 'text-ink-400',
              )}
            >
              {formatPoints(previewBalance)}
            </p>
          </div>
        </div>

        <FormField
          label="积分变动值"
          required
          htmlFor="member-points-change"
          error={errors.changeQty}
          hint={`正数增加、负数扣减；单次绝对值不超过 ${MAX_ADJUST}，扣减后余额不能为负`}
        >
          <Input
            id="member-points-change"
            value={changeQty}
            onChange={(event) => {
              setChangeQty(event.target.value);
              if (errors.changeQty) setErrors((prev) => ({ ...prev, changeQty: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="如：+100 或 -50"
            inputMode="numeric"
            invalid={Boolean(errors.changeQty)}
            disabled={submitting}
            rightSlot={<span className="text-xs text-ink-400">积分</span>}
            autoFocus
          />
        </FormField>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-500">快捷填入：</span>
          {QUICK_AMOUNTS.map((amount) => (
            <Button
              key={amount}
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setChangeQty(String(amount));
                if (errors.changeQty) setErrors((prev) => ({ ...prev, changeQty: undefined }));
                if (submitError) setSubmitError(null);
              }}
            >
              {amount > 0 ? `+${amount}` : amount}
            </Button>
          ))}
        </div>

        <FormField label="调整原因" required htmlFor="member-points-reason" error={errors.reason}>
          <Textarea
            id="member-points-reason"
            rows={3}
            maxLength={255}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (errors.reason) setErrors((prev) => ({ ...prev, reason: undefined }));
              if (submitError) setSubmitError(null);
            }}
            placeholder="请填写调整原因（必填，最多 255 字，将写入积分流水备注）"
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

export default PointsAdjustModal;
