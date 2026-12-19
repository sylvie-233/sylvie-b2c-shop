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
  PUBLISH_STATUS_FORM_OPTIONS,
  TOPIC_CODE_PATTERN,
  TOPIC_CONFIG_TEMPLATE,
  parseTopicConfig,
  prettyJson,
} from './shared';

type TopicDto = components['schemas']['TopicDto'];
type TopicSaveRequest = components['schemas']['TopicSaveRequest'];
type PublishStatusValue = '0' | '1';

interface TopicFormState {
  code: string;
  title: string;
  coverUrl: string;
  configJson: string;
  shareTitle: string;
  shareDesc: string;
  status: PublishStatusValue;
}

interface TopicErrors {
  code?: string;
  title?: string;
  coverUrl?: string;
  configJson?: string;
  shareTitle?: string;
  shareDesc?: string;
}

function toFormState(topic: TopicDto | null): TopicFormState {
  if (!topic) {
    return {
      code: '',
      title: '',
      coverUrl: '',
      configJson: '',
      shareTitle: '',
      shareDesc: '',
      status: '0',
    };
  }
  return {
    code: topic.code,
    title: topic.title,
    coverUrl: topic.coverUrl,
    configJson: topic.configJson,
    shareTitle: topic.shareTitle,
    shareDesc: topic.shareDesc,
    status: topic.status === 1 ? '1' : '0',
  };
}

export interface TopicFormModalProps {
  topic: TopicDto | null;
  onClose: () => void;
}

