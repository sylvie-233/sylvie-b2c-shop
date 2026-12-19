'use client';

import { useState, type FormEvent } from 'react';
import { cn } from '@sylvie/shared';
import { Button, Checkbox, FormField, Input, Modal, useToast } from '@sylvie/ui';
import { getErrorMessage } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { FormErrorBanner } from './ui';

export type AddressSaveRequest = ApiSchemas['AddressSaveRequest'];

export interface AddressDto {
  id: number;
  receiverName: string;
  receiverPhone: string;
  province: string;
  city: string;
  district: string;
  detailAddress: string;
  postalCode: string;
  tag: string;
  isDefault: boolean;
}

interface AddressFormState {
  receiverName: string;
  receiverPhone: string;
  province: string;
  city: string;
  district: string;
  detailAddress: string;
  postalCode: string;
  tag: string;
  isDefault: boolean;
}

type AddressField = keyof AddressFormState;
type AddressErrors = Partial<Record<AddressField, string>>;

const EMPTY_FORM: AddressFormState = {
  receiverName: '',
  receiverPhone: '',
  province: '',
  city: '',
  district: '',
  detailAddress: '',
  postalCode: '',
  tag: '',
  isDefault: false,
};

const TAG_PRESETS = ['家', '公司', '学校'] as const;
const MOBILE_PATTERN = /^1[3-9]\d{9}$/;

function fromAddress(address: AddressDto): AddressFormState {
  return {
    receiverName: address.receiverName,
    receiverPhone: address.receiverPhone,
    province: address.province,
    city: address.city,
    district: address.district,
    detailAddress: address.detailAddress,
    postalCode: address.postalCode ?? '',
    tag: address.tag ?? '',
    isDefault: address.isDefault,
  };
}

function validateAddressForm(form: AddressFormState): AddressErrors {
  const errors: AddressErrors = {};
  const receiverName = form.receiverName.trim();
  if (!receiverName) errors.receiverName = '请输入收货人姓名';
  else if (receiverName.length > 32) errors.receiverName = '收货人姓名不能超过 32 个字符';

  const phone = form.receiverPhone.trim();
  if (!phone) errors.receiverPhone = '请输入收货人手机号';
  else if (!MOBILE_PATTERN.test(phone)) errors.receiverPhone = '请输入正确的 11 位手机号';

  for (const key of ['province', 'city', 'district'] as const) {
    const value = form[key].trim();
    const label = key === 'province' ? '省份' : key === 'city' ? '城市' : '区/县';
    if (!value) errors[key] = `请输入${label}`;
    else if (value.length > 32) errors[key] = `${label}不能超过 32 个字符`;
  }

  const detail = form.detailAddress.trim();
  if (!detail) errors.detailAddress = '请输入详细地址';
  else if (detail.length < 5 || detail.length > 100) {
    errors.detailAddress = '详细地址需为 5-100 个字符';
  }

  const postal = form.postalCode.trim();
  if (postal.length > 10) errors.postalCode = '邮政编码不能超过 10 个字符';

  if (form.tag.trim().length > 16) errors.tag = '地址标签不能超过 16 个字符';

  return errors;
}

function toPayload(form: AddressFormState): AddressSaveRequest {
  return {
    receiverName: form.receiverName.trim(),
    receiverPhone: form.receiverPhone.trim(),
    province: form.province.trim(),
    city: form.city.trim(),
    district: form.district.trim(),
    detailAddress: form.detailAddress.trim(),
    postalCode: form.postalCode.trim(),
    tag: form.tag.trim(),
    isDefault: form.isDefault,
  };
}

export interface AddressFormModalProps {
  open: boolean;
  /** 传入地址为编辑模式，否则为新增 */
  address: AddressDto | null;
  /** 是否为首条地址（新增时提示自动默认） */
  isFirstAddress?: boolean;
  onClose: () => void;
  onSubmit: (payload: AddressSaveRequest) => Promise<void>;
}

