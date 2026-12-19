import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Input,
  Modal,
  Select,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { ImageUrlUpload } from '@/components/ImageUrlUpload';
import {
  BANNER_LINK_TYPE_FORM_OPTIONS,
  BANNER_LINK_VALUE_HINTS,
  BANNER_POSITION_FORM_OPTIONS,
  ENABLE_STATUS_FORM_OPTIONS,
  FormErrorAlert,
  FormSection,
  isoToLocalInput,
  validateOptionalTimeRange,
} from './shared';

type BannerDto = components['schemas']['BannerDto'];
type BannerSaveRequest = components['schemas']['BannerSaveRequest'];
type LinkTypeValue = '0' | '1' | '2' | '3' | '4';
type PositionValue = '0' | '1' | '2';
type EnableStatusValue = '0' | '1';

interface BannerFormState {
  title: string;
  imageUrl: string;
  linkType: LinkTypeValue;
  linkValue: string;
  position: PositionValue;
  sort: string;
  startAt: string;
  endAt: string;
  status: EnableStatusValue;
}

interface BannerErrors {
  title?: string;
  imageUrl?: string;
  linkValue?: string;
  sort?: string;
  startAt?: string;
  endAt?: string;
}

function toFormState(banner: BannerDto | null): BannerFormState {
  if (!banner) {
    return {
      title: '',
      imageUrl: '',
      linkType: '0',
      linkValue: '',
      position: '0',
      sort: '0',
      startAt: '',
      endAt: '',
      status: '0',
    };
  }
  return {
    title: banner.title,
    imageUrl: banner.imageUrl,
    linkType: String(banner.linkType) as LinkTypeValue,
    linkValue: banner.linkValue,
    position: String(banner.position) as PositionValue,
    sort: String(banner.sort),
    startAt: isoToLocalInput(banner.startAt),
    endAt: isoToLocalInput(banner.endAt),
    status: banner.status === 1 ? '1' : '0',
  };
}

export interface BannerFormModalProps {
  banner: BannerDto | null;
  onClose: () => void;
}

