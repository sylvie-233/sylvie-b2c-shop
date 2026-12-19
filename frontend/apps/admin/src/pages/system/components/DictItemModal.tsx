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

type DictItemDto = components['schemas']['DictItemDto'];

type DictItemFormMode = 'create' | 'edit';

interface FieldErrors {
  label?: string;
  value?: string;
  sort?: string;
  remark?: string;
}

export interface DictItemModalProps {
  open: boolean;
  mode: DictItemFormMode;
  dictTypeId: number | null;
  typeName: string;
  item: DictItemDto | null;
  onClose: () => void;
  onSaved: () => void;
}

/** 新增 / 编辑字典项弹窗（同一字典类型下 value 唯一）。 */
export function DictItemModal({
  open,
  mode,
  dictTypeId,
  typeName,
  item,
  onClose,
  onSaved,
}: DictItemModalProps) {
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [sort, setSort] = useState('0');
  const [status, setStatus] = useState<0 | 1>(0);
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && item) {
      setLabel(item.label);
      setValue(item.value);
      setSort(String(item.sort));
      setStatus(item.status === 1 ? 1 : 0);
      setRemark(item.remark);
    } else {
      setLabel('');
      setValue('');
      setSort('0');
      setStatus(0);
      setRemark('');
    }
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, mode, item]);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || dictTypeId === null) return;

    const nextErrors: FieldErrors = {};
    const labelText = label.trim();
    const valueText = value.trim();
    const sortText = sort.trim();

    if (!labelText) {
      nextErrors.label = '请输入展示文案';
    } else if (labelText.length > 64) {
      nextErrors.label = '展示文案最多 64 个字符';
    }
    if (!valueText) {
      nextErrors.value = '请输入字典值';
    } else if (valueText.length > 64) {
      nextErrors.value = '字典值最多 64 个字符';
    }
    if (!sortText) {
      nextErrors.sort = '请输入排序值';
    } else if (!/^\d+$/.test(sortText) || Number(sortText) > 999999) {
      nextErrors.sort = '排序值需为 0–999999 的整数';
    }
    if (remark.length > 255) {
      nextErrors.remark = '备注最多 255 个字符';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const body = {
      label: labelText,
      value: valueText,
      sort: Number(sortText),
      status,
      remark: remark.trim(),
    };

    setSubmitting(true);
    setFormError(null);
    try {
      if (mode === 'create') {
        await apiCall<DictItemDto>(
          adminClient.POST('/api/admin/dicts/{id}/items', {
            params: { path: { id: dictTypeId } },
            body,
          }),
        );
        toast.success(`字典项「${labelText}」已添加到「${typeName}」`);
      } else if (item) {
        await apiCall<DictItemDto>(
          adminClient.PUT('/api/admin/dict-items/{id}', {
            params: { path: { id: item.id } },
            body,
          }),
        );
        toast.success(`字典项「${labelText}」已更新`);
      }
      onSaved();
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '保存字典项失败，请稍后重试');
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
      title={mode === 'create' ? '新增字典项' : '编辑字典项'}
      description={`所属字典类型：${typeName || '—'}；同一字典类型下字典值不可重复。`}
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="system-dict-item-form"
            size="md"
            loading={submitting}
            disabled={dictTypeId === null}
          >
            {mode === 'create' ? '创建字典项' : '保存修改'}
          </Button>
        </>
      }
    >
      <form id="system-dict-item-form" noValidate className="space-y-4" onSubmit={handleSubmit}>
        <FormErrorBanner message={formError} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="展示文案" htmlFor="dict-item-label" required error={errors.label}>
            <Input
              id="dict-item-label"
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                if (errors.label) setErrors((prev) => ({ ...prev, label: undefined }));
              }}
              placeholder="如 微信支付"
              maxLength={64}
              disabled={submitting}
              invalid={Boolean(errors.label)}
            />
          </FormField>
          <FormField
            label="字典值"
            htmlFor="dict-item-value"
            required
            error={errors.value}
            hint="存储与接口返回值，如 1、SF"
          >
            <Input
              id="dict-item-value"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (errors.value) setErrors((prev) => ({ ...prev, value: undefined }));
              }}
              placeholder="如 1"
              maxLength={64}
              disabled={submitting}
              invalid={Boolean(errors.value)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="排序值"
            htmlFor="dict-item-sort"
            required
            error={errors.sort}
            hint="数值越小越靠前"
          >
            <Input
              id="dict-item-sort"
              type="number"
              min={0}
              step={1}
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                if (errors.sort) setErrors((prev) => ({ ...prev, sort: undefined }));
              }}
              placeholder="0"
              inputMode="numeric"
              disabled={submitting}
              invalid={Boolean(errors.sort)}
            />
          </FormField>

          <FormField
            label="状态"
            htmlFor="dict-item-status"
            hint={status === 0 ? '前台公开接口将返回该字典项' : '停用后前台公开接口不返回'}
          >
            <div className="flex h-10 items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/40 px-3.5">
              <Switch
                id="dict-item-status"
                checked={status === 0}
                onCheckedChange={(checked) => setStatus(checked ? 0 : 1)}
                disabled={submitting}
                size="sm"
                label={
                  <span className="text-sm font-medium text-ink-800">
                    {status === 0 ? '启用' : '停用'}
                  </span>
                }
              />
            </div>
          </FormField>
        </div>

        <FormField label="备注" htmlFor="dict-item-remark" error={errors.remark}>
          <Textarea
            id="dict-item-remark"
            rows={2}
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

export default DictItemModal;
