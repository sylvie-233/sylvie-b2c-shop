import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Input,
  Modal,
  StatusBadge,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorBanner, FormHint } from './Feedback';
import { ADMIN_STATUS_MAP } from './systemMeta';

type AdminItemDto = components['schemas']['AdminItemDto'];

export interface AdminStatusTarget {
  admin: AdminItemDto;
  nextStatus: 0 | 1;
}

export interface AdminStatusModalProps {
  target: AdminStatusTarget | null;
  onClose: () => void;
  onSaved: () => void;
}

/** 启用/禁用管理员二次确认弹窗；自身与超管限制由后端校验，错误原样 Toast 展示。 */
export function AdminStatusModal({ target, onClose, onSaved }: AdminStatusModalProps) {
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSubmitting(false);
    setError(null);
  }, [target]);

  const open = Boolean(target);
  const disabling = target?.nextStatus === 1;

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const handleConfirm = async () => {
    if (!target || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiCall<AdminItemDto>(
        adminClient.PUT('/api/admin/admins/{id}/status', {
          params: { path: { id: target.admin.id } },
          body: { status: target.nextStatus },
        }),
      );
      toast.success(
        `已${disabling ? '禁用' : '启用'}管理员 ${target.admin.username}（${target.admin.nickname}）`,
      );
      onSaved();
      onClose();
    } catch (err) {
      const message = getErrorMessage(err, `${disabling ? '禁用' : '启用'}管理员失败，请稍后重试`);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={disabling ? '确认禁用管理员？' : '确认启用管理员？'}
      description={
        disabling
          ? '禁用后该管理员将无法登录后台，且现有登录令牌会立即失效。'
          : '启用后该管理员可重新登录后台并恢复原有角色权限。'
      }
      size="sm"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button
            variant={disabling ? 'danger' : 'primary'}
            size="md"
            loading={submitting}
            onClick={() => void handleConfirm()}
          >
            {disabling ? '确认禁用' : '确认启用'}
          </Button>
        </>
      }
    >
      {target ? (
        <div className="space-y-4">
          <FormErrorBanner message={error} />
          <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 bg-ink-50/60 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink-900">
                {target.admin.nickname}
                <span className="ml-1.5 font-mono text-xs font-normal text-ink-400">
                  @{target.admin.username}
                </span>
              </p>
              <div className="mt-1.5 flex items-center gap-1.5">
                <StatusBadge map={ADMIN_STATUS_MAP} value={target.admin.status} size="sm" />
                <Icon name="arrow-right" size={13} className="text-ink-400" />
                <StatusBadge map={ADMIN_STATUS_MAP} value={target.nextStatus} size="sm" />
              </div>
            </div>
            {target.admin.isSuper ? (
              <span className="shrink-0 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-700">
                超级管理员
              </span>
            ) : null}
          </div>
          <FormHint tone={disabling ? 'warning' : 'info'}>
            系统限制：不能修改自己的账号状态，也不能禁用超级管理员；如触发限制，后端会返回具体原因。
          </FormHint>
        </div>
      ) : null}
    </Modal>
  );
}

export interface AdminPasswordModalProps {
  target: AdminItemDto | null;
  onClose: () => void;
  onSaved: () => void;
}

interface PasswordErrors {
  newPassword?: string;
  confirmPassword?: string;
}

/** 重置管理员密码弹窗：新密码 6–32 位，成功后旧令牌全部吊销。 */
export function AdminPasswordModal({ target, onClose, onSaved }: AdminPasswordModalProps) {
  const toast = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setNewPassword('');
    setConfirmPassword('');
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [target]);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target || submitting) return;

    const nextErrors: PasswordErrors = {};
    if (!newPassword) {
      nextErrors.newPassword = '请输入新密码';
    } else if (newPassword.length < 6 || newPassword.length > 32) {
      nextErrors.newPassword = '新密码长度需为 6–32 位';
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = '请再次输入新密码';
    } else if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = '两次输入的新密码不一致';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await apiCall<unknown>(
        adminClient.PUT('/api/admin/admins/{id}/password', {
          params: { path: { id: target.id } },
          body: { password: newPassword },
        }),
      );
      toast.success(`已重置 ${target.username} 的登录密码`);
      onSaved();
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '重置密码失败，请稍后重试');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={close}
      title="重置管理员密码"
      description={
        target
          ? `为 ${target.nickname}（@${target.username}）设置新密码，重置后其全部登录令牌将立即吊销。`
          : undefined
      }
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="system-admin-password-form" size="md" loading={submitting}>
            确认重置
          </Button>
        </>
      }
    >
      <form
        id="system-admin-password-form"
        noValidate
        className="space-y-4"
        onSubmit={handleSubmit}
      >
        <FormErrorBanner message={formError} />
        <FormField
          label="新密码"
          htmlFor="admin-reset-password"
          required
          error={errors.newPassword}
          hint="6–32 位，建议包含字母、数字与符号"
        >
          <Input
            id="admin-reset-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              if (errors.newPassword) setErrors((prev) => ({ ...prev, newPassword: undefined }));
            }}
            placeholder="请输入新密码"
            maxLength={32}
            disabled={submitting}
            invalid={Boolean(errors.newPassword)}
          />
        </FormField>
        <FormField
          label="确认新密码"
          htmlFor="admin-reset-password-confirm"
          required
          error={errors.confirmPassword}
        >
          <Input
            id="admin-reset-password-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (errors.confirmPassword) {
                setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
            placeholder="请再次输入新密码"
            maxLength={32}
            disabled={submitting}
            invalid={Boolean(errors.confirmPassword)}
          />
        </FormField>
        <FormHint>新密码保存后立即生效；该管理员下次登录需使用新密码，当前会话将被强制退出。</FormHint>
      </form>
    </Modal>
  );
}
