import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Input,
  Modal,
  StatusBadge,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorBanner, FormHint } from './Feedback';
import { MOBILE_PATTERN, MESSAGE_CHANNEL_MAP, textOrDash } from './systemMeta';

type MessageTemplateDto = components['schemas']['MessageTemplateDto'];
type TemplateTestResponse = components['schemas']['TemplateTestResponse'];

export interface TemplateTestModalProps {
  open: boolean;
  template: MessageTemplateDto | null;
  onClose: () => void;
}

/**
 * 测试发送消息模板：
 * - 短信渠道（channel=1）手机号必填并校验格式；
 * - 站内信/订阅消息无需手机号，直接记录测试并返回结果；
 * - 结果区域保留展示 sent 与 message。
 */
export function TemplateTestModal({ open, template, onClose }: TemplateTestModalProps) {
  const toast = useToast();
  const [mobile, setMobile] = useState('');
  const [mobileError, setMobileError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<TemplateTestResponse | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMobile('');
    setMobileError(undefined);
    setSubmitting(false);
    setResult(null);
    setRequestError(null);
  }, [open, template]);

  const isSms = template?.channel === 1;

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!template || submitting) return;

    if (isSms) {
      const value = mobile.trim();
      if (!value) {
        setMobileError('请输入接收测试短信的手机号');
        return;
      }
      if (!MOBILE_PATTERN.test(value)) {
        setMobileError('请输入正确的 11 位手机号');
        return;
      }
    }
    setMobileError(undefined);
    setSubmitting(true);
    setRequestError(null);
    setResult(null);
    try {
      const response = await apiCall<TemplateTestResponse>(
        adminClient.POST('/api/admin/message-templates/{id}/test', {
          params: { path: { id: template.id } },
          body: { mobile: isSms ? mobile.trim() : '' },
        }),
      );
      setResult(response);
      if (response.sent) {
        toast.success('测试发送成功');
      } else {
        toast.warning(response.message || '测试发送未成功，请查看返回结果');
      }
    } catch (error) {
      const message = getErrorMessage(error, '测试发送失败，请稍后重试');
      setRequestError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const hasOutcome = Boolean(result || requestError);
  const outcomeOk = Boolean(result?.sent);

  return (
    <Modal
      open={open}
      onClose={close}
      title="测试发送消息模板"
      description={
        template
          ? `模板「${template.name}」（${template.code}）`
          : '验证模板内容与消息渠道是否可用'
      }
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={close} disabled={submitting}>
            关闭
          </Button>
          <Button
            type="submit"
            form="system-template-test-form"
            size="md"
            loading={submitting}
            leftIcon={<Icon name="mail" size={15} />}
          >
            {result ? '重新测试发送' : '发送测试'}
          </Button>
        </>
      }
    >
      <form id="system-template-test-form" noValidate className="space-y-4" onSubmit={handleSubmit}>
        {template ? (
          <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-ink-900">{template.name}</span>
              <StatusBadge map={MESSAGE_CHANNEL_MAP} value={template.channel} size="sm" />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
              <code className="font-mono text-[11px] text-ink-400">{template.code}</code>
              {template.title ? <span>· 标题：{template.title}</span> : null}
            </div>
            <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-xs leading-5 break-words whitespace-pre-wrap text-ink-600">
              {textOrDash(template.content)}
            </p>
            {template.variables ? (
              <p className="mt-2 text-xs text-ink-500">
                变量：
                <span className="font-mono text-[11px] text-ink-600">{template.variables}</span>
              </p>
            ) : null}
          </div>
        ) : null}

        {isSms ? (
          <FormField
            label="测试手机号"
            htmlFor="template-test-mobile"
            required
            error={mobileError}
            hint="短信渠道必填，测试短信将发送到该手机号"
          >
            <Input
              id="template-test-mobile"
              value={mobile}
              onChange={(event) => {
                setMobile(event.target.value);
                if (mobileError) setMobileError(undefined);
                if (result) setResult(null);
                if (requestError) setRequestError(null);
              }}
              placeholder="请输入 11 位手机号"
              inputMode="numeric"
              maxLength={11}
              disabled={submitting}
              invalid={Boolean(mobileError)}
            />
          </FormField>
        ) : (
          <FormHint>
            当前模板为非短信渠道（站内信 / 订阅消息），无需填写手机号；测试发送会记录日志并返回结果。
          </FormHint>
        )}

        {requestError ? (
          <FormErrorBanner message={`测试发送请求失败：${requestError}`} />
        ) : null}

        {hasOutcome ? (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm leading-6 ${
              outcomeOk
                ? 'border-success-200 bg-success-50 text-success-700'
                : 'border-danger-200 bg-danger-50 text-danger-700'
            }`}
          >
            <Icon
              name={outcomeOk ? 'check-circle' : 'x-circle'}
              size={18}
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0">
              <p className="font-medium">
                {result ? (outcomeOk ? '测试发送成功' : '测试发送失败') : '测试发送请求失败'}
              </p>
              <p className="mt-0.5 break-words">
                {result?.message || requestError || '未返回结果说明'}
              </p>
            </div>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

export default TemplateTestModal;