export function AddressFormModal({
  open,
  address,
  isFirstAddress = false,
  onClose,
  onSubmit,
}: AddressFormModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<AddressFormState>(() =>
    address ? fromAddress(address) : { ...EMPTY_FORM, isDefault: false },
  );
  const [errors, setErrors] = useState<AddressErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isEdit = Boolean(address);
  const title = isEdit ? '编辑收货地址' : '新增收货地址';

  const updateField = <K extends AddressField>(key: K, value: AddressFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
    setFormError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (submitting) return;
    const nextErrors = validateAddressForm(form);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(toPayload(form));
    } catch (error) {
      const message = getErrorMessage(error);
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
      title={title}
      description="请填写真实有效的收货信息，以便快递准确送达"
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      bodyClassName="px-5 py-5 sm:px-6"
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="address-form" loading={submitting}>
            {isEdit ? '保存修改' : '保存地址'}
          </Button>
        </>
      }
    >
      <form id="address-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormErrorBanner message={formError} />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="收货人"
            required
            error={errors.receiverName}
            htmlFor="address-receiver-name"
          >
            <Input
              id="address-receiver-name"
              type="text"
              autoComplete="name"
              maxLength={32}
              placeholder="请输入收货人姓名"
              value={form.receiverName}
              invalid={Boolean(errors.receiverName)}
              disabled={submitting}
              onChange={(event) => updateField('receiverName', event.target.value)}
            />
          </FormField>

          <FormField
            label="手机号"
            required
            error={errors.receiverPhone}
            htmlFor="address-receiver-phone"
          >
            <Input
              id="address-receiver-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={11}
              placeholder="请输入 11 位手机号"
              value={form.receiverPhone}
              invalid={Boolean(errors.receiverPhone)}
              disabled={submitting}
              onChange={(event) =>
                updateField('receiverPhone', event.target.value.replace(/[^\d]/g, '').slice(0, 11))
              }
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="省份" required error={errors.province} htmlFor="address-province">
            <Input
              id="address-province"
              type="text"
              autoComplete="address-level1"
              maxLength={32}
              placeholder="如：上海市"
              value={form.province}
              invalid={Boolean(errors.province)}
              disabled={submitting}
              onChange={(event) => updateField('province', event.target.value)}
            />
          </FormField>
          <FormField label="城市" required error={errors.city} htmlFor="address-city">
            <Input
              id="address-city"
              type="text"
              autoComplete="address-level2"
              maxLength={32}
              placeholder="如：上海市"
              value={form.city}
              invalid={Boolean(errors.city)}
              disabled={submitting}
              onChange={(event) => updateField('city', event.target.value)}
            />
          </FormField>
          <FormField label="区 / 县" required error={errors.district} htmlFor="address-district">
            <Input
              id="address-district"
              type="text"
              autoComplete="address-level3"
              maxLength={32}
              placeholder="如：浦东新区"
              value={form.district}
              invalid={Boolean(errors.district)}
              disabled={submitting}
              onChange={(event) => updateField('district', event.target.value)}
            />
          </FormField>
        </div>

        <FormField
          label="详细地址"
          required
          error={errors.detailAddress}
          hint="街道、门牌号、小区楼栋等，5-100 个字符"
          htmlFor="address-detail"
        >
          <Input
            id="address-detail"
            type="text"
            autoComplete="street-address"
            maxLength={100}
            placeholder="如：世纪大道 100 号 1 栋 802 室"
            value={form.detailAddress}
            invalid={Boolean(errors.detailAddress)}
            disabled={submitting}
            onChange={(event) => updateField('detailAddress', event.target.value)}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="邮政编码"
            error={errors.postalCode}
            hint="选填，最多 10 个字符"
            htmlFor="address-postal"
          >
            <Input
              id="address-postal"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={10}
              placeholder="如：200120"
              value={form.postalCode}
              invalid={Boolean(errors.postalCode)}
              disabled={submitting}
              onChange={(event) =>
                updateField('postalCode', event.target.value.replace(/[^\d]/g, '').slice(0, 10))
              }
            />
          </FormField>

          <FormField
            label="地址标签"
            error={errors.tag}
            hint="选填，如：家 / 公司 / 学校"
            htmlFor="address-tag"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {TAG_PRESETS.map((preset) => {
                  const active = form.tag.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={submitting}
                      aria-pressed={active}
                      onClick={() => updateField('tag', active ? '' : preset)}
                      className={cn(
                        'inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                        active
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300 hover:text-ink-900',
                      )}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
              <Input
                id="address-tag"
                type="text"
                maxLength={16}
                placeholder="或自定义标签"
                value={form.tag}
                invalid={Boolean(errors.tag)}
                disabled={submitting}
                onChange={(event) => updateField('tag', event.target.value)}
              />
            </div>
          </FormField>
        </div>

        <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 px-3.5 py-3">
          <Checkbox
            checked={form.isDefault}
            disabled={submitting}
            onChange={(event) => updateField('isDefault', event.target.checked)}
            label="设为默认地址"
            description={
              isFirstAddress && !isEdit
                ? '首条收货地址将自动设为默认地址'
                : '下单时将优先使用该地址'
            }
          />
        </div>
      </form>
    </Modal>
  );
}

export default AddressFormModal;
