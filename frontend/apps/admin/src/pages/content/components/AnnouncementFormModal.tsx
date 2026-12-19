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
  Switch,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import {
  ENABLE_STATUS_FORM_OPTIONS,
  FormErrorAlert,
  FormSection,
  HtmlPreview,
  isoToLocalInput,
  validateOptionalTimeRange,
} from './shared';

type AnnouncementDto = components['schemas']['AnnouncementDto'];
type AnnouncementSaveRequest = components['schemas']['AnnouncementSaveRequest'];
type EnableStatusValue = '0' | '1';

interface AnnouncementFormState {
  title: string;
  content: string;
  isTop: boolean;
  startAt: string;
  endAt: string;
  status: EnableStatusValue;
}

interface AnnouncementErrors {
  title?: string;
  content?: string;
  startAt?: string;
  endAt?: string;
}

function toFormState(announcement: AnnouncementDto | null): AnnouncementFormState {
  if (!announcement) {
    return {
      title: '',
      content: '',
      isTop: false,
      startAt: '',
      endAt: '',
      status: '0',
    };
  }
  return {
    title: announcement.title,
    content: announcement.content,
    isTop: announcement.isTop,
    startAt: isoToLocalInput(announcement.startAt),
    endAt: isoToLocalInput(announcement.endAt),
    status: announcement.status === 1 ? '1' : '0',
  };
}

export interface AnnouncementFormModalProps {
  announcement: AnnouncementDto | null;
  onClose: () => void;
}

/** 公告新增/编辑弹窗：标题、HTML 正文 + 实时预览、置顶与生效时间。 */
export function AnnouncementFormModal({ announcement, onClose }: AnnouncementFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AnnouncementFormState>(() => toFormState(announcement));
  const [errors, setErrors] = useState<AnnouncementErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof AnnouncementErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof AnnouncementFormState>(
    key: K,
    value: AnnouncementFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: AnnouncementErrors = {};
    const title = form.title.trim();
    if (!title) nextErrors.title = '请输入公告标题';
    else if (title.length > 128) nextErrors.title = '公告标题不能超过 128 个字符';

    const content = form.content.trim();
    if (!content) nextErrors.content = '请输入公告正文（支持 HTML）';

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

    const payload: AnnouncementSaveRequest = {
      title,
      content,
      isTop: form.isTop,
      startAt: timeResult.startIso,
      endAt: timeResult.endIso,
      status: Number(form.status) as 0 | 1,
    };

    setFormError(null);
    setSubmitting(true);
    try {
      if (announcement) {
        await apiCall(
          adminClient.PUT('/api/admin/announcements/{id}', {
            params: { path: { id: announcement.id } },
            body: payload,
          }),
        );
        toast.success(`公告「${title}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/announcements', { body: payload }));
        toast.success(`公告「${title}」已创建`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, announcement ? '更新公告失败' : '创建公告失败');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="xl"
      title={announcement ? `编辑公告 · #${announcement.id}` : '新增公告'}
      description="编辑公告标题与 HTML 正文，实时预览前台展示效果，并设置置顶与生效时间"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="announcement-form"
            loading={submitting}
            leftIcon={<Icon name={announcement ? 'check' : 'plus'} size={15} />}
          >
            {announcement ? '保存修改' : '创建公告'}
          </Button>
        </>
      }
    >
      <form id="announcement-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormSection title="公告内容" description="标题、HTML 正文与实时预览">
          <div className="space-y-4">
            <FormField
              label="公告标题"
              htmlFor="announcement-title"
              required
              error={errors.title}
            >
              <Input
                id="announcement-title"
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
              label="公告正文（HTML）"
              htmlFor="announcement-content"
              required
              error={errors.content}
              hint="支持基础 HTML 标签（如 <p>、<br>、<strong>、<a>、<ul>、<li>），不要粘贴脚本"
            >
              <Textarea
                id="announcement-content"
                rows={9}
                value={form.content}
                invalid={Boolean(errors.content)}
                spellCheck={false}
                className="font-mono text-xs leading-5"
                placeholder="<p>活动期间全场满 300 减 40，满 600 减 100，详情请查看活动页面。</p>"
                onChange={(event) => {
                  update('content', event.target.value);
                  clearError('content');
                }}
              />
            </FormField>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink-800">实时预览</span>
                <span className="text-xs text-ink-400">沙盒渲染（不执行脚本）</span>
              </div>
              <HtmlPreview
                html={form.content}
                title="公告内容预览"
                height={220}
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="展示与生效设置" description="置顶、启停与生效时间（留空表示长期有效）">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center sm:col-span-2">
              <Switch
                checked={form.isTop}
                onCheckedChange={(checked) => update('isTop', checked)}
                label="置顶显示"
                description="启用后公告将在前台公告栏中优先展示"
              />
            </div>

            <FormField label="状态" htmlFor="announcement-status" required>
              <Select
                id="announcement-status"
                options={ENABLE_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) =>
                  update('status', event.target.value as EnableStatusValue)
                }
              />
            </FormField>
            <div className="hidden sm:block" aria-hidden="true" />

            <FormField
              label="生效开始时间"
              htmlFor="announcement-start-at"
              error={errors.startAt}
              hint="留空表示立即生效"
            >
              <Input
                id="announcement-start-at"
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
              htmlFor="announcement-end-at"
              error={errors.endAt}
              hint="留空表示长期有效"
            >
              <Input
                id="announcement-end-at"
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

export default AnnouncementFormModal;