/** Banner 新增/编辑弹窗：图片上传、跳转配置、展示位置与生效时间。 */
export function BannerFormModal({ banner, onClose }: BannerFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<BannerFormState>(() => toFormState(banner));
  const [errors, setErrors] = useState<BannerErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof BannerErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof BannerFormState>(key: K, value: BannerFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const handleLinkTypeChange = (value: string) => {
    const nextType = value as LinkTypeValue;
    setForm((prev) => ({
      ...prev,
      linkType: nextType,
      linkValue: nextType === '0' ? '' : prev.linkValue,
    }));
    clearError('linkValue');
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: BannerErrors = {};
    const title = form.title.trim();
    if (title.length > 128) nextErrors.title = '标题不能超过 128 个字符';

    const imageUrl = form.imageUrl.trim();
    if (!imageUrl) nextErrors.imageUrl = '请上传 Banner 图片';
    else if (imageUrl.length > 512) nextErrors.imageUrl = '图片地址长度不能超过 512 个字符';

    const linkTypeNum = Number(form.linkType) as 0 | 1 | 2 | 3 | 4;
    const linkValue = linkTypeNum === 0 ? '' : form.linkValue.trim();
    if (linkTypeNum !== 0 && !linkValue) {
      const hint = BANNER_LINK_VALUE_HINTS[linkTypeNum];
      nextErrors.linkValue = `请填写${hint?.label ?? '跳转目标值'}`;
    } else if (linkValue.length > 255) {
      nextErrors.linkValue = '跳转目标值长度不能超过 255 个字符';
    }

    let sort = 0;
    if (!/^\d+$/.test(form.sort.trim())) {
      nextErrors.sort = '请输入不小于 0 的整数';
    } else {
      sort = Number(form.sort.trim());
      if (!Number.isSafeInteger(sort)) nextErrors.sort = '排序值过大';
    }

    const timeResult = validateOptionalTimeRange(
      form.startAt,
      form.endAt,
      '生效开始时间格式不正确',
      '生效结束时间格式不正确',
    );
    if (timeResult.startError) nextErrors.startAt = timeResult.startError;
    if (timeResult.endError) nextErrors.endAt = timeResult.endError;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const payload: BannerSaveRequest = {
      title,
      imageUrl,
      linkType: linkTypeNum,
      linkValue,
      position: Number(form.position) as 0 | 1 | 2,
      sort,
      startAt: timeResult.startIso,
      endAt: timeResult.endIso,
      status: Number(form.status) as 0 | 1,
    };

    setFormError(null);
    setSubmitting(true);
    try {
      if (banner) {
        await apiCall(
          adminClient.PUT('/api/admin/banners/{id}', {
            params: { path: { id: banner.id } },
            body: payload,
          }),
        );
        toast.success(`Banner「${title || '未命名'}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/banners', { body: payload }));
        toast.success(`Banner「${title || '未命名'}」已创建`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, banner ? '更新 Banner 失败' : '创建 Banner 失败');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const linkTypeNum = Number(form.linkType);
  const linkHint = BANNER_LINK_VALUE_HINTS[linkTypeNum];

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="lg"
      title={banner ? `编辑 Banner · #${banner.id}` : '新增 Banner'}
      description="上传 Banner 图片并配置跳转目标、展示位置与生效时间"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="banner-form"
            loading={submitting}
            leftIcon={<Icon name={banner ? 'check' : 'plus'} size={15} />}
          >
            {banner ? '保存修改' : '创建 Banner'}
          </Button>
        </>
      }
    >
      <form id="banner-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormSection title="展示内容" description="图片、标题与跳转配置">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="标题"
              htmlFor="banner-title"
              error={errors.title}
              hint="可选，用于后台识别与前台图片 alt 文案"
              className="sm:col-span-2"
            >
              <Input
                id="banner-title"
                value={form.title}
                maxLength={128}
                invalid={Boolean(errors.title)}
                placeholder="如：双旦焕新季 满 300 减 40"
                onChange={(event) => {
                  update('title', event.target.value);
                  clearError('title');
                }}
              />
            </FormField>

            <FormField
              label="Banner 图片"
              required
              error={errors.imageUrl}
              className="sm:col-span-2"
            >
              <ImageUrlUpload
                value={form.imageUrl ? [form.imageUrl] : []}
                onChange={(urls) => {
                  update('imageUrl', urls[0] ?? '');
                  clearError('imageUrl');
                }}
                max={1}
                bizType="banner"
                uploadText="上传 Banner"
                tip="建议尺寸 1920×600（首页轮播）或 750×320（移动端），支持 JPG/PNG/WebP，≤5MB"
              />
            </FormField>

            <FormField label="跳转类型" htmlFor="banner-link-type" required>
              <Select
                id="banner-link-type"
                options={BANNER_LINK_TYPE_FORM_OPTIONS}
                value={form.linkType}
                onChange={(event) => handleLinkTypeChange(event.target.value)}
              />
            </FormField>

            <FormField label="展示位置" htmlFor="banner-position" required>
              <Select
                id="banner-position"
                options={BANNER_POSITION_FORM_OPTIONS}
                value={form.position}
                onChange={(event) => update('position', event.target.value as PositionValue)}
              />
            </FormField>

            {linkTypeNum !== 0 ? (
              <FormField
                label={`跳转目标（${linkHint?.label ?? '目标值'}）`}
                htmlFor="banner-link-value"
                required
                error={errors.linkValue}
                hint="链接跳转地址或业务目标 ID，需与跳转类型匹配"
                className="sm:col-span-2"
              >
                <Input
                  id="banner-link-value"
                  value={form.linkValue}
                  maxLength={255}
                  invalid={Boolean(errors.linkValue)}
                  placeholder={linkHint?.placeholder ?? '请输入跳转目标值'}
                  onChange={(event) => {
                    update('linkValue', event.target.value);
                    clearError('linkValue');
                  }}
                />
              </FormField>
            ) : (
              <div className="flex items-end sm:col-span-2">
                <p className="rounded-lg bg-ink-100/70 px-3 py-2 text-xs leading-5 text-ink-500">
                  无跳转：该 Banner 仅展示图片与标题，点击不进行页面跳转。
                </p>
              </div>
            )}
          </div>
        </FormSection>

        <FormSection title="投放设置" description="排序、状态与生效时间（留空表示长期有效）">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="排序值"
              htmlFor="banner-sort"
              required
              error={errors.sort}
              hint="数值越小越靠前"
            >
              <Input
                id="banner-sort"
                value={form.sort}
                inputMode="numeric"
                invalid={Boolean(errors.sort)}
                placeholder="0"
                onChange={(event) => {
                  update('sort', event.target.value);
                  clearError('sort');
                }}
              />
            </FormField>
            <FormField label="状态" htmlFor="banner-status" required>
              <Select
                id="banner-status"
                options={ENABLE_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) =>
                  update('status', event.target.value as EnableStatusValue)
                }
              />
            </FormField>

            <FormField
              label="生效开始时间"
              htmlFor="banner-start-at"
              error={errors.startAt}
              hint="留空表示立即生效"
            >
              <Input
                id="banner-start-at"
                type="datetime-local"
                value={form.startAt}
                invalid={Boolean(errors.startAt)}
                onChange={(event) => {
                  update('startAt', event.target.value);
                  clearError('startAt');
                  clearError('endAt');
                }}
              />
            </FormField>
            <FormField
              label="生效结束时间"
              htmlFor="banner-end-at"
              error={errors.endAt}
              hint="留空表示长期有效"
            >
              <Input
                id="banner-end-at"
                type="datetime-local"
                value={form.endAt}
                invalid={Boolean(errors.endAt)}
                onChange={(event) => {
                  update('endAt', event.target.value);
                  clearError('endAt');
                }}
              />
            </FormField>
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}

export default BannerFormModal;
