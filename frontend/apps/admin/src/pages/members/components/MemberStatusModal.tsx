import { useState } from 'react';
import type { components } from '@sylvie/api-client';
import { Button, FormField, Icon, Modal, Textarea, useToast, cn } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';

type MemberAdminDto = components['schemas']['MemberAdminDto'];

const FORM_ID = 'member-status-form';

export interface MemberStatusModalProps {
  member: Pick<MemberAdminDto, 'id' | 'mobile' | 'nickname' | 'status' | 'blacklistReason'>;
  onClose: () => void;
  onUpdated: (member: MemberAdminDto) => void;
}

/** 会员启用/禁用：目标状态取反；禁用时必须填写原因，成功后会员被强制下线。 */
export function MemberStatusModal({ member, onClose, onUpdated }: MemberStatusModalProps) {
  const toast = useToast();
  const targetStatus: 0 | 1 = member.status === 0 ? 1 : 0;
  const disabling = targetStatus === 1;

  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;

    const reasonText = reason.trim();
    if (disabling && !reasonText) {
      setError('请填写禁用/拉黑原因');
      return;
    }
    if (reasonText.length > 255) {
      setError('原因不能超过 255 字');
      return;
    }
    setError(undefined);
    setSubmitError(null);

    setSubmitting(true);
    try {
      const updated = await apiCall<MemberAdminDto>(
        adminClient.PUT('/api/admin/members/{id}/status', {
          params: { path: { id: member.id } },
          body: { status: targetStatus, reason: reasonText || undefined },
        }),
      );
      onUpdated(updated);
      toast.success(disabling ? '会员已禁用' : '会员已启用');
      onClose();
    } catch (err) {
      const message = getErrorMessage(
        err,
        disabling ? '禁用会员失败，请稍后重试' : '启用会员失败，请稍后重试',
      );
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
      title={disabling ? '禁用会员' : '启用会员'}
      description={`会员 #${member.id} · ${member.nickname || '未设置昵称'} · ${member.mobile}`}
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant={disabling ? 'danger' : 'primary'}
            loading={submitting}
          >
            {disabling ? '确认禁用' : '确认启用'}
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
        <div
          className={cn(
            'flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs leading-5',
            disabling
              ? 'border-danger-200 bg-danger-50 text-danger-700'
              : 'border-success-200 bg-success-50 text-success-700',
          )}
        >
          <Icon
            name={disabling ? 'alert-circle' : 'check-circle'}
            size={15}
            className="mt-0.5 shrink-0"
          />
          <span className="min-w-0">
            {disabling
              ? '禁用后该会员将被强制下线、清除全部登录令牌，且无法再登录商城或下单；加入黑名单后前台登录将提示账号受限。'
              : '启用后该会员将恢复正常登录与购物权限，原黑名单原因会被清空。'}
          </span>
        </div>

        {disabling && member.blacklistReason ? (
          <div className="rounded-xl border border-ink-100 bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-ink-600">
            <span className="font-medium text-ink-800">当前禁用原因：</span>
            {member.blacklistReason}
          </div>
        ) : null}

        <FormField
          label={disabling ? '禁用原因' : '启用备注'}
          required={disabling}
          htmlFor="member-status-reason"
          error={error}
          hint={disabling ? '必填，最多 255 字，将记录为该会员的黑名单原因' : '选填，最多 255 字'}
        >
          <Textarea
            id="member-status-reason"
            rows={3}
            maxLength={255}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (error) setError(undefined);
              if (submitError) setSubmitError(null);
            }}
            placeholder={
              disabling
                ? '请填写禁用原因（必填，最多 255 字）'
                : '可填写启用备注（选填，最多 255 字）'
            }
            invalid={Boolean(error)}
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

export default MemberStatusModal;
