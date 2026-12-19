import { useState } from 'react';
import Decimal from 'decimal.js';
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
import type { InvoiceCreateRequest, InvoiceDto } from '../types';
import { INVOICE_TYPE_OPTIONS } from './constants';

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const MAX_AMOUNT = new Decimal('9999999999.99');
const MAX_TITLE_LENGTH = 128;
const MAX_TAX_NO_LENGTH = 32;
const MAX_CONTENT_LENGTH = 128;
const MAX_REMARK_LENGTH = 255;

interface InvoiceFormState {
  orderId: string;
  orderNo: string;
  userId: string;
  type: '1' | '2';
  title: string;
  taxNo: string;
  email: string;
  amount: string;
  content: string;
  remark: string;
}

const EMPTY_FORM: InvoiceFormState = {
  orderId: '',
  orderNo: '',
  userId: '',
  type: '1',
  title: '',
  taxNo: '',
  email: '',
  amount: '',
  content: '商品明细',
  remark: '',
};

type InvoiceFormErrors = Partial<Record<keyof InvoiceFormState, string>>;

export interface InvoiceCreateModalProps {
  onClose: () => void;
  onCreated?: (invoice: InvoiceDto) => void | Promise<void>;
}

/** 新增/登记发票弹窗：初始状态为待开票，校验字段与后端规则保持一致。 */
export function InvoiceCreateModal({ onClose, onCreated }: InvoiceCreateModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<InvoiceFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<InvoiceFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const updateField = <K extends keyof InvoiceFormState>(
    key: K,
    value: InvoiceFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleTypeChange = (value: string) => {
    const nextType: '1' | '2' = value === '2' ? '2' : '1';
    setForm((prev) => ({ ...prev, type: nextType }));
    setErrors((prev) => ({
      ...prev,
      taxNo: nextType === '1' ? undefined : prev.taxNo,
    }));
  };

  const validate = (): InvoiceFormErrors => {
    const next: InvoiceFormErrors = {};

    const orderIdText = form.orderId.trim();
    if (orderIdText) {
      if (!/^\d+$/.test(orderIdText) || !Number.isSafeInteger(Number(orderIdText))) {
        next.orderId = '订单 ID 需为非负整数';
      }
    }
    if (form.orderNo.trim().length > 32) {
      next.orderNo = '订单号不能超过 32 位';
    }
    const userIdText = form.userId.trim();
    if (userIdText) {
      if (!/^\d+$/.test(userIdText) || !Number.isSafeInteger(Number(userIdText))) {
        next.userId = '会员 ID 需为非负整数';
      }
    }

    const titleText = form.title.trim();
    if (!titleText) {
      next.title = '请填写发票抬头';
    } else if (titleText.length > MAX_TITLE_LENGTH) {
      next.title = `发票抬头不能超过 ${MAX_TITLE_LENGTH} 字`;
    }

    const taxNoText = form.taxNo.trim();
    if (form.type === '2' && !taxNoText) {
      next.taxNo = '企业发票必须填写税号';
    } else if (taxNoText.length > MAX_TAX_NO_LENGTH) {
      next.taxNo = `税号不能超过 ${MAX_TAX_NO_LENGTH} 位`;
    }

    const emailText = form.email.trim();
    if (!emailText) {
      next.email = '请填写接收邮箱';
    } else if (emailText.length > 128 || !EMAIL_PATTERN.test(emailText)) {
      next.email = '请输入有效的接收邮箱';
    }

    const amountText = form.amount.trim();
    if (!amountText) {
      next.amount = '请填写开票金额';
    } else if (!AMOUNT_PATTERN.test(amountText)) {
      next.amount = '金额格式不正确，请输入最多两位小数的金额';
    } else {
      const amount = new Decimal(amountText);
      if (amount.lte(0)) {
        next.amount = '开票金额必须大于 0';
      } else if (amount.gt(MAX_AMOUNT)) {
        next.amount = '开票金额超出上限';
      }
    }

    if (form.content.trim().length > MAX_CONTENT_LENGTH) {
      next.content = `发票内容不能超过 ${MAX_CONTENT_LENGTH} 字`;
    }
    if (form.remark.trim().length > MAX_REMARK_LENGTH) {
      next.remark = `备注不能超过 ${MAX_REMARK_LENGTH} 字`;
    }

    return next;
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const orderIdText = form.orderId.trim();
    const userIdText = form.userId.trim();
    const body: InvoiceCreateRequest = {
      orderId: orderIdText ? Number(orderIdText) : 0,
      orderNo: form.orderNo.trim(),
      userId: userIdText ? Number(userIdText) : 0,
      type: form.type === '2' ? 2 : 1,
      title: form.title.trim(),
      taxNo: form.taxNo.trim(),
      email: form.email.trim(),
      amount: form.amount.trim(),
      content: form.content.trim() || '商品明细',
      remark: form.remark.trim(),
    };

    setSubmitting(true);
    try {
      const created = await apiCall<InvoiceDto>(
        adminClient.POST('/api/admin/finance/invoices', { body }),
      );
      toast.success(`发票 ${created.invoiceNo} 登记成功`);
      await onCreated?.(created);
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, '登记发票失败，请稍后重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="新增发票"
      description="手工登记开票记录，保存后初始状态为待开票"
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={handleClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="invoice-create-form"
            size="md"
            loading={submitting}
            leftIcon={<Icon name="plus" size={15} />}
          >
            确认登记
          </Button>
        </>
      }
    >
      <form
        id="invoice-create-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="订单 ID" htmlFor="invoice-create-order-id" error={errors.orderId}>
            <Input
              id="invoice-create-order-id"
              value={form.orderId}
              inputMode="numeric"
              placeholder="可选，关联订单 ID"
              invalid={Boolean(errors.orderId)}
              disabled={submitting}
              onChange={(event) => updateField('orderId', event.target.value)}
            />
          </FormField>
          <FormField label="订单号" htmlFor="invoice-create-order-no" error={errors.orderNo}>
            <Input
              id="invoice-create-order-no"
              value={form.orderNo}
              maxLength={32}
              placeholder="可选，关联订单号"
              invalid={Boolean(errors.orderNo)}
              disabled={submitting}
              onChange={(event) => updateField('orderNo', event.target.value)}
            />
          </FormField>
          <FormField label="用户 ID" htmlFor="invoice-create-user-id" error={errors.userId}>
            <Input
              id="invoice-create-user-id"
              value={form.userId}
              inputMode="numeric"
              placeholder="可选，会员 ID"
              invalid={Boolean(errors.userId)}
              disabled={submitting}
              onChange={(event) => updateField('userId', event.target.value)}
            />
          </FormField>
          <FormField label="发票类型" required htmlFor="invoice-create-type">
            <Select
              id="invoice-create-type"
              value={form.type}
              options={INVOICE_TYPE_OPTIONS}
              disabled={submitting}
              onChange={(event) => handleTypeChange(event.target.value)}
            />
          </FormField>
          <FormField
            label="发票抬头"
            required
            htmlFor="invoice-create-title"
            error={errors.title}
            className="sm:col-span-2"
          >
            <Input
              id="invoice-create-title"
              value={form.title}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="个人姓名或企业名称"
              invalid={Boolean(errors.title)}
              disabled={submitting}
              onChange={(event) => updateField('title', event.target.value)}
            />
          </FormField>
          <FormField
            label="税号"
            required={form.type === '2'}
            htmlFor="invoice-create-tax-no"
            error={errors.taxNo}
            hint="企业抬头必填，个人抬头可不填"
            className="sm:col-span-2"
          >
            <Input
              id="invoice-create-tax-no"
              value={form.taxNo}
              maxLength={MAX_TAX_NO_LENGTH}
              placeholder="统一社会信用代码 / 纳税人识别号"
              invalid={Boolean(errors.taxNo)}
              disabled={submitting}
              onChange={(event) => updateField('taxNo', event.target.value)}
            />
          </FormField>
          <FormField
            label="接收邮箱"
            required
            htmlFor="invoice-create-email"
            error={errors.email}
            className="sm:col-span-2"
          >
            <Input
              id="invoice-create-email"
              type="email"
              value={form.email}
              maxLength={128}
              placeholder="用于接收电子发票，例如 finance@example.com"
              invalid={Boolean(errors.email)}
              disabled={submitting}
              onChange={(event) => updateField('email', event.target.value)}
            />
          </FormField>
          <FormField
            label="开票金额"
            required
            htmlFor="invoice-create-amount"
            error={errors.amount}
            hint="金额需大于 0，最多两位小数"
          >
            <Input
              id="invoice-create-amount"
              value={form.amount}
              inputMode="decimal"
              placeholder="例如 199.00"
              invalid={Boolean(errors.amount)}
              disabled={submitting}
              onChange={(event) => updateField('amount', event.target.value)}
            />
          </FormField>
          <FormField
            label="发票内容"
            htmlFor="invoice-create-content"
            error={errors.content}
            hint="留空默认「商品明细」"
          >
            <Input
              id="invoice-create-content"
              value={form.content}
              maxLength={MAX_CONTENT_LENGTH}
              placeholder="商品明细"
              invalid={Boolean(errors.content)}
              disabled={submitting}
              onChange={(event) => updateField('content', event.target.value)}
            />
          </FormField>
          <FormField
            label="备注"
            htmlFor="invoice-create-remark"
            error={errors.remark}
            className="sm:col-span-2"
          >
            <Textarea
              id="invoice-create-remark"
              rows={3}
              maxLength={MAX_REMARK_LENGTH}
              value={form.remark}
              invalid={Boolean(errors.remark)}
              disabled={submitting}
              placeholder="可选，填写开票备注"
              onChange={(event) => updateField('remark', event.target.value)}
            />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}

export default InvoiceCreateModal;
