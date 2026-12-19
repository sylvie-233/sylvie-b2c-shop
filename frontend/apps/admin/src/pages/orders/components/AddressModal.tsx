import { useState } from 'react';
import { Button, FormField, Icon, Input, Modal, Textarea, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import type { AdminOrderDetailDto } from './orderMeta';

const FORM_ID = 'order-address-form';
const MOBILE_PATTERN = /^1[3-9]\d{9}$/;

export interface AddressModalProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
  onUpdated: (detail: AdminOrderDetailDto) => void;
}

interface AddressForm {
  receiverName: string;
  receiverPhone: string;
  province: string;
  city: string;
  district: string;
  detailAddress: string;
  postalCode: string;
  reason: string;
}

type AddressField = keyof AddressForm;
type AddressErrors = Partial<Record<AddressField, string>>;

function validateAddress(form: AddressForm): AddressErrors {
  const errors: AddressErrors = {};

  const name = form.receiverName.trim();
  if (!name) errors.receiverName = '请输入收货人姓名';
  else if (name.length > 32) errors.receiverName = '收货人姓名不能超过 32 字';

  const phone = form.receiverPhone.trim();
  if (!phone) errors.receiverPhone = '请输入收货人手机号';
  else if (!MOBILE_PATTERN.test(phone)) errors.receiverPhone = '请输入正确的 11 位手机号';

  const province = form.province.trim();
  if (!province) errors.province = '请输入省份';
  else if (province.length > 32) errors.province = '省份不能超过 32 字';

  const city = form.city.trim();
  if (!city) errors.city = '请输入城市';
  else if (city.length > 32) errors.city = '城市不能超过 32 字';

  const district = form.district.trim();
  if (!district) errors.district = '请输入区/县';
  else if (district.length > 32) errors.district = '区/县不能超过 32 字';

  const detail = form.detailAddress.trim();
  if (!detail) errors.detailAddress = '请输入详细地址';
  else if (detail.length > 255) errors.detailAddress = '详细地址不能超过 255 字';

  const postal = form.postalCode.trim();
  if (postal.length > 10) errors.postalCode = '邮政编码不能超过 10 位';

  const reason = form.reason.trim();
  if (!reason) errors.reason = '请填写修改原因';
  else if (reason.length > 255) errors.reason = '修改原因不能超过 255 字';

  return errors;
}

/** 待发货订单修改收货地址（仅更新订单地址快照并记录流水）。 */
export function AddressModal({ order, onClose, onUpdated }: AddressModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<AddressForm>(() => ({
    receiverName: order.receiver.name ?? '',
    receiverPhone: order.receiver.phone ?? '',
    province: order.receiver.province ?? '',
    city: order.receiver.city ?? '',
    district: order.receiver.district ?? '',
    detailAddress: order.receiver.address ?? '',
    postalCode: order.receiver.postalCode ?? '',
    reason: '',
  }));
  const [errors, setErrors] = useState<AddressErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const updateField = (field: AddressField, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (submitError) setSubmitError(null);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const nextErrors = validateAddress(form);
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const detail = await apiCall<AdminOrderDetailDto>(
        adminClient.POST('/api/admin/orders/{no}/address', {
          params: { path: { no: order.orderNo } },
          body: {
            receiverName: form.receiverName.trim(),
            receiverPhone: form.receiverPhone.trim(),
            province: form.province.trim(),
            city: form.city.trim(),
            district: form.district.trim(),
            detailAddress: form.detailAddress.trim(),
            postalCode: form.postalCode.trim(),
            reason: form.reason.trim(),
          },
        }),
      );
      onUpdated(detail);
      toast.success('收货地址已修改');
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, '修改收货地址失败，请稍后重试');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="修改收货地址"
      description={`订单号 ${order.orderNo} · 仅待发货订单可修改`}
      size="lg"
      closeOnOverlayClick={!submitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form={FORM_ID} loading={submitting}>
            保存地址
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-4"
      >
        <div className="rounded-xl border border-ink-100 bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-ink-600">
          <span className="font-medium text-ink-700">当前地址：</span>
          {order.receiver.name} {order.receiver.phone} · {order.receiver.province}{' '}
          {order.receiver.city} {order.receiver.district} {order.receiver.address}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="收货人姓名"
            required
            htmlFor="order-address-name"
            error={errors.receiverName}
          >
            <Input
              id="order-address-name"
              value={form.receiverName}
              onChange={(event) => updateField('receiverName', event.target.value)}
              placeholder="请输入收货人姓名"
              maxLength={32}
              invalid={Boolean(errors.receiverName)}
              disabled={submitting}
            />
          </FormField>
          <FormField
            label="收货人手机号"
            required
            htmlFor="order-address-phone"
            error={errors.receiverPhone}
          >
            <Input
              id="order-address-phone"
              value={form.receiverPhone}
              onChange={(event) => updateField('receiverPhone', event.target.value)}
              placeholder="请输入 11 位手机号"
              inputMode="tel"
              maxLength={11}
              invalid={Boolean(errors.receiverPhone)}
              disabled={submitting}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="省份" required htmlFor="order-address-province" error={errors.province}>
            <Input
              id="order-address-province"
              value={form.province}
              onChange={(event) => updateField('province', event.target.value)}
              placeholder="如：上海市"
              maxLength={32}
              invalid={Boolean(errors.province)}
              disabled={submitting}
            />
          </FormField>
          <FormField label="城市" required htmlFor="order-address-city" error={errors.city}>
            <Input
              id="order-address-city"
              value={form.city}
              onChange={(event) => updateField('city', event.target.value)}
              placeholder="如：上海市"
              maxLength={32}
              invalid={Boolean(errors.city)}
              disabled={submitting}
            />
          </FormField>
          <FormField
            label="区/县"
            required
            htmlFor="order-address-district"
            error={errors.district}
          >
            <Input
              id="order-address-district"
              value={form.district}
              onChange={(event) => updateField('district', event.target.value)}
              placeholder="如：浦东新区"
              maxLength={32}
              invalid={Boolean(errors.district)}
              disabled={submitting}
            />
          </FormField>
        </div>

        <FormField
          label="详细地址"
          required
          htmlFor="order-address-detail"
          error={errors.detailAddress}
        >
          <Textarea
            id="order-address-detail"
            rows={2}
            value={form.detailAddress}
            onChange={(event) => updateField('detailAddress', event.target.value)}
            placeholder="请输入街道、门牌号等详细地址"
            maxLength={255}
            invalid={Boolean(errors.detailAddress)}
            disabled={submitting}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            label="邮政编码"
            htmlFor="order-address-postal"
            error={errors.postalCode}
            hint="选填，最多 10 位"
          >
            <Input
              id="order-address-postal"
              value={form.postalCode}
              onChange={(event) => updateField('postalCode', event.target.value)}
              placeholder="如：200120"
              inputMode="numeric"
              maxLength={10}
              invalid={Boolean(errors.postalCode)}
              disabled={submitting}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField
              label="修改原因"
              required
              htmlFor="order-address-reason"
              error={errors.reason}
            >
              <Input
                id="order-address-reason"
                value={form.reason}
                onChange={(event) => updateField('reason', event.target.value)}
                placeholder="请填写修改原因（必填，最多 255 字）"
                maxLength={255}
                invalid={Boolean(errors.reason)}
                disabled={submitting}
              />
            </FormField>
          </div>
        </div>

        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2.5 text-xs leading-5 text-danger-700"
          >
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{submitError}</span>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

export default AddressModal;
