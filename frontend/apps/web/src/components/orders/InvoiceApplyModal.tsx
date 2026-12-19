'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatMoney } from '@sylvie/shared';
import { Button, FormField, Icon, Input, Modal, Radio, useToast } from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export interface InvoiceApplyModalProps {
  open: boolean;
  orderNo: string;
  amount: string;
  onClose: () => void;
}

type InvoiceType = 1 | 2;

interface InvoiceErrors {
  title?: string;
  taxNo?: string;
  email?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateInvoice(
  type: InvoiceType,
  title: string,
  taxNo: string,
  email: string,
): InvoiceErrors {
  const errors: InvoiceErrors = {};
  const trimmedTitle = title.trim();
  if (!trimmedTitle) errors.title = '请填写发票抬头';
  else if (trimmedTitle.length > 128) errors.title = '发票抬头不能超过 128 个字符';

  const trimmedTax = taxNo.trim();
  if (type === 2) {
    if (!trimmedTax) errors.taxNo = '企业发票需填写税号';
    else if (trimmedTax.length > 32) errors.taxNo = '税号不能超过 32 个字符';
  } else if (trimmedTax.length > 32) {
    errors.taxNo = '税号不能超过 32 个字符';
  }

  const trimmedEmail = email.trim();
  if (!trimmedEmail) errors.email = '请填写接收发票的邮箱';
  else if (trimmedEmail.length > 128) errors.email = '邮箱不能超过 128 个字符';
  else if (!EMAIL_PATTERN.test(trimmedEmail)) errors.email = '请输入正确的邮箱地址';

  return errors;
}

export function InvoiceApplyModal({ open, orderNo, amount, onClose }: InvoiceApplyModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [type, setType] = useState<InvoiceType>(1);
  const [title, setTitle] = useState('');
  const [taxNo, setTaxNo] = useState('');
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setType(1);
    setTitle('');
    setTaxNo('');
    setEmail('');
    setTouched(false);
    setSubmitting(false);
    setFormError(null);
  }, [open]);

  const errors = validateInvoice(type, title, taxNo, email);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setTouched(true);
    const nextErrors = validateInvoice(type, title, taxNo, email);
    const firstError = nextErrors.title ?? nextErrors.taxNo ?? nextErrors.email;
    if (firstError) {
      setFormError(firstError);
      toast.warning(firstError);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await apiCall(
        portalClient.POST('/api/portal/orders/{no}/invoice', {
          params: { path: { no: orderNo } },
          body: {
            type,
            title: title.trim(),
            taxNo: type === 2 ? taxNo.trim() : undefined,
            email: email.trim(),
          },
        }),
      );
      toast.success('发票申请已提交，开票后将发送至所填邮箱');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.order(orderNo) }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
      onClose();
    } catch (err) {
      const message = getErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="申请发票"
      description={`订单号：${orderNo}`}
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button variant="outline" size="md" disabled={submitting} onClick={handleClose}>
            取消
          </Button>
          <Button size="md" loading={submitting} onClick={() => void handleSubmit()}>
            提交申请
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-50 px-3.5 py-3 text-sm">
          <span className="text-ink-600">开票金额</span>
          <span className="font-semibold text-ink-900 tabular-nums">{formatMoney(amount)}</span>
        </div>

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <span className="break-words">{formError}</span>
          </div>
        ) : null}

        <FormField label="发票类型" required>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="发票类型">
            {(
              [
                { value: 1 as const, label: '个人' },
                { value: 2 as const, label: '企业' },
              ] satisfies ReadonlyArray<{ value: InvoiceType; label: string }>
            ).map((option) => {
              const checked = type === option.value;
              return (
                <Radio
                  key={option.value}
                  name="invoice-apply-type"
                  checked={checked}
                  onChange={() => {
                    setType(option.value);
                    setFormError(null);
                  }}
                  className={cn(
                    'rounded-xl border px-3.5 py-2.5 transition-colors',
                    checked
                      ? 'border-brand-400 bg-brand-50/40 ring-1 ring-brand-500/20'
                      : 'border-ink-200 bg-surface hover:border-ink-300',
                  )}
                  label={<span className="text-sm font-medium text-ink-800">{option.label}</span>}
                />
              );
            })}
          </div>
        </FormField>

        <FormField
          label="发票抬头"
          required
          error={touched ? errors.title : undefined}
          htmlFor="invoice-apply-title"
        >
          <Input
            id="invoice-apply-title"
            value={title}
            maxLength={128}
            placeholder={type === 2 ? '请输入企业名称' : '请输入个人姓名'}
            invalid={touched && Boolean(errors.title)}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => setTouched(true)}
          />
        </FormField>

        {type === 2 ? (
          <FormField
            label="企业税号"
            required
            error={touched ? errors.taxNo : undefined}
            hint="请填写统一社会信用代码或纳税人识别号"
            htmlFor="invoice-apply-tax"
          >
            <Input
              id="invoice-apply-tax"
              value={taxNo}
              maxLength={32}
              placeholder="请输入企业税号"
              invalid={touched && Boolean(errors.taxNo)}
              onChange={(event) => setTaxNo(event.target.value)}
              onBlur={() => setTouched(true)}
            />
          </FormField>
        ) : null}

        <FormField
          label="接收邮箱"
          required
          error={touched ? errors.email : undefined}
          hint="电子发票开具后将发送至该邮箱"
          htmlFor="invoice-apply-email"
        >
          <Input
            id="invoice-apply-email"
            type="email"
            value={email}
            maxLength={128}
            placeholder="请输入接收发票的邮箱"
            autoComplete="email"
            invalid={touched && Boolean(errors.email)}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={() => setTouched(true)}
          />
        </FormField>
      </div>
    </Modal>
  );
}

export default InvoiceApplyModal;
