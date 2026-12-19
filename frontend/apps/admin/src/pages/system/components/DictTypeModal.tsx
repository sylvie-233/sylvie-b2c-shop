import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Input,
  Modal,
  Switch,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorBanner } from './Feedback';
import { CODE_PATTERN } from './systemMeta';

type DictTypeDto = components['schemas']['DictTypeDto'];

type DictTypeFormMode = 'create' | 'edit';

interface FieldErrors {
  code?: string;
  name?: string;
  remark?: string;
}

export interface DictTypeModalProps {
  open: boolean;
  mode: DictTypeFormMode;
  dictType: DictTypeDto | null;
  onClose: () => void;
  onSaved: (saved: DictTypeDto) => void;
}

/** 新增 / 编辑字典类型弹窗。 */
export function DictTypeModal({
  open,
  mode,
  dictType,
  onClose,
  onSaved,
}: DictTypeModalProps) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [status, setStatus] = useState<0 | 1>(0);
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && dictType) {
      setCode(dictType.code);
      setName(dictType.name);
      setStatus(dictType.status === 1 ? 1 : 0);
      setRemark(dictType.remark);
    } else {
      setCode('');
      setName('');
      setStatus(0);
      setRemark('');
    }
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, mode, dictType]);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: FieldErrors = {};
    if (mode === 'create') {
      const value = code.trim();
      if (!value) {
        nextErrors.code = '请输入字典编码';
      } else if (value.length < 2 || value.length > 64) {
        nextErrors.code = '字典编码长度需为 2–64 位';
      } else if (!CODE_PATTERN.test(value)) {
        nextErrors.code = '字典编码只能包含小写字母、数字、下划线';
      }
    }
    const dictName = name.trim();
    if (!dictName) {
      nextErrors.name = '请输入字典名称';
    } else if (dictName.length > 64) {
      nextErrors.name = '字典名称最多 64 个字符';
    }
    if (remark.length > 255) {
      nextErrors.remark = '备注最多 255 个字符';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      let saved: DictTypeDto;
      if (mode === 'create') {
        saved = await apiCall<DictTypeDto>(
          adminClient.POST('/api/admin/dicts', {
            body: { code: code.trim(), name: dictName, status, remark: remark.trim() },
          }),
        );
        toast.success(`字典类型「${dictName}」创建成功`);
      } else if (dictType) {
        saved = await apiCall<DictTypeDto>(
          adminClient.PUT('/api/admin/dicts/{id}', {
            params: { path: { id: dictType.id } },
            body: { code: dictType.code, name: dictName, status, remark: remark.trim() },
          }),
        );
        toast.success(`字典类型「${dictName}」已更新`);
      } else {
        throw new Error('缺少字典类型信息');
      }
      onSaved(saved);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '保存字典类型失败，请稍后重试');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={mode === 'create' ? '新增字典类型' : '编辑字典类型'}
      description={
        mode === 'create'
          ? '字典编码用于前台/接口按编码获取选项，创建后不可修改。'
          : `修改字典类型 ${dictType?.code ?? ''} 的名称、状态与备注。`
      }
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="system-dict-type-form" size="md" loading={submitting}>
            {mode === 'create' ? '创建类型' : '保存修改'}
          </Button>
        </>
      }
    >
      <form id="system-dict-type-form" noValidate className="space-y-4" onSubmit={handleSubmit}>
        <FormErrorBanner message={formError} />
        <FormField
          label="字典编码"
          htmlFor="dict-type-code"
          required={mode === 'create'}
          error={errors.code}
          hint={
            mode === 'create'
              ? '2–64 位小写字母、数字、下划线，如 order_source'
              : '字典编码创建后不可修改'
          }
        >
          <Input
            id="dict-type-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
            }}
            placeholder="如 order_source"
            maxLength={64}
            disabled={mode === 'edit' || submitting}
            invalid={Boolean(errors.code)}
          />
        </FormField>

        <FormField label="字典名称" htmlFor="dict-type-name" required error={errors.name}>
          <Input
            id="dict-type-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            placeholder="如 订单来源"
            maxLength={64}
            disabled={submitting}
            invalid={Boolean(errors.name)}
          />
        </FormField>

        <FormField
          label="状态"
          htmlFor="dict-type-status"
          hint="停用后前台公开字典接口将不再返回该类型下的字典项"
        >
          <div className="flex items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/40 px-3.5 py-2.5">
            <Switch
              id="dict-type-status"
              checked={status === 0}
              onCheckedChange={(checked) => setStatus(checked ? 0 : 1)}
              disabled={submitting}
              label={
                <span className="text-sm font-medium text-ink-800">
                  {status === 0 ? '启用' : '停用'}
                </span>
              }
            />
          </div>
        </FormField>

        <FormField label="备注" htmlFor="dict-type-remark" error={errors.remark}>
          <Textarea
            id="dict-type-remark"
            rows={3}
            value={remark}
            onChange={(event) => {
              setRemark(event.target.value);
              if (errors.remark) setErrors((prev) => ({ ...prev, remark: undefined }));
            }}
            placeholder="选填，说明该字典的用途"
            maxLength={255}
            disabled={submitting}
            invalid={Boolean(errors.remark)}
          />
        </FormField>
      </form>
    </Modal>
  );
}

export default DictTypeModal;
