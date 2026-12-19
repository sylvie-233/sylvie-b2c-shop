import { useState, type ReactNode } from 'react';
import { Button, FormField, Icon, Modal, Textarea, useToast } from '@sylvie/ui';
import type { components } from '@sylvie/api-client';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';

type AdminReviewDto = components['schemas']['AdminReviewDto'];

interface TextActionModalProps {
  formId: string;
  title: string;
  description?: ReactNode;
  label: string;
  required?: boolean;
  initialValue?: string;
  placeholder: string;
  maxLength: number;
  hint?: ReactNode;
  submitText: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void>;
}

function TextActionModal({
  formId,
  title,
  description,
  label,
  required = false,
  initialValue = '',
  placeholder,
  maxLength,
  hint,
  submitText,
  onClose,
  onSubmit,
}: TextActionModalProps) {
  const toast = useToast();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    const trimmed = value.trim();
    if (required && !trimmed) {
      const message = `请输入${label}`;
      setError(message);
      toast.error(message);
      return;
    }
    if (trimmed.length > maxLength) {
      const message = `${label}不能超过 ${maxLength} 个字符`;
      setError(message);
      toast.error(message);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(trimmed);
    } catch (err) {
      const message = getErrorMessage(err, '操作失败，请稍后重试');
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
      description={description}
      size="md"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={
        <>
          <Button variant="outline" size="md" disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form={formId} size="md" loading={saving}>
            {submitText}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <FormField
          label={label}
          required={required}
          htmlFor={`${formId}-input`}
          hint={
            <span className="flex items-center justify-between gap-2">
              <span>{hint}</span>
              <span className="shrink-0 tabular-nums">
                {value.length}/{maxLength}
              </span>
            </span>
          }
        >
          <Textarea
            id={`${formId}-input`}
            rows={5}
            value={value}
            maxLength={maxLength}
            placeholder={placeholder}
            autoFocus
            disabled={saving}
            invalid={Boolean(error)}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError(null);
            }}
          />
        </FormField>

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

export interface ReviewActionModalProps {
  review: AdminReviewDto;
  onClose: () => void;
  onSuccess: (updated: AdminReviewDto) => void;
}

/** 回复评价（1–500 字；覆盖原回复）。 */
export function ReviewReplyModal({ review, onClose, onSuccess }: ReviewActionModalProps) {
  const toast = useToast();
  return (
    <TextActionModal
      formId="review-reply-form"
      title={review.merchantReply ? `修改回复 #${review.id}` : `回复评价 #${review.id}`}
      description={`商品：${review.productName} · 用户：${review.userNickname}`}
      label="回复内容"
      required
      initialValue={review.merchantReply}
      placeholder="请输入商家回复内容（1–500 字）"
      maxLength={500}
      hint="回复将展示在评价下方；再次提交会覆盖原回复"
      submitText={review.merchantReply ? '保存回复' : '发布回复'}
      onClose={onClose}
      onSubmit={async (content) => {
        const updated = await apiCall(
          adminClient.POST('/api/admin/reviews/{id}/reply', {
            params: { path: { id: review.id } },
            body: { content },
          }),
        );
        toast.success(review.merchantReply ? '商家回复已更新' : '商家回复已发布');
        onSuccess(updated);
      }}
    />
  );
}

/** 隐藏评价（必填原因）。 */
export function ReviewHideModal({ review, onClose, onSuccess }: ReviewActionModalProps) {
  const toast = useToast();
  return (
    <TextActionModal
      formId="review-hide-form"
      title={`隐藏评价 #${review.id}`}
      description={`商品：${review.productName} · 用户：${review.userNickname}`}
      label="隐藏原因"
      required
      placeholder="请填写隐藏原因（必填，最多 255 字）"
      maxLength={255}
      hint="隐藏后该评价将不在前台展示，可随时恢复；原因仅后台可见"
      submitText="确认隐藏"
      onClose={onClose}
      onSubmit={async (reason) => {
        const updated = await apiCall(
          adminClient.PUT('/api/admin/reviews/{id}/hide', {
            params: { path: { id: review.id } },
            body: { hidden: true, reason },
          }),
        );
        toast.success('评价已隐藏');
        onSuccess(updated);
      }}
    />
  );
}

/** 驳回评价（原因选填，后台默认“审核驳回”）。 */
export function ReviewRejectModal({ review, onClose, onSuccess }: ReviewActionModalProps) {
  const toast = useToast();
  return (
    <TextActionModal
      formId="review-reject-form"
      title={`驳回评价 #${review.id}`}
      description={`商品：${review.productName} · 用户：${review.userNickname}`}
      label="驳回原因"
      placeholder="可选，不填默认“审核驳回”"
      maxLength={255}
      hint="驳回后审核状态变为「已驳回」并隐藏该评价"
      submitText="确认驳回"
      onClose={onClose}
      onSubmit={async (reason) => {
        const updated = await apiCall(
          adminClient.PUT('/api/admin/reviews/{id}/audit', {
            params: { path: { id: review.id } },
            body: reason ? { auditStatus: 2, reason } : { auditStatus: 2 },
          }),
        );
        toast.success('评价已驳回');
        onSuccess(updated);
      }}
    />
  );
}
