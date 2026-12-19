import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Select, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { parseNonNegativeInt, type SpecDimensionDto, type SpecTemplateDto } from './catalog';
import { TagInput } from './TagInput';

export interface SpecTemplateFormModalProps {
  /** null 表示新增；传入模板表示编辑 */
  template: SpecTemplateDto | null;
  onClose: () => void;
  onSaved: (saved: SpecTemplateDto, isEdit: boolean) => void;
}

interface DimEditor {
  key: string;
  name: string;
  values: string[];
}

let dimSeq = 0;
function nextDimKey(): string {
  dimSeq += 1;
  return `spec-dim-${Date.now()}-${dimSeq}`;
}

const MAX_DIMENSIONS = 3;
const MAX_VALUES_PER_DIM = 10;

/** 规格模板新增/编辑弹窗：名称、≤3 个规格维度（每维 ≥1 值）、排序与状态。 */
export function SpecTemplateFormModal({ template, onClose, onSaved }: SpecTemplateFormModalProps) {
  const toast = useToast();
  const isEdit = template !== null;

  const [name, setName] = useState(template?.name ?? '');
  const [dims, setDims] = useState<DimEditor[]>(() =>
    template && template.dimensions.length > 0
      ? template.dimensions.map((dim) => ({
          key: nextDimKey(),
          name: dim.name,
          values: [...dim.values],
        }))
      : [{ key: nextDimKey(), name: '', values: [] }],
  );
  const [sort, setSort] = useState(String(template?.sort ?? 0));
  const [status, setStatus] = useState<number>(template?.status === 1 ? 1 : 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearErrors = (...keys: string[]) => {
    setErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of keys) {
        if (key in next) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  const patchDim = (key: string, patch: Partial<DimEditor>) => {
    setDims((prev) => prev.map((dim) => (dim.key === key ? { ...dim, ...patch } : dim)));
    clearErrors(`dim.${key}.name`, `dim.${key}.values`);
    if (error) setError(null);
  };

  const addDim = () => {
    if (dims.length >= MAX_DIMENSIONS) {
      toast.warning(`最多添加 ${MAX_DIMENSIONS} 个规格维度`);
      return;
    }
    setDims((prev) => [...prev, { key: nextDimKey(), name: '', values: [] }]);
    clearErrors('dims');
  };

  const removeDim = (key: string) => {
    if (dims.length <= 1) {
      toast.warning('至少保留一个规格维度');
      return;
    }
    setDims((prev) => prev.filter((dim) => dim.key !== key));
    clearErrors('dims', `dim.${key}.name`, `dim.${key}.values`);
  };

  const validate = (): {
    ok: boolean;
    dimensions: SpecDimensionDto[];
    firstMessage: string | null;
  } => {
    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    if (!trimmedName) nextErrors.name = '请输入模板名称';
    else if (trimmedName.length > 64) nextErrors.name = '模板名称不能超过 64 个字符';

    const sortValue = parseNonNegativeInt(sort, 999_999_999);
    if (sortValue === null) nextErrors.sort = '排序需为非负整数';

    if (dims.length === 0) {
      nextErrors.dims = '至少需要一个规格维度';
    } else if (dims.length > MAX_DIMENSIONS) {
      nextErrors.dims = `规格维度最多 ${MAX_DIMENSIONS} 个`;
    }

    const seenNames = new Set<string>();
    const dimensions: SpecDimensionDto[] = [];
    for (const dim of dims) {
      const dimName = dim.name.trim();
      if (!dimName) {
        nextErrors[`dim.${dim.key}.name`] ??= '请输入维度名称';
      } else if (dimName.length > 32) {
        nextErrors[`dim.${dim.key}.name`] ??= '维度名称不能超过 32 个字符';
      } else if (seenNames.has(dimName)) {
        nextErrors[`dim.${dim.key}.name`] ??= `规格维度名称重复：${dimName}`;
      }

      const cleanedValues: string[] = [];
      for (const raw of dim.values) {
        const value = raw.trim();
        if (!value) continue;
        if (value.length > 64) {
          nextErrors[`dim.${dim.key}.values`] ??= '规格值长度不能超过 64 个字符';
          continue;
        }
        if (!cleanedValues.includes(value)) cleanedValues.push(value);
      }
      if (cleanedValues.length === 0) {
        nextErrors[`dim.${dim.key}.values`] ??= '该维度至少需要一个规格值';
      } else if (cleanedValues.length > MAX_VALUES_PER_DIM) {
        nextErrors[`dim.${dim.key}.values`] ??= `每个维度最多 ${MAX_VALUES_PER_DIM} 个规格值`;
      }
      if (dimName) seenNames.add(dimName);
      dimensions.push({ name: dimName, values: cleanedValues });
    }

    setErrors(nextErrors);
    const messages = Object.values(nextErrors);
    return { ok: messages.length === 0, dimensions, firstMessage: messages[0] ?? null };
  };

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    const { ok, dimensions, firstMessage } = validate();
    if (!ok) {
      const message = firstMessage ?? '请检查表单中的错误项';
      setError(message);
      toast.error(message);
      return;
    }
    const sortValue = parseNonNegativeInt(sort, 999_999_999) ?? 0;
    const trimmedName = name.trim();

    setSaving(true);
    try {
      const body = {
        name: trimmedName,
        dimensions,
        sort: sortValue,
        status,
      };
      const saved = isEdit
        ? await apiCall(
            adminClient.PUT('/api/admin/spec-templates/{id}', {
              params: { path: { id: template.id } },
              body,
            }),
          )
        : await apiCall(adminClient.POST('/api/admin/spec-templates', { body }));
      toast.success(isEdit ? `规格模板「${saved.name}」已更新` : `规格模板「${saved.name}」已创建`);
      onSaved(saved, isEdit);
    } catch (err) {
      const message = getErrorMessage(
        err,
        isEdit ? '保存规格模板失败，请稍后重试' : '创建规格模板失败，请稍后重试',
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={isEdit ? `编辑规格模板「${template.name}」` : '新增规格模板'}
      description="规格模板可在编辑商品时载入，自动生成规格维度与 SKU 组合"
      size="lg"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={
        <>
          <Button variant="outline" size="md" disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="spec-template-form" size="md" loading={saving}>
            保存
          </Button>
        </>
      }
    >
      <form
        id="spec-template-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <FormField label="模板名称" required htmlFor="spec-template-name" error={errors.name}>
          <Input
            id="spec-template-name"
            value={name}
            maxLength={64}
            autoFocus
            placeholder="如：颜色 + 容量"
            disabled={saving}
            invalid={Boolean(errors.name)}
            onChange={(event) => {
              setName(event.target.value);
              clearErrors('name');
              if (error) setError(null);
            }}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="排序" required htmlFor="spec-template-sort" error={errors.sort} hint="数值越小越靠前">
            <Input
              id="spec-template-sort"
              value={sort}
              inputMode="numeric"
              maxLength={9}
              placeholder="0"
              disabled={saving}
              invalid={Boolean(errors.sort)}
              onChange={(event) => {
                setSort(event.target.value);
                clearErrors('sort');
                if (error) setError(null);
              }}
            />
          </FormField>
          <FormField label="状态" htmlFor="spec-template-status" hint="停用模板仍可被编辑查看，但载入时建议选择启用模板">
            <Select
              id="spec-template-status"
              value={status}
              disabled={saving}
              options={[
                { value: 0, label: '启用' },
                { value: 1, label: '停用' },
              ]}
              onChange={(event) => setStatus(Number(event.target.value) === 1 ? 1 : 0)}
            />
          </FormField>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="text-sm leading-5 font-medium text-ink-800">规格维度</span>
              <span aria-hidden="true" className="text-danger-500">
                *
              </span>
              <span className="ml-1 text-xs text-ink-500">
                {dims.length}/{MAX_DIMENSIONS} 维 · 每维 1–{MAX_VALUES_PER_DIM} 个值
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Icon name="plus" size={14} />}
              disabled={saving || dims.length >= MAX_DIMENSIONS}
              onClick={addDim}
            >
              添加规格维度
            </Button>
          </div>

          <div className="space-y-3">
            {dims.map((dim, index) => {
              const nameError = errors[`dim.${dim.key}.name`];
              const valuesError = errors[`dim.${dim.key}.values`];
              return (
                <div
                  key={dim.key}
                  className="rounded-xl border border-ink-200 bg-ink-50/40 p-3.5"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-brand-50 text-[11px] text-brand-700">
                        {index + 1}
                      </span>
                      规格维度
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                      leftIcon={<Icon name="trash" size={13} />}
                      disabled={saving || dims.length <= 1}
                      onClick={() => removeDim(dim.key)}
                    >
                      移除
                    </Button>
                  </div>
                  <div className="space-y-3">
                    <FormField label="维度名称" required htmlFor={`dim-name-${dim.key}`} error={nameError}>
                      <Input
                        id={`dim-name-${dim.key}`}
                        size="sm"
                        value={dim.name}
                        maxLength={32}
                        placeholder="如：颜色、容量、尺寸"
                        disabled={saving}
                        invalid={Boolean(nameError)}
                        onChange={(event) => patchDim(dim.key, { name: event.target.value })}
                      />
                    </FormField>
                    <FormField
                      label="规格值"
                      required
                      error={valuesError}
                      hint="按添加顺序决定 SKU 组合顺序；支持输入后按回车或失焦添加"
                    >
                      <TagInput
                        value={dim.values}
                        onChange={(values) => patchDim(dim.key, { values })}
                        placeholder={`输入规格值，如：${index === 0 ? '黑色' : '256GB'}`}
                        addLabel="添加"
                        maxCount={MAX_VALUES_PER_DIM}
                        maxLength={64}
                        disabled={saving}
                        invalid={Boolean(valuesError)}
                        ariaLabel={`规格维度 ${index + 1} 的规格值`}
                      />
                    </FormField>
                  </div>
                </div>
              );
            })}
          </div>
          {errors.dims ? (
            <p role="alert" className="mt-1.5 text-xs leading-4 text-danger-600">
              {errors.dims}
            </p>
          ) : null}
          {dims.length >= MAX_DIMENSIONS ? (
            <p className="mt-2 text-xs text-ink-400">
              已达到 {MAX_DIMENSIONS} 个维度上限；如需调整请先移除或修改现有维度。
            </p>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700"
          >
            <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

export default SpecTemplateFormModal;
