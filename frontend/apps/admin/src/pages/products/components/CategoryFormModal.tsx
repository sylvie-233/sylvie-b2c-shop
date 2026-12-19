import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Switch, Tag, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { ImageUrlUpload } from '@/components/ImageUrlUpload';
import {
  CATEGORY_LEVEL_LABEL,
  parseNonNegativeInt,
  type AdminCategoryNodeDto,
} from './catalog';

export type CategoryModalState =
  | {
      mode: 'create';
      parentId: number;
      parentName: string;
      level: number;
      defaultSort: number;
    }
  | {
      mode: 'edit';
      node: AdminCategoryNodeDto;
      parentName: string;
    };

export interface CategoryFormModalProps {
  state: CategoryModalState;
  onClose: () => void;
  onSaved: (saved: AdminCategoryNodeDto, state: CategoryModalState) => void;
}

/** 类目新增/编辑弹窗（新增支持指定父级，自动推断层级；编辑维护名称、排序、图标与展示状态）。 */
export function CategoryFormModal({ state, onClose, onSaved }: CategoryFormModalProps) {
  const toast = useToast();
  const isEdit = state.mode === 'edit';

  const [name, setName] = useState(isEdit ? state.node.name : '');
  const [sort, setSort] = useState(
    isEdit ? String(state.node.sort) : String(state.mode === 'create' ? state.defaultSort : 0),
  );
  const [iconUrl, setIconUrl] = useState(isEdit ? state.node.iconUrl : '');
  const [isShow, setIsShow] = useState(isEdit ? state.node.isShow : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const level = isEdit ? state.node.level : state.mode === 'create' ? state.level : 1;
  const parentName = isEdit
    ? state.parentName
    : state.mode === 'create'
      ? state.parentName
      : '顶级';
  const title = isEdit
    ? `编辑类目「${state.node.name}」`
    : state.mode === 'create' && state.parentId === 0
      ? '新增一级类目'
      : '新增子类目';

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      const message = '请输入类目名称';
      setError(message);
      toast.error(message);
      return;
    }
    if (trimmedName.length > 64) {
      const message = '类目名称不能超过 64 个字符';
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
    if (iconUrl.trim().length > 512) {
      const message = '图标地址长度不能超过 512 个字符';
      setError(message);
      toast.error(message);
      return;
    }

    setSaving(true);
    try {
      let saved: AdminCategoryNodeDto;
      if (isEdit) {
        saved = await apiCall(
          adminClient.PUT('/api/admin/categories/{id}', {
            params: { path: { id: state.node.id } },
            body: {
              name: trimmedName,
              sort: sortValue,
              iconUrl: iconUrl.trim(),
              isShow,
            },
          }),
        );
        toast.success(`类目「${saved.name}」已更新`);
      } else if (state.mode === 'create') {
        saved = await apiCall(
          adminClient.POST('/api/admin/categories', {
            body: {
              parentId: state.parentId,
              name: trimmedName,
              sort: sortValue,
              iconUrl: iconUrl.trim(),
              isShow,
            },
          }),
        );
        toast.success(
          state.parentId === 0
            ? `一级类目「${saved.name}」已创建`
            : `子类目「${saved.name}」已创建`,
        );
      } else {
        return;
      }
      onSaved(saved, state);
    } catch (err) {
      const message = getErrorMessage(err, isEdit ? '保存类目失败，请稍后重试' : '创建类目失败，请稍后重试');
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
      title={title}
      description={`${CATEGORY_LEVEL_LABEL[level] ?? `${level} 级类目`} · 父级：${parentName}`}
      size="md"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={
        <>
          <Button variant="outline" size="md" disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="category-form" size="md" loading={saving}>
            保存
          </Button>
        </>
      }
    >
      <form
        id="category-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-ink-50/70 px-3 py-2.5 text-xs text-ink-600">
          <Tag tone="info" size="sm">
            {CATEGORY_LEVEL_LABEL[level] ?? `${level} 级`}
          </Tag>
          <span>父级：{parentName}</span>
          {!isEdit && level >= 3 ? (
            <span className="text-warning-700">三级类目下不可再新增子类目</span>
          ) : null}
        </div>

        <FormField label="类目名称" required htmlFor="category-name">
          <Input
            id="category-name"
            value={name}
            maxLength={64}
            autoFocus
            placeholder="如：旗舰手机"
            disabled={saving}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
          />
        </FormField>

        <FormField
          label="排序"
          required
          htmlFor="category-sort"
          hint="数值越小越靠前；同级类目按排序值升序排列"
        >
          <Input
            id="category-sort"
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

        <FormField label="类目图标" hint="可选；支持上传图片或直接填写图标地址（如 /media/icons/icon-phone.svg）">
          <div className="space-y-2">
            <ImageUrlUpload
              value={iconUrl ? [iconUrl] : []}
              onChange={(urls) => {
                setIconUrl(urls[0] ?? '');
                if (error) setError(null);
              }}
              max={1}
              bizType="other"
              disabled={saving}
              uploadText="上传图标"
              tip="建议 64×64 的 PNG/JPG/WebP 图片"
            />
            <Input
              value={iconUrl}
              maxLength={512}
              placeholder="或粘贴图标地址"
              disabled={saving}
              onChange={(event) => {
                setIconUrl(event.target.value);
                if (error) setError(null);
              }}
            />
          </div>
        </FormField>

        <div className="rounded-xl border border-ink-200 px-3.5 py-3">
          <Switch
            checked={isShow}
            onCheckedChange={setIsShow}
            disabled={saving}
            label="前台展示"
            description="关闭后前台类目树与筛选不展示该类目，后台仍可维护"
          />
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

export default CategoryFormModal;
