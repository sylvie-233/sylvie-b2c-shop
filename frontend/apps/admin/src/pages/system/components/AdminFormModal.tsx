import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Checkbox,
  FormField,
  Icon,
  Input,
  Modal,
  Skeleton,
  Tag,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorBanner, FormHint } from './Feedback';
import { ACCOUNT_PATTERN, EMAIL_PATTERN, MOBILE_PATTERN } from './systemMeta';

type AdminItemDto = components['schemas']['AdminItemDto'];
type AdminSaveRequest = components['schemas']['AdminSaveRequest'];
type RoleItemDto = components['schemas']['RoleItemDto'];

type AdminFormMode = 'create' | 'edit';

interface FieldErrors {
  username?: string;
  password?: string;
  nickname?: string;
  mobile?: string;
  email?: string;
  remark?: string;
}

export interface AdminFormModalProps {
  open: boolean;
  mode: AdminFormMode;
  admin: AdminItemDto | null;
  roles: RoleItemDto[];
  rolesLoading: boolean;
  rolesError: string | null;
  onRetryRoles: () => void;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * 新增 / 编辑管理员弹窗。
 * 编辑时不会提交 username/password；角色列表加载失败时禁止提交，避免误清空已有角色。
 */
export function AdminFormModal({
  open,
  mode,
  admin,
  roles,
  rolesLoading,
  rolesError,
  onRetryRoles,
  onClose,
  onSaved,
}: AdminFormModalProps) {
  const toast = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [remark, setRemark] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && admin) {
      setUsername(admin.username);
      setPassword('');
      setNickname(admin.nickname);
      setMobile(admin.mobile);
      setEmail(admin.email);
      setRemark(admin.remark);
      setSelectedRoleIds(admin.roleIds);
    } else {
      setUsername('');
      setPassword('');
      setNickname('');
      setMobile('');
      setEmail('');
      setRemark('');
      setSelectedRoleIds([]);
    }
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, mode, admin]);

  const rolesUnavailable = rolesLoading || Boolean(rolesError);
  const hasSuperRole = selectedRoleIds.some(
    (id) => roles.find((role) => role.id === id)?.code === 'super_admin',
  );
  const missingSuperRole =
    mode === 'edit' && Boolean(admin?.isSuper) && !rolesUnavailable && !hasSuperRole;

  const toggleRole = (roleId: number) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (mode === 'create') {
      const name = username.trim();
      if (!name) {
        next.username = '请输入用户名';
      } else if (name.length < 3 || name.length > 32) {
        next.username = '用户名长度需为 3–32 位';
      } else if (!ACCOUNT_PATTERN.test(name)) {
        next.username = '用户名只能包含字母、数字、下划线';
      }
      if (!password) {
        next.password = '请输入初始密码';
      } else if (password.length < 6 || password.length > 32) {
        next.password = '密码长度需为 6–32 位';
      }
    }
    const nick = nickname.trim();
    if (!nick) {
      next.nickname = '请输入昵称';
    } else if (nick.length > 32) {
      next.nickname = '昵称最多 32 个字符';
    }
    const mob = mobile.trim();
    if (mob && !MOBILE_PATTERN.test(mob)) {
      next.mobile = '请输入正确的 11 位手机号';
    }
    const mail = email.trim();
    if (mail && mail.length > 128) {
      next.email = '邮箱最多 128 个字符';
    } else if (mail && !EMAIL_PATTERN.test(mail)) {
      next.email = '请输入正确的邮箱地址';
    }
    if (remark.length > 255) {
      next.remark = '备注最多 255 个字符';
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || rolesUnavailable) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const body: AdminSaveRequest = {
      nickname: nickname.trim(),
      mobile: mobile.trim(),
      email: email.trim(),
      roleIds: selectedRoleIds,
      remark: remark.trim(),
    };
    if (mode === 'create') {
      body.username = username.trim();
      body.password = password;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (mode === 'create') {
        await apiCall<AdminItemDto>(adminClient.POST('/api/admin/admins', { body }));
        toast.success('管理员创建成功');
      } else if (admin) {
        await apiCall<AdminItemDto>(
          adminClient.PUT('/api/admin/admins/{id}', {
            params: { path: { id: admin.id } },
            body,
          }),
        );
        toast.success('管理员信息已更新');
      }
      onSaved();
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '保存管理员失败，请稍后重试');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => {
    if (submitting) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={mode === 'create' ? '新增管理员' : '编辑管理员'}
      description={
        mode === 'create'
          ? '创建后台账号并分配角色；用户名创建后不可修改。'
          : `修改 ${admin?.username ?? ''} 的昵称、联系方式、角色与备注。`
      }
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="system-admin-form"
            size="md"
            loading={submitting}
            disabled={rolesUnavailable}
          >
            {mode === 'create' ? '创建管理员' : '保存修改'}
          </Button>
        </>
      }
    >
      <form id="system-admin-form" noValidate className="space-y-4" onSubmit={handleSubmit}>
        <FormErrorBanner message={formError} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="用户名"
            htmlFor="admin-form-username"
            required={mode === 'create'}
            error={errors.username}
            hint={mode === 'create' ? '3–32 位字母、数字或下划线' : undefined}
          >
            <Input
              id="admin-form-username"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
              }}
              placeholder="如 operator01"
              autoComplete="off"
              maxLength={32}
              disabled={mode === 'edit' || submitting}
              invalid={Boolean(errors.username)}
            />
          </FormField>

          {mode === 'create' ? (
            <FormField
              label="初始密码"
              htmlFor="admin-form-password"
              required
              error={errors.password}
              hint="6–32 位，建议包含字母、数字与符号"
            >
              <Input
                id="admin-form-password"
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder="请输入初始密码"
                autoComplete="new-password"
                maxLength={32}
                disabled={submitting}
                invalid={Boolean(errors.password)}
              />
            </FormField>
          ) : (
            <FormField label="昵称" htmlFor="admin-form-nickname" required error={errors.nickname}>
              <Input
                id="admin-form-nickname"
                value={nickname}
                onChange={(event) => {
                  setNickname(event.target.value);
                  if (errors.nickname) setErrors((prev) => ({ ...prev, nickname: undefined }));
                }}
                placeholder="用于后台展示的显示名"
                maxLength={32}
                disabled={submitting}
                invalid={Boolean(errors.nickname)}
              />
            </FormField>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {mode === 'create' ? (
            <FormField label="昵称" htmlFor="admin-form-nickname" required error={errors.nickname}>
              <Input
                id="admin-form-nickname"
                value={nickname}
                onChange={(event) => {
                  setNickname(event.target.value);
                  if (errors.nickname) setErrors((prev) => ({ ...prev, nickname: undefined }));
                }}
                placeholder="用于后台展示的显示名"
                maxLength={32}
                disabled={submitting}
                invalid={Boolean(errors.nickname)}
              />
            </FormField>
          ) : null}

          <FormField label="手机号" htmlFor="admin-form-mobile" error={errors.mobile}>
            <Input
              id="admin-form-mobile"
              value={mobile}
              onChange={(event) => {
                setMobile(event.target.value);
                if (errors.mobile) setErrors((prev) => ({ ...prev, mobile: undefined }));
              }}
              placeholder="选填，11 位手机号"
              inputMode="numeric"
              maxLength={11}
              disabled={submitting}
              invalid={Boolean(errors.mobile)}
            />
          </FormField>

          {mode === 'edit' ? (
            <FormField label="邮箱" htmlFor="admin-form-email" error={errors.email}>
              <Input
                id="admin-form-email"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="选填，用于接收系统通知"
                maxLength={128}
                disabled={submitting}
                invalid={Boolean(errors.email)}
              />
            </FormField>
          ) : null}
        </div>

        {mode === 'create' ? (
          <FormField label="邮箱" htmlFor="admin-form-email" error={errors.email}>
            <Input
              id="admin-form-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder="选填，用于接收系统通知"
              maxLength={64}
              disabled={submitting}
              invalid={Boolean(errors.email)}
            />
          </FormField>
        ) : null}

        <FormField
          label="分配角色"
          hint="可多选；勾选 super_admin 角色会使该账号成为超级管理员。"
        >
          {rolesLoading ? (
            <div className="space-y-2 rounded-xl border border-ink-200 bg-ink-50/60 p-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex items-center gap-2.5">
                  <Skeleton className="h-[18px] w-[18px]" radius="md" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </div>
          ) : rolesError ? (
            <div className="space-y-2 rounded-xl border border-danger-200 bg-danger-50/60 p-3">
              <p className="flex items-start gap-2 text-xs leading-5 text-danger-700">
                <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
                <span className="break-words">角色列表加载失败：{rolesError}</span>
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Icon name="refresh" size={13} />}
                onClick={onRetryRoles}
              >
                重试加载角色
              </Button>
            </div>
          ) : roles.length === 0 ? (
            <div className="rounded-xl border border-ink-200 bg-ink-50/60 px-3 py-3 text-xs text-ink-500">
              暂无可用角色，可先到「角色权限」创建角色后再分配。
            </div>
          ) : (
            <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-xl border border-ink-200 bg-ink-50/40 p-2">
              {roles.map((role) => {
                const checked = selectedRoleIds.includes(role.id);
                return (
                  <Checkbox
                    key={role.id}
                    checked={checked}
                    disabled={submitting}
                    onChange={() => toggleRole(role.id)}
                    className="w-full rounded-lg px-2 py-2 transition-colors hover:bg-surface"
                    label={
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-ink-800">{role.name}</span>
                        <span className="font-mono text-[11px] text-ink-400">{role.code}</span>
                        {role.isSystem ? (
                          <Tag tone="neutral" size="sm">
                            内置
                          </Tag>
                        ) : null}
                        {role.code === 'super_admin' ? (
                          <Tag tone="brand" size="sm">
                            超管
                          </Tag>
                        ) : null}
                        {role.status === 1 ? (
                          <Tag tone="warning" size="sm">
                            已停用
                          </Tag>
                        ) : null}
                      </span>
                    }
                  />
                );
              })}
            </div>
          )}
        </FormField>

        {missingSuperRole ? (
          <FormHint tone="warning">
            该账号为超级管理员，必须保留 super_admin 角色，否则保存会被后端拒绝。
          </FormHint>
        ) : null}

        <FormField label="备注" htmlFor="admin-form-remark" error={errors.remark}>
          <Textarea
            id="admin-form-remark"
            rows={3}
            value={remark}
            onChange={(event) => {
              setRemark(event.target.value);
              if (errors.remark) setErrors((prev) => ({ ...prev, remark: undefined }));
            }}
            placeholder="选填，最多 255 个字符"
            maxLength={255}
            disabled={submitting}
            invalid={Boolean(errors.remark)}
          />
        </FormField>
      </form>
    </Modal>
  );
}

export default AdminFormModal;
