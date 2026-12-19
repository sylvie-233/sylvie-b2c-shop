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
import {
  ENABLE_STATUS_FORM_OPTIONS,
  FormErrorAlert,
} from './shared';

type ArticleCategoryDto = components['schemas']['ArticleCategoryDto'];
type ArticleCategorySaveRequest = components['schemas']['ArticleCategorySaveRequest'];
type EnableStatusValue = '0' | '1';

interface CategoryFormState {
  name: string;
  sort: string;
  status: EnableStatusValue;
}

interface CategoryErrors {
  name?: string;
  sort?: string;
}

function toFormState(category: ArticleCategoryDto | null): CategoryFormState {
  if (!category) {
    return { name: '', sort: '0', status: '1' };
  }
  return {
    name: category.name,
    sort: String(category.sort),
    status: category.status === 1 ? '1' : '0',
  };
}

export interface HelpCategoryFormModalProps {
  category: ArticleCategoryDto | null;
  onClose: () => void;
}

/** 帮助中心分类新增/编辑弹窗：名称、排序与启停状态。 */
export function HelpCategoryFormModal({ category, onClose }: HelpCategoryFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CategoryFormState>(() => toFormState(category));
  const [errors, setErrors] = useState<CategoryErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = <K extends keyof CategoryFormState>(key: K, value: CategoryFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key as keyof CategoryErrors];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: CategoryErrors = {};
    const name = form.name.trim();
    if (!name) nextErrors.name = '请输入分类名称';
    else if (name.length > 64) nextErrors.name = '分类名称不能超过 64 个字符';

    let sort = 0;
    if (!/^\d+$/.test(form.sort.trim())) {
      nextErrors.sort = '请输入不小于 0 的整数';
    } else {
      sort = Number(form.sort.trim());
      if (!Number.isSafeInteger(sort)) nextErrors.sort = '排序值过大';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const payload: ArticleCategorySaveRequest = {
      name,
      sort,
      status: Number(form.status),
    };

    setFormError(null);
    setSubmitting(true);
    try {
      if (category) {
        await apiCall(
          adminClient.PUT('/api/admin/help/categories/{id}', {
            params: { path: { id: category.id } },
            body: payload,
          }),
        );
        toast.success(`分类「${name}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/help/categories', { body: payload }));
        toast.success(`分类「${name}」已创建`);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'categories'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'articles'] }),
      ]);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, category ? '更新分类失败' : '创建分类失败');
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
      size="md"
      title={category ? `编辑帮助分类 · ${category.name}` : '新增帮助分类'}
      description="分类用于帮助中心左侧导航分组，排序值越小越靠前"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="help-category-form"
            loading={submitting}
            leftIcon={<Icon name={category ? 'check' : 'plus'} size={15} />}
          >
            {category ? '保存修改' : '创建分类'}
          </Button>
        </>
      }
    >
      <form id="help-category-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormField label="分类名称" htmlFor="help-category-name" required error={errors.name}>
          <Input
            id="help-category-name"
            value={form.name}
            maxLength={64}
            invalid={Boolean(errors.name)}
            placeholder="如：购物指南"
            onChange={(event) => update('name', event.target.value)}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="排序值"
            htmlFor="help-category-sort"
            required
            error={errors.sort}
            hint="数值越小越靠前"
          >
            <Input
              id="help-category-sort"
              value={form.sort}
              inputMode="numeric"
              invalid={Boolean(errors.sort)}
              placeholder="0"
              onChange={(event) => update('sort', event.target.value)}
            />
          </FormField>
          <FormField label="状态" htmlFor="help-category-status" required>
            <Select
              id="help-category-status"
              options={ENABLE_STATUS_FORM_OPTIONS}
              value={form.status}
              onChange={(event) => update('status', event.target.value as EnableStatusValue)}
            />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}

export default HelpCategoryFormModal;
