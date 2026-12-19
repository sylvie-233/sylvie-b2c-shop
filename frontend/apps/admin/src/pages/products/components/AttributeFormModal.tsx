import { useMemo, useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Select, Switch, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import {
  ATTRIBUTE_INPUT_TYPE_OPTIONS,
  buildCategoryOptions,
  parseNonNegativeInt,
  type CategoryAttributeDto,
  type FlatCategory,
} from './catalog';
import { TagInput } from './TagInput';

export interface AttributeFormModalProps {
  /** null 表示新增；传入属性表示编辑 */
  attribute: CategoryAttributeDto | null;
  categories: FlatCategory[];
  /** 新增时默认选中的类目（页面当前选中的类目） */
  defaultCategoryId: number | null;
  onClose: () => void;
  onSaved: (saved: CategoryAttributeDto, isEdit: boolean) => void;
}

/** 类目属性新增/编辑弹窗：类目、名称、录入方式、筛选/参数开关、排序、状态与可选值标签编辑。 */
export function AttributeFormModal({
  attribute,
  categories,
  defaultCategoryId,
  onClose,
  onSaved,
}: AttributeFormModalProps) {
  const toast = useToast();
  const isEdit = attribute !== null;

  const [categoryId, setCategoryId] = useState(
    String(attribute?.categoryId ?? defaultCategoryId ?? ''),
  );
  const [name, setName] = useState(attribute?.name ?? '');
  const [inputType, setInputType] = useState<number>(attribute?.inputType ?? 0);
  const [isFilter, setIsFilter] = useState(attribute ? attribute.isFilter : true);
  const [isParam, setIsParam] = useState(attribute ? attribute.isParam : true);
  const [sort, setSort] = useState(String(attribute?.sort ?? 0));
  const [status, setStatus] = useState<number>(attribute?.status === 1 ? 1 : 0);
  const [values, setValues] = useState<string[]>(
    () => attribute?.values.map((item) => item.value) ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryOptions = useMemo(() => {
    const options = buildCategoryOptions(categories).map((item) => ({
      value: String(item.value),
      label: item.label,
    }));
    if (
      attribute &&
      !options.some((option) => option.value === String(attribute.categoryId))
    ) {
      options.unshift({
        value: String(attribute.categoryId),
        label: `类目 #${attribute.categoryId}`,
      });
    }
    return options;
  }, [attribute, categories]);

  const needValues = inputType === 0 || inputType === 1;

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    if (!categoryId) {
      const message = '请选择所属类目';
      setError(message);
      toast.error(message);
      return;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      const message = '请输入属性名称';
      setError(message);
      toast.error(message);
      return;
    }
    if (trimmedName.length > 64) {
      const message = '属性名称不能超过 64 个字符';
      setError(message);
      toast.error(message);
      return;
    }
    const sortValue = parseNonNegativeInt(sort, 999_999_999);
    if (sortValue === null) {
      const message = '排序需为非负整数';
      setError(message);
      toast.error(message);
      return;
    }
    const cleanedValues = values.map((item) => item.trim()).filter(Boolean);
    if (needValues && cleanedValues.length === 0) {
      const message = '单选/多选属性至少需要添加一个可选值';
      setError(message);
      toast.error(message);
      return;
    }
    if (cleanedValues.some((item) => item.length > 128)) {
      const message = '单个属性值长度不能超过 128 个字符';
      setError(message);
      toast.error(message);
      return;
    }

    setSaving(true);
    try {
      const body = {
        categoryId: Number(categoryId),
        name: trimmedName,
        inputType,
        isFilter,
        isParam,
        sort: sortValue,
        status,
        values: cleanedValues,
      };
      const saved = isEdit
        ? await apiCall(
            adminClient.PUT('/api/admin/attributes/{id}', {
              params: { path: { id: attribute.id } },
              body,
            }),
          )
        : await apiCall(adminClient.POST('/api/admin/attributes', { body }));
      toast.success(isEdit ? `属性「${saved.name}」已更新` : `属性「${saved.name}」已创建`);
      onSaved(saved, isEdit);
    } catch (err) {
      const message = getErrorMessage(
        err,
        isEdit ? '保存属性失败，请稍后重试' : '创建属性失败，请稍后重试',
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
      title={isEdit ? `编辑属性「${attribute.name}」` : '新增类目属性'}
      description={
        isEdit ? '修改属性配置与可选值（同名属性值会保留）' : '为该类目添加用于商品参数展示或前台筛选的属性'
      }
      size="lg"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={
        <>
          <Button variant="outline" size="md" disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="attribute-form" size="md" loading={saving}>
            保存
          </Button>
        </>
      }
    >
      <form
        id="attribute-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="所属类目"
            required
            htmlFor="attribute-category"
            hint="新建时默认选中当前浏览类目"
          >
            <Select
              id="attribute-category"
              value={categoryId}
              placeholder="请选择类目"
              disabled={saving}
              options={categoryOptions}
              onChange={(event) => {
                setCategoryId(event.target.value);
                if (error) setError(null);
              }}
            />
          </FormField>
          <FormField label="属性名称" required htmlFor="attribute-name">
            <Input
              id="attribute-name"
              value={name}
              maxLength={64}
              autoFocus={!isEdit}
              placeholder="如：处理器、屏幕尺寸"
              disabled={saving}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="录入方式"
            required
            htmlFor="attribute-input-type"
            hint={
              inputType === 0
                ? '从可选值中单选一个'
                : inputType === 1
                  ? '从可选值中勾选多个'
                  : '手动输入文本，可不预设可选值'
            }
          >
            <Select
              id="attribute-input-type"
              value={inputType}
              disabled={saving}
              options={ATTRIBUTE_INPUT_TYPE_OPTIONS}
              onChange={(event) => {
                setInputType(Number(event.target.value));
                if (error) setError(null);
              }}
            />
          </FormField>
          <FormField label="状态" htmlFor="attribute-status" hint="停用后不作为前台筛选项展示">
            <Select
              id="attribute-status"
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

        <FormField
          label={needValues ? '可选值' : '可选值（自由输入类型可留空）'}
          required={needValues}
          id="attribute-values-field"
          hint={
            needValues
              ? '输入后按回车或点击「添加」，按添加顺序保存；单个值不超过 128 个字符'
              : '自由输入类型由运营在编辑商品时手动填写；也可预置建议值作为参考'
          }
        >
          <TagInput
            value={values}
            onChange={(next) => {
              setValues(next);
              if (error) setError(null);
            }}
            placeholder="输入属性值，如：骁龙8至尊版"
            addLabel="添加"
            maxLength={128}
            disabled={saving}
            ariaLabel="属性可选值"
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="排序" required htmlFor="attribute-sort" hint="数值越小越靠前">
            <Input
              id="attribute-sort"
              value={sort}
              inputMode="numeric"
              maxLength={9}
              placeholder="0"
              disabled={saving}
              onChange={(event) => {
                setSort(event.target.value);
                if (error) setError(null);
              }}
            />
          </FormField>
          <div className="rounded-xl border border-ink-200 px-3.5 py-3 sm:col-span-2">
            <div className="flex flex-col gap-3">
              <Switch
                checked={isFilter}
                onCheckedChange={setIsFilter}
                disabled={saving}
                label="用于前台筛选"
                description="开启且属性启用时出现在商品列表筛选条件中"
              />
              <Switch
                checked={isParam}
                onCheckedChange={setIsParam}
                disabled={saving}
                label="作为商品参数展示"
                description="开启后在商品详情页参数区展示"
              />
            </div>
          </div>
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

export default AttributeFormModal;
