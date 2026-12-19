import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Input,
  Modal,
  Select,
  Switch,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorBanner, FormHint } from './Feedback';
import { PermissionTree } from './PermissionTree';
import {
  ACCOUNT_PATTERN,
  DATA_SCOPE_HINTS,
  DATA_SCOPE_OPTIONS,
} from './systemMeta';

type RoleItemDto = components['schemas']['RoleItemDto'];
type RoleSaveRequest = components['schemas']['RoleSaveRequest'];
type PermissionNodeDto = components['schemas']['PermissionNodeDto'];

type RoleFormMode = 'create' | 'edit';

interface FieldErrors {
  code?: string;
  name?: string;
  remark?: string;
}

export interface RoleFormModalProps {
  open: boolean;
  mode: RoleFormMode;
  role: RoleItemDto | null;
  tree: PermissionNodeDto[];
  treeLoading: boolean;
  treeError: string | null;
  onRetryTree: () => void;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * 新增 / 编辑角色弹窗：基础信息 + 数据范围 + 权限树勾选。
 * 权限 ID 随 RoleSaveRequest.permissionIds 一并提交（后端在同一事务内全量替换）。
 */
export function RoleFormModal({
  open,
  mode,
  role,
  tree,
  treeLoading,
  treeError,
  onRetryTree,
  onClose,
  onSaved,
}: RoleFormModalProps) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [dataScope, setDataScope] = useState(0);
  const [status, setStatus] = useState<0 | 1>(0);
  const [remark, setRemark] = useState('');
  const [permissionIds, setPermissionIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSystem = mode === 'edit' && Boolean(role?.isSystem);
  const effectiveStatus: 0 | 1 = isSystem ? 0 : status;
  const treeUnavailable = treeLoading || Boolean(treeError);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && role) {
      setCode(role.code);
      setName(role.name);
      setDataScope(role.dataScope);
      setStatus(role.isSystem ? 0 : role.status === 1 ? 1 : 0);
      setRemark(role.remark);
      setPermissionIds(role.permissionIds);
    } else {
      setCode('');
      setName('');
      setDataScope(0);
      setStatus(0);
      setRemark('');
      setPermissionIds([]);
    }
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, mode, role]);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (mode === 'create') {
      const value = code.trim();
      if (!value) {
        next.code = '请输入角色编码';
      } else if (value.length < 2 || value.length > 32) {
        next.code = '角色编码长度需为 2–32 位';
      } else if (!ACCOUNT_PATTERN.test(value)) {
        next.code = '角色编码只能包含字母、数字、下划线';
      }
    }
    const roleName = name.trim();
    if (!roleName) {
      next.name = '请输入角色名称';
    } else if (roleName.length > 32) {
      next.name = '角色名称最多 32 个字符';
    }
    if (remark.length > 255) {
      next.remark = '备注最多 255 个字符';
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || treeUnavailable) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const body: RoleSaveRequest = {
      name: name.trim(),
      dataScope,
      remark: remark.trim(),
      status: effectiveStatus,
      permissionIds,
    };
    if (mode === 'create') {
      body.code = code.trim();
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (mode === 'create') {
        await apiCall<RoleItemDto>(adminClient.POST('/api/admin/roles', { body }));
        toast.success(`角色「${name.trim()}」创建成功`);
      } else if (role) {
        await apiCall<RoleItemDto>(
          adminClient.PUT('/api/admin/roles/{id}', {
            params: { path: { id: role.id } },
            body,
          }),
        );
        toast.success(`角色「${name.trim()}」已更新`);
      }
      onSaved();
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '保存角色失败，请稍后重试');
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
      title={mode === 'create' ? '新增角色' : '编辑角色'}
      description={
        mode === 'create'
          ? '创建角色并配置数据范围与菜单/按钮权限，可随后分配给管理员。'
          : `编辑角色 ${role?.code ?? ''} 的基础信息与权限。内置角色不可停用或删除。`
      }
      size="xl"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          {treeUnavailable ? (
            <span className="mr-auto text-xs text-ink-500">权限树加载完成后才可保存角色</span>
          ) : null}
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="system-role-form"
            size="md"
            loading={submitting}
            disabled={treeUnavailable}
          >
            {mode === 'create' ? '创建角色' : '保存修改'}
          </Button>
        </>
      }
    >
      <form id="system-role-form" noValidate className="space-y-4" onSubmit={handleSubmit}>
        <FormErrorBanner message={formError} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,290px)_minmax(0,1fr)]">
          <div className="space-y-4">
            <FormField
              label="角色编码"
              htmlFor="role-form-code"
              required={mode === 'create'}
              error={errors.code}
              hint={mode === 'create' ? '2–32 位字母、数字或下划线，创建后不可修改' : '角色编码创建后不可修改'}
            >
              <Input
                id="role-form-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder="如 operator"
                maxLength={32}
                disabled={mode === 'edit' || submitting}
                invalid={Boolean(errors.code)}
              />
            </FormField>

            <FormField label="角色名称" htmlFor="role-form-name" required error={errors.name}>
              <Input
                id="role-form-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="如 运营、客服"
                maxLength={32}
                disabled={submitting}
                invalid={Boolean(errors.name)}
              />
            </FormField>

            <FormField
              label="数据范围"
              htmlFor="role-form-data-scope"
              required
              hint={DATA_SCOPE_HINTS[dataScope]}
            >
              <Select
                id="role-form-data-scope"
                value={String(dataScope)}
                onChange={(event) => setDataScope(Number(event.target.value))}
                disabled={submitting}
                options={DATA_SCOPE_OPTIONS.map((option) => ({
                  value: String(option.value),
                  label: option.label,
                }))}
              />
            </FormField>

            <FormField
              label="状态"
              htmlFor="role-form-status"
              hint={
                isSystem
                  ? '内置角色受系统保护，不可停用'
                  : '停用后，拥有该角色的管理员将无法使用对应权限'
              }
            >
              <div className="flex items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/40 px-3.5 py-2.5">
                <Switch
                  id="role-form-status"
                  checked={effectiveStatus === 0}
                  onCheckedChange={(checked) => setStatus(checked ? 0 : 1)}
                  disabled={submitting || isSystem}
                  label={
                    <span className="text-sm font-medium text-ink-800">
                      {effectiveStatus === 0 ? '启用' : '停用'}
                    </span>
                  }
                />
              </div>
            </FormField>

            <FormField label="备注" htmlFor="role-form-remark" error={errors.remark}>
              <Textarea
                id="role-form-remark"
                rows={3}
                value={remark}
                onChange={(event) => {
                  setRemark(event.target.value);
                  if (errors.remark) setErrors((prev) => ({ ...prev, remark: undefined }));
                }}
                placeholder="选填，说明该角色的职责范围"
                maxLength={255}
                disabled={submitting}
                invalid={Boolean(errors.remark)}
              />
            </FormField>
          </div>

          <div className="min-w-0 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm leading-5 font-medium text-ink-800">
                权限配置
                <span aria-hidden="true" className="ml-0.5 text-danger-500">
                  *
                </span>
              </span>
              <span className="text-xs text-ink-400">菜单 / 按钮 / 接口权限</span>
            </div>
            {isSystem ? (
              <FormHint tone="warning">
                当前为内置角色：可调整权限与名称，但不可停用；修改权限将立即影响拥有该角色的管理员。
              </FormHint>
            ) : null}
            <PermissionTree
              nodes={tree}
              selectedIds={permissionIds}
              onChange={setPermissionIds}
              loading={treeLoading}
              error={treeError}
              onRetry={onRetryTree}
              disabled={submitting}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default RoleFormModal;
