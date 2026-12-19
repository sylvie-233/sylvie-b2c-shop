import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Input,
  Modal,
  Select,
  Switch,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorBanner, FormHint } from './Feedback';
import { CODE_PATTERN, MESSAGE_CHANNEL_OPTIONS } from './systemMeta';

type MessageTemplateDto = components['schemas']['MessageTemplateDto'];
type MessageTemplateSaveRequest = components['schemas']['MessageTemplateSaveRequest'];

type TemplateFormMode = 'create' | 'edit';

interface FieldErrors {
  code?: string;
  name?: string;
  title?: string;
  content?: string;
  variables?: string;
  remark?: string;
}

export interface TemplateFormModalProps {
  open: boolean;
  mode: TemplateFormMode;
  template: MessageTemplateDto | null;
  onClose: () => void;
  onSaved: () => void;
}

/** 新增 / 编辑消息模板弹窗。 */
export function TemplateFormModal({
  open,
  mode,
  template,
  onClose,
  onSaved,
}: TemplateFormModalProps) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [channel, setChannel] = useState(0);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [variables, setVariables] = useState('');
  const [status, setStatus] = useState<0 | 1>(0);
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && template) {
      setCode(template.code);
      setName(template.name);
      setChannel(template.channel);
      setTitle(template.title);
      setContent(template.content);
      setVariables(template.variables);
      setStatus(template.status === 1 ? 1 : 0);
      setRemark(template.remark);
    } else {
      setCode('');
      setName('');
      setChannel(0);
      setTitle('');
      setContent('');
      setVariables('');
      setStatus(0);
      setRemark('');
    }
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, mode, template]);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const codeChanged = mode === 'edit' && Boolean(template) && code.trim() !== template?.code;

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const codeText = code.trim();
    if (!codeText) {
      next.code = '请输入模板编码';
    } else if (codeText.length < 2 || codeText.length > 64) {
      next.code = '模板编码长度需为 2–64 位';
    } else if (!CODE_PATTERN.test(codeText)) {
      next.code = '模板编码只能包含小写字母、数字、下划线';
    }
    const nameText = name.trim();
    if (!nameText) {
      next.name = '请输入模板名称';
    } else if (nameText.length > 64) {
      next.name = '模板名称最多 64 个字符';
    }
    if (title.length > 128) {
      next.title = '消息标题最多 128 个字符';
    }
    if (!content.trim()) {
      next.content = '请输入消息内容';
    } else if (content.length > 1024) {
      next.content = '消息内容最多 1024 个字符';
    }
    if (variables.length > 255) {
      next.variables = '变量说明最多 255 个字符';
    }
    if (remark.length > 255) {
      next.remark = '备注最多 255 个字符';
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const body: MessageTemplateSaveRequest = {
      code: code.trim(),
      name: name.trim(),
      channel,
      title: title.trim(),
      content,
      variables: variables.trim(),
      status,
      remark: remark.trim(),
    };

    setSubmitting(true);
    setFormError(null);
    try {
      if (mode === 'create') {
        await apiCall<MessageTemplateDto>(
          adminClient.POST('/api/admin/message-templates', { body }),
        );
        toast.success(`消息模板「${body.name}」创建成功`);
      } else if (template) {
        await apiCall<MessageTemplateDto>(
          adminClient.PUT('/api/admin/message-templates/{id}', {
            params: { path: { id: template.id } },
            body,
          }),
        );
        toast.success(`消息模板「${body.name}」已更新`);
      }
      onSaved();
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '保存消息模板失败，请稍后重试');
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
      title={mode === 'create' ? '新增消息模板' : '编辑消息模板'}
      description={
        mode === 'create'
          ? '配置站内信、短信或订阅消息模板，内容中可使用 {变量名} 占位符。'
          : `编辑模板 ${template?.code ?? ''} 的渠道、内容与状态。`
      }
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="system-template-form" size="md" loading={submitting}>
            {mode === 'create' ? '创建模板' : '保存修改'}
          </Button>
        </>
      }
    >
      <form id="system-template-form" noValidate className="space-y-4" onSubmit={handleSubmit}>
        <FormErrorBanner message={formError} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="模板编码"
            htmlFor="template-form-code"
            required
            error={errors.code}
            hint="2–64 位小写字母、数字、下划线"
          >
            <Input
              id="template-form-code"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
              }}
              placeholder="如 order_submitted"
              maxLength={64}
              disabled={submitting}
              invalid={Boolean(errors.code)}
            />
          </FormField>

          <FormField label="模板名称" htmlFor="template-form-name" required error={errors.name}>
            <Input
              id="template-form-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="如 订单提交成功"
              maxLength={64}
              disabled={submitting}
              invalid={Boolean(errors.name)}
            />
          </FormField>
        </div>

        {codeChanged ? (
          <FormHint tone="warning">
            正在修改模板编码：业务通知可能按编码引用模板，修改前请确认不会影响已有触发逻辑。
          </FormHint>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="发送渠道"
            htmlFor="template-form-channel"
            required
            hint={
              channel === 0
                ? '站内信：发送至会员消息中心'
                : channel === 1
                  ? '短信：调用短信渠道发送，测试发送时需填写手机号'
                  : '订阅消息：记录日志，后续接入小程序订阅消息'
            }
          >
            <Select
              id="template-form-channel"
              value={String(channel)}
              onChange={(event) => setChannel(Number(event.target.value))}
              disabled={submitting}
              options={MESSAGE_CHANNEL_OPTIONS.map((option) => ({
                value: String(option.value),
                label: option.label,
              }))}
            />
          </FormField>

          <FormField
            label="状态"
            htmlFor="template-form-status"
            hint="停用后业务触发通知时不会使用该模板"
          >
            <div className="flex h-10 items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/40 px-3.5">
              <Switch
                id="template-form-status"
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

        <FormField
          label="消息标题"
          htmlFor="template-form-title"
          error={errors.title}
          hint="选填，站内信/短信标题，最多 128 个字符"
        >
          <Input
            id="template-form-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
            }}
            placeholder="如 订单提交成功"
            maxLength={128}
            disabled={submitting}
            invalid={Boolean(errors.title)}
          />
        </FormField>

        <FormField
          label="消息内容"
          htmlFor="template-form-content"
          required
          error={errors.content}
          hint={`支持 {变量名} 占位符，需与下方变量说明保持一致；当前 ${content.length}/1024 字符`}
        >
          <Textarea
            id="template-form-content"
            rows={5}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              if (errors.content) setErrors((prev) => ({ ...prev, content: undefined }));
            }}
            placeholder="您的订单 {orderNo} 已提交成功，应付金额 {payAmount} 元。"
            maxLength={1024}
            disabled={submitting}
            invalid={Boolean(errors.content)}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="变量说明"
            htmlFor="template-form-variables"
            error={errors.variables}
            hint="多个变量用英文逗号分隔，如 orderNo,payAmount"
          >
            <Input
              id="template-form-variables"
              value={variables}
              onChange={(event) => {
                setVariables(event.target.value);
                if (errors.variables) setErrors((prev) => ({ ...prev, variables: undefined }));
              }}
              placeholder="orderNo,payAmount,payTimeout"
              maxLength={255}
              disabled={submitting}
              invalid={Boolean(errors.variables)}
            />
          </FormField>

          <FormField label="备注" htmlFor="template-form-remark" error={errors.remark}>
            <Input
              id="template-form-remark"
              value={remark}
              onChange={(event) => {
                setRemark(event.target.value);
                if (errors.remark) setErrors((prev) => ({ ...prev, remark: undefined }));
              }}
              placeholder="选填，说明触发场景"
              maxLength={255}
              disabled={submitting}
              invalid={Boolean(errors.remark)}
            />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}

export default TemplateFormModal;
