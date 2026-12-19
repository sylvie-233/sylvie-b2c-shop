import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Select, Textarea, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { ImageUrlUpload } from '@/components/ImageUrlUpload';
import { parseNonNegativeInt, type BrandDto } from './catalog';

export interface BrandFormModalProps {
  /** null 表示新增；传入品牌表示编辑 */
  brand: BrandDto | null;
  onClose: () => void;
  onSaved: (saved: BrandDto, isEdit: boolean) => void;
}

/** 品牌新增/编辑弹窗：名称、Logo 上传、描述、排序与启用状态。 */
export function BrandFormModal({ brand, onClose, onSaved }: BrandFormModalProps) {
  const toast = useToast();
  const isEdit = brand !== null;

  const [name, setName] = useState(brand?.name ?? '');
  const [logoUrl, setLogoUrl] = useState(brand?.logoUrl ?? '');
  const [description, setDescription] = useState(brand?.description ?? '');
  const [sort, setSort] = useState(String(brand?.sort ?? 0));
  const [status, setStatus] = useState<number>(brand?.status === 1 ? 1 : 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      const message = '请输入品牌名称';
      setError(message);
      toast.error(message);
      return;
    }
    if (trimmedName.length > 64) {
      const message = '品牌名称不能超过 64 个字符';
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
    if (logoUrl.trim().length > 512) {
      const message = 'Logo 地址长度不能超过 512 个字符';
      setError(message);
      toast.error(message);
      return;
    }
    if (description.trim().length > 512) {
      const message = '品牌描述不能超过 512 个字符';
      setError(message);
      toast.error(message);
      return;
    }

    setSaving(true);
    try {
      const body = {
        name: trimmedName,
        logoUrl: logoUrl.trim(),
        description: description.trim(),
        sort: sortValue,
        status,
      };
      const saved = isEdit
        ? await apiCall(
            adminClient.PUT('/api/admin/brands/{id}', {
              params: { path: { id: brand.id } },
              body,
            }),
          )
        : await apiCall(adminClient.POST('/api/admin/brands', { body }));
      toast.success(isEdit ? `品牌「${saved.name}」已更新` : `品牌「${saved.name}」已创建`);
      onSaved(saved, isEdit);
    } catch (err) {
      const message = getErrorMessage(err, isEdit ? '保存品牌失败，请稍后重试' : '创建品牌失败，请稍后重试');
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
      title={isEdit ? `编辑品牌「${brand.name}」` : '新增品牌'}
      description={isEdit ? '修改品牌资料与展示状态' : '创建新的商品品牌，名称不可重复'}
      size="md"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={
        <>
          <Button variant="outline" size="md" disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="brand-form" size="md" loading={saving}>
            保存
          </Button>
        </>
      }
    >
      <form
        id="brand-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <FormField label="品牌名称" required htmlFor="brand-name">
          <Input
            id="brand-name"
            value={name}
            maxLength={64}
            autoFocus
            placeholder="如：小米"
            disabled={saving}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
          />
        </FormField>

        <FormField label="品牌 Logo" hint="可选；支持上传图片或直接粘贴 Logo 地址">
          <div className="space-y-2">
            <ImageUrlUpload
              value={logoUrl ? [logoUrl] : []}
              onChange={(urls) => {
                setLogoUrl(urls[0] ?? '');
                if (error) setError(null);
              }}
              max={1}
              bizType="other"
              disabled={saving}
              uploadText="上传 Logo"
              tip="建议 200×200 的 PNG/JPG/WebP 图片"
            />
            <Input
              value={logoUrl}
              maxLength={512}
              placeholder="或粘贴 Logo 图片地址"
              disabled={saving}
              onChange={(event) => {
                setLogoUrl(event.target.value);
                if (error) setError(null);
              }}
            />
          </div>
        </FormField>

        <FormField
          label="品牌描述"
          htmlFor="brand-description"
          hint={`${description.length}/512 字`}
        >
          <Textarea
            id="brand-description"
            rows={3}
            value={description}
            maxLength={512}
            placeholder="简要介绍品牌定位与特色（选填）"
            disabled={saving}
            onChange={(event) => {
              setDescription(event.target.value);
              if (error) setError(null);
            }}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="排序"
            required
            htmlFor="brand-sort"
            hint="数值越小越靠前"
          >
            <Input
              id="brand-sort"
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
          <FormField label="状态" htmlFor="brand-status" hint="停用后前台筛选项不展示">
            <Select
              id="brand-status"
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

export default BrandFormModal;