/** 专题新增/编辑弹窗：编码校验、封面上传、楼层配置 JSON 模板与校验、分享信息。 */
export function TopicFormModal({ topic, onClose }: TopicFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<TopicFormState>(() => toFormState(topic));
  const [errors, setErrors] = useState<TopicErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof TopicErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof TopicFormState>(key: K, value: TopicFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const handleFillTemplate = () => {
    setForm((prev) => ({ ...prev, configJson: TOPIC_CONFIG_TEMPLATE }));
    clearError('configJson');
    setConfigNotice('已填入专题楼层配置模板，可按需调整楼层与商品 ID');
    setFormError(null);
  };

  const handleValidateConfig = () => {
    const result = parseTopicConfig(form.configJson);
    if (result.error) {
      setErrors((prev) => ({ ...prev, configJson: result.error }));
      setConfigNotice(null);
      return;
    }
    const formatted = prettyJson(form.configJson);
    if (formatted) {
      setForm((prev) => ({ ...prev, configJson: formatted }));
    }
    clearError('configJson');
    setConfigNotice('JSON 格式校验通过，已格式化');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: TopicErrors = {};
    const code = form.code.trim();
    if (!code) {
      nextErrors.code = '请输入专题编码';
    } else if (!TOPIC_CODE_PATTERN.test(code)) {
      nextErrors.code = '专题编码只能包含小写字母、数字和连字符，长度 2-32 位';
    }

    const title = form.title.trim();
    if (!title) nextErrors.title = '请输入专题标题';
    else if (title.length > 128) nextErrors.title = '专题标题不能超过 128 个字符';

    const coverUrl = form.coverUrl.trim();
    if (coverUrl.length > 512) nextErrors.coverUrl = '封面地址长度不能超过 512 个字符';

    const configResult = parseTopicConfig(form.configJson);
    if (configResult.error) nextErrors.configJson = configResult.error;

    const shareTitle = form.shareTitle.trim();
    if (shareTitle.length > 128) nextErrors.shareTitle = '分享标题不能超过 128 个字符';

    const shareDesc = form.shareDesc.trim();
    if (shareDesc.length > 255) nextErrors.shareDesc = '分享描述不能超过 255 个字符';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const payload: TopicSaveRequest = {
      code,
      title,
      coverUrl,
      configJson: form.configJson.trim(),
      shareTitle,
      shareDesc,
      status: Number(form.status) as 0 | 1,
    };

    setFormError(null);
    setSubmitting(true);
    try {
      if (topic) {
        await apiCall(
          adminClient.PUT('/api/admin/topics/{id}', {
            params: { path: { id: topic.id } },
            body: payload,
          }),
        );
        toast.success(`专题「${title}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/topics', { body: payload }));
        toast.success(`专题「${title}」已创建`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'topics'] });
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, topic ? '更新专题失败' : '创建专题失败');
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
      title={topic ? `编辑专题 · ${topic.code}` : '新增专题'}
      description={
        topic
          ? '修改专题标题、封面、楼层配置与分享信息；状态为已发布时记录发布时间。'
          : '创建专题页：编码用于前台 /topics/{code} 访问，配置楼层 JSON 后即可发布。'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="topic-form"
            loading={submitting}
            leftIcon={<Icon name={topic ? 'check' : 'plus'} size={15} />}
          >
            {topic ? '保存修改' : '创建专题'}
          </Button>
        </>
      }
    >
      <form id="topic-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormSection title="基础信息" description="编码、标题、封面与发布状态">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="专题编码"
              htmlFor="topic-code"
              required
              error={errors.code}
              hint={
                topic
                  ? '修改编码将影响前台专题链接（/topics/{code}），请谨慎修改'
                  : '小写字母、数字、连字符，2-32 位，如 new-arrivals'
              }
            >
              <Input
                id="topic-code"
                value={form.code}
                maxLength={32}
                invalid={Boolean(errors.code)}
                placeholder="new-arrivals"
                className="font-mono"
                onChange={(event) => {
                  update('code', event.target.value.toLowerCase());
                  clearError('code');
                }}
              />
            </FormField>
            <FormField label="状态" htmlFor="topic-status" required>
              <Select
                id="topic-status"
                options={PUBLISH_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) =>
                  update('status', event.target.value as PublishStatusValue)
                }
              />
            </FormField>

            <FormField
              label="专题标题"
              htmlFor="topic-title"
              required
              error={errors.title}
              className="sm:col-span-2"
            >
              <Input
                id="topic-title"
                value={form.title}
                maxLength={128}
                invalid={Boolean(errors.title)}
                placeholder="如：双旦焕新季"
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
                bizType="topic"
                uploadText="上传封面"
                tip="可选；建议尺寸 1200×675，支持 JPG/PNG/WebP，单张不超过 5MB"
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="楼层配置（configJson）" description="合法 JSON 对象；建议包含 floors 数组，结构与首页楼层一致">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-700">
                配置内容 <span className="text-danger-500">*</span>
                <span className="ml-1.5 font-normal text-ink-400">
                  每项含 name / type / sort / config
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="sparkles" size={13} />}
                  onClick={handleFillTemplate}
                >
                  填入模板
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="file-check" size={13} />}
                  onClick={handleValidateConfig}
                >
                  校验并格式化
                </Button>
              </div>
            </div>
            <Textarea
              id="topic-config-json"
              rows={13}
              value={form.configJson}
              invalid={Boolean(errors.configJson)}
              spellCheck={false}
              className="font-mono text-xs leading-5"
              placeholder={TOPIC_CONFIG_TEMPLATE}
              onChange={(event) => {
                update('configJson', event.target.value);
                clearError('configJson');
                setConfigNotice(null);
              }}
            />
            {errors.configJson ? (
              <p role="alert" className="text-xs leading-4 text-danger-600">
                {errors.configJson}
              </p>
            ) : configNotice ? (
              <p className="flex items-center gap-1 text-xs leading-4 text-success-700">
                <Icon name="check-circle" size={13} />
                {configNotice}
              </p>
            ) : (
              <p className="text-xs leading-4 text-ink-500">
                支持楼层类型：0 轮播图、1 导航、2 专题、3 商品瀑布、4 公告；未填写 floors 时前台专题仅展示标题与封面。
              </p>
            )}
          </div>
        </FormSection>

        <FormSection title="分享信息" description="用于专题页微信/社交分享卡片，留空时前台回退为专题标题">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="分享标题"
              htmlFor="topic-share-title"
              error={errors.shareTitle}
              className="sm:col-span-2"
            >
              <Input
                id="topic-share-title"
                value={form.shareTitle}
                maxLength={128}
                invalid={Boolean(errors.shareTitle)}
                placeholder="如：双旦焕新季，爆款直降"
                onChange={(event) => {
                  update('shareTitle', event.target.value);
                  clearError('shareTitle');
                }}
              />
            </FormField>
            <FormField
              label="分享描述"
              htmlFor="topic-share-desc"
              error={errors.shareDesc}
              className="sm:col-span-2"
            >
              <Textarea
                id="topic-share-desc"
                rows={2}
                value={form.shareDesc}
                invalid={Boolean(errors.shareDesc)}
                placeholder="如：精选好物限时优惠，满 300 减 40"
                onChange={(event) => {
                  update('shareDesc', event.target.value);
                  clearError('shareDesc');
                }}
              />
            </FormField>
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}

export default TopicFormModal;
