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
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { ImageUrlUpload } from '@/components/ImageUrlUpload';
import {
  FormErrorAlert,
  FormSection,
  HtmlPreview,
  PUBLISH_STATUS_FORM_OPTIONS,
  isoToLocalInput,
  localInputToIso,
} from './shared';

type ArticleAdminDto = components['schemas']['ArticleAdminDto'];
type ArticleCategoryDto = components['schemas']['ArticleCategoryDto'];
type ArticleSaveRequest = components['schemas']['ArticleSaveRequest'];
type PublishStatusValue = '0' | '1';

interface ArticleFormState {
  categoryId: string;
  title: string;
  coverUrl: string;
  content: string;
  sort: string;
  status: PublishStatusValue;
  publishedAt: string;
}

interface ArticleErrors {
  categoryId?: string;
  title?: string;
  coverUrl?: string;
  content?: string;
  sort?: string;
  publishedAt?: string;
}

function toFormState(
  article: ArticleAdminDto | null,
  categories: ArticleCategoryDto[],
  defaultCategoryId: number | null,
): ArticleFormState {
  if (!article) {
    const fallbackId = defaultCategoryId ?? categories[0]?.id ?? null;
    return {
      categoryId: fallbackId !== null ? String(fallbackId) : '',
      title: '',
      coverUrl: '',
      content: '',
      sort: '0',
      status: '0',
      publishedAt: '',
    };
  }
  return {
    categoryId: String(article.categoryId),
    title: article.title,
    coverUrl: article.coverUrl,
    content: article.content,
    sort: String(article.sort),
    status: article.status === 1 ? '1' : '0',
    publishedAt: isoToLocalInput(article.publishedAt),
  };
}

export interface HelpArticleFormModalProps {
  article: ArticleAdminDto | null;
  categories: ArticleCategoryDto[];
  defaultCategoryId?: number | null;
  onClose: () => void;
}

