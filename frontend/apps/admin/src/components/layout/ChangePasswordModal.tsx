import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Button, FormField, Icon, Input, Modal, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, '请输入原密码').max(64, '原密码长度不正确'),
    newPassword: z.string().min(6, '新密码至少 6 位').max(32, '新密码最多 32 位'),
    confirmPassword: z.string().min(1, '请再次输入新密码'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword'],
  })
  .refine((values) => values.newPassword !== values.oldPassword, {
    message: '新密码不能与原密码相同',
    path: ['newPassword'],
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

export interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * 修改当前管理员密码弹窗。
 * 成功后后端会吊销该管理员全部令牌，因此前端立即清理登录态并跳转登录页重新登录。
 */
export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<PasswordFormValues>({
    defaultValues: { oldPassword: '', newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (open) {
      reset();
      setFormError(null);
      setSubmitting(false);
    }
  }, [open, reset]);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    clearErrors();

    const parsed = passwordSchema.safeParse(values);
    if (!parsed.success) {
      // 每个字段只展示第一条校验错误（避免 refine 覆盖基础必填/长度提示）
      const firstErrorByField = new Map<string, string>();
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          typeof field === 'string' &&
          (field === 'oldPassword' || field === 'newPassword' || field === 'confirmPassword') &&
          !firstErrorByField.has(field)
        ) {
          firstErrorByField.set(field, issue.message);
        }
      }
      for (const [field, message] of firstErrorByField) {
        if (field === 'oldPassword' || field === 'newPassword' || field === 'confirmPassword') {
          setError(field, { type: 'validation', message });
        }
      }
      return;
    }

    setSubmitting(true);
    try {
      await apiCall(
        adminClient.PUT('/api/admin/auth/password', {
          body: {
            oldPassword: parsed.data.oldPassword,
            newPassword: parsed.data.newPassword,
          },
        }),
      );
      toast.success('密码修改成功，请使用新密码重新登录');
      // 后端已吊销全部令牌，本地直接清空会话
      useAuthStore.getState().logout();
      queryClient.clear();
      setSubmitting(false);
      onClose();
      navigate('/login', { replace: true });
    } catch (error) {
      setFormError(getErrorMessage(error, '密码修改失败，请重试'));
      setSubmitting(false);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      title="修改密码"
      description="修改成功后当前登录会话将失效，需要使用新密码重新登录。"
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="admin-change-password-form" loading={submitting}>
            确认修改
          </Button>
        </>
      }
    >
      <form
        id="admin-change-password-form"
        noValidate
        onSubmit={onSubmit}
        onChange={() => {
          if (formError) setFormError(null);
          if (errors.oldPassword) clearErrors('oldPassword');
          if (errors.newPassword) clearErrors('newPassword');
          if (errors.confirmPassword) clearErrors('confirmPassword');
        }}
        className="space-y-4"
      >
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={17} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{formError}</span>
          </div>
        ) : null}

        <FormField label="原密码" htmlFor="admin-old-password" error={errors.oldPassword?.message} required>
          <Input
            id="admin-old-password"
            type="password"
            autoComplete="current-password"
            placeholder="请输入当前密码"
            invalid={Boolean(errors.oldPassword)}
            disabled={submitting}
            {...register('oldPassword')}
          />
        </FormField>

        <FormField label="新密码" htmlFor="admin-new-password" error={errors.newPassword?.message} required>
          <Input
            id="admin-new-password"
            type="password"
            autoComplete="new-password"
            placeholder="6–32 位新密码"
            invalid={Boolean(errors.newPassword)}
            disabled={submitting}
            {...register('newPassword')}
          />
        </FormField>

        <FormField
          label="确认新密码"
          htmlFor="admin-confirm-password"
          error={errors.confirmPassword?.message}
          required
        >
          <Input
            id="admin-confirm-password"
            type="password"
            autoComplete="new-password"
            placeholder="请再次输入新密码"
            invalid={Boolean(errors.confirmPassword)}
            disabled={submitting}
            {...register('confirmPassword')}
          />
        </FormField>

        <p className="flex items-start gap-2 rounded-xl bg-ink-50 px-3 py-2.5 text-xs leading-5 text-ink-500">
          <Icon name="info" size={14} className="mt-0.5 shrink-0 text-ink-400" />
          <span>新密码长度需为 6–32 位，且不能与原密码相同。修改后该管理员的所有登录令牌将被吊销。</span>
        </p>
      </form>
    </Modal>
  );
}

export default ChangePasswordModal;