/** 帮助文章新增/编辑弹窗：分类、标题、封面、HTML 正文预览、排序、状态与发布时间。 */
export function HelpArticleFormModal({
  article,
  categories,
  defaultCategoryId = null,
  onClose,
}: HelpArticleFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ArticleFormState>(() =>
    toFormState(article, categories, defaultCategoryId),
  );
  const [errors, setErrors] = useState<ArticleErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof ArticleErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof ArticleFormState>(key: K, value: ArticleFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const categoryOptions = categories.map((category) => ({
    value: String(category.id),
    label: `${category.name}${category.status === 0 ? '（停用）' : ''}`,
  }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: ArticleErrors = {};
    const categoryId = Number(form.categoryId);
    if (
      !form.categoryId ||
      !Number.isSafeInteger(categoryId) ||
      categoryId <= 0 ||
      (categories.length > 0 && !categories.some((category) => category.id === categoryId))
    ) {
      nextErrors.categoryId = '请选择所属帮助分类';
    }

    const title = form.title.trim();
    if (!title) nextErrors.title = '请输入文章标题';
    else if (title.length > 128) nextErrors.title = '文章标题不能超过 128 个字符';

    const coverUrl = form.coverUrl.trim();
    if (coverUrl.length > 512) nextErrors.coverUrl = '封面地址长度不能超过 512 个字符';

    const content = form.content.trim();
    if (!content) nextErrors.content = '请输入文章正文（支持 HTML）';

    let sort = 0;
    if (!/^\d+$/.test(form.sort.trim())) {
      nextErrors.sort = '请输入不小于 0 的整数';
    } else {
      sort = Number(form.sort.trim());
      if (!Number.isSafeInteger(sort)) nextErrors.sort = '排序值过大';
    }

    let publishedAtIso: string | null = null;
    if (form.publishedAt.trim()) {
      publishedAtIso = localInputToIso(form.publishedAt);
      if (!publishedAtIso) nextErrors.publishedAt = '发布时间格式不正确';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const payload: ArticleSaveRequest = {
      categoryId,
      title,
      content,
      coverUrl,
      sort,
      status: Number(form.status) as 0 | 1,
      publishedAt: publishedAtIso,
    };

    setFormError(null);
    setSubmitting(true);
    try {
      if (article) {
        await apiCall(
          adminClient.PUT('/api/admin/help/articles/{id}', {
            params: { path: { id: article.id } },
            body: payload,
          }),
        );
        toast.success(`文章「${title}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/help/articles', { body: payload }));
        toast.success(`文章「${title}」已创建`);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'articles'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'categories'] }),
      ]);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, article ? '更新文章失败' : '创建文章失败');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const noCategories = categories.length === 0;

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="xl"
      title={article ? `编辑文章 · #${article.id}` : '新增帮助文章'}
      description="编写帮助中心文章，支持 HTML 正文预览、封面上传与定时发布"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="help-article-form"
            loading={submitting}
            disabled={noCategories}
            leftIcon={<Icon name={article ? 'check' : 'plus'} size={15} />}
          >
            {article ? '保存修改' : '创建文章'}
          </Button>
        </>
      }
    >
      <form id="help-article-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}
        {noCategories ? (
          <div
            role="alert"
            className="rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm text-warning-700"
          >
            还没有帮助分类，请先在左侧创建分类后再新增文章。
          </div>
        ) : null}

        <FormSection title="基础信息" description="所属分类、标题、封面与发布状态">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="所属分类"
              htmlFor="help-article-category"
              required
              error={errors.categoryId}
            >
              <Select
                id="help-article-category"
                options={categoryOptions}
                placeholder="请选择帮助分类"
                value={form.categoryId}
                invalid={Boolean(errors.categoryId)}
                onChange={(event) => {
                  update('categoryId', event.target.value);
                  clearError('categoryId');
                }}
              />
            </FormField>
            <FormField label="发布状态" htmlFor="help-article-status" required>
              <Select
                id="help-article-status"
                options={PUBLISH_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) =>
                  update('status', event.target.value as PublishStatusValue)
                }
              />
            </FormField>

            <FormField
              label="文章标题"
              htmlFor="help-article-title"
              required
              error={errors.title}
              className="sm:col-span-2"
            >
              <Input
                id="help-article-title"
                value={form.title}
                maxLength={128}
                invalid={Boolean(errors.title)}
                placeholder="如：如何注册成为会员"
                onChange={(event) => {
                  update('title', event.target.value);
                  clearError('title');
                }}
              />
            </FormField>

            <FormField
              label="封面图"
              error={errors.coverUrl}
              className="sm:col-span-2"
            >
              <ImageUrlUpload
                value={form.coverUrl ? [form.coverUrl] : []}
                onChange={(urls) => {
                  update('coverUrl', urls[0] ?? '');
                  clearError('coverUrl');
                }}
                max={1}
                bizType="article"
                uploadText="上传封面"
                tip="可选；建议尺寸 1200×675，支持 JPG/PNG/WebP，单张不超过 5MB"
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="文章正文" description="支持 HTML，右侧/下方实时预览前台展示效果">
          <div className="space-y-4">
            <FormField
              label="正文（HTML）"
              htmlFor="help-article-content"
              required
              error={errors.content}
              hint="支持基础 HTML 标签（如 <h3>、<p>、<ul>、<strong>、<a>），不要粘贴脚本"
            >
              <Textarea
                id="help-article-content"
                rows={9}
                value={form.content}
                invalid={Boolean(errors.content)}
                spellCheck={false}
                className="font-mono text-xs leading-5"
                placeholder="<h3>注册步骤</h3><p>打开商城首页，点击右上角登录/注册……</p>"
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
              <HtmlPreview html={form.content} title="文章内容预览" height={240} />
            </div>
          </div>
        </FormSection>

        <FormSection title="排序与发布时间" description="排序值越小越靠前；发布时间可选">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="排序值"
              htmlFor="help-article-sort"
              required
              error={errors.sort}
              hint="同分类下按排序值升序展示"
            >
              <Input
                id="help-article-sort"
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
            <FormField
              label="发布时间"
              htmlFor="help-article-published-at"
              error={errors.publishedAt}
              hint="留空时：发布状态自动取当前时间，草稿不记录发布时间"
            >
              <Input
                id="help-article-published-at"
                type="datetime-local"
                value={form.publishedAt}
                invalid={Boolean(errors.publishedAt)}
                onChange={(event) => {
                  update('publishedAt', event.target.value);
                  clearError('publishedAt');
                }}
              />
            </FormField>
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}

export default HelpArticleFormModal;
