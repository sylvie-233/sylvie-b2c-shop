'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn } from '@sylvie/shared';
import {
  Button,
  Empty,
  FormField,
  Icon,
  Input,
  Modal,
  Radio,
  Skeleton,
  Switch,
  Tag,
  Textarea,
  useToast,
} from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export type AddressDto = ApiSchemas['AddressDto'];
type AddressSaveRequest = ApiSchemas['AddressSaveRequest'];

export interface AddressModalProps {
  open: boolean;
  initialView?: 'list' | 'form';
  selectedId: number | null;
  onClose: () => void;
  onSelect: (address: AddressDto) => void;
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

const PHONE_PATTERN = /^1[3-9]\d{9}$/;
const POSTAL_PATTERN = /^\d{6}$/;

function validateAddressForm(form: AddressFormState): AddressErrors {
  const errors: AddressErrors = {};

  const name = form.receiverName.trim();
  if (!name) errors.receiverName = '请填写收货人姓名';
  else if (name.length > 32) errors.receiverName = '姓名不能超过 32 个字符';

  const phone = form.receiverPhone.trim();
  if (!phone) errors.receiverPhone = '请填写手机号';
  else if (!PHONE_PATTERN.test(phone)) errors.receiverPhone = '请输入正确的 11 位手机号';

  const province = form.province.trim();
  if (!province) errors.province = '请填写省份';
  else if (province.length > 32) errors.province = '省份不能超过 32 个字符';

  const city = form.city.trim();
  if (!city) errors.city = '请填写城市';
  else if (city.length > 32) errors.city = '城市不能超过 32 个字符';

  const district = form.district.trim();
  if (!district) errors.district = '请填写区/县';
  else if (district.length > 32) errors.district = '区/县不能超过 32 个字符';

  const detail = form.detailAddress.trim();
  if (!detail) errors.detailAddress = '请填写详细地址';
  else if (detail.length < 5) errors.detailAddress = '详细地址至少 5 个字符';
  else if (detail.length > 100) errors.detailAddress = '详细地址不能超过 100 个字符';

  const postal = form.postalCode.trim();
  if (postal && !POSTAL_PATTERN.test(postal)) errors.postalCode = '邮政编码为 6 位数字';

  const tag = form.tag.trim();
  if (tag.length > 16) errors.tag = '地址标签不能超过 16 个字符';

  return errors;
}

function formatFullAddress(address: AddressDto): string {
  return `${address.province}${address.city}${address.district}${address.detailAddress}`;
}

function AddressListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="地址加载中">
      {[0, 1].map((item) => (
        <div key={item} className="rounded-xl border border-ink-200 p-3.5">
          <div className="flex items-start gap-3">
            <Skeleton className="h-[18px] w-[18px]" radius="full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AddressModal({
  open,
  initialView = 'list',
  selectedId,
  onClose,
  onSelect,
}: AddressModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [view, setView] = useState<'list' | 'form'>(initialView);
  const [localSelectedId, setLocalSelectedId] = useState<number | null>(selectedId);
  const [editing, setEditing] = useState<AddressDto | null>(null);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<AddressErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const addressesQuery = useQuery({
    queryKey: queryKeys.memberAddresses,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/addresses')),
    enabled: open,
  });
  const addresses = addressesQuery.data ?? [];

  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setLocalSelectedId(selectedId);
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, initialView, selectedId]);

  const updateField = <K extends AddressField>(field: K, value: AddressFormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const startCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, isDefault: addresses.length === 0 });
    setErrors({});
    setFormError(null);
    setView('form');
  };

  const startEdit = (address: AddressDto) => {
    setEditing(address);
    setForm({
      receiverName: address.receiverName,
      receiverPhone: address.receiverPhone,
      province: address.province,
      city: address.city,
      district: address.district,
      detailAddress: address.detailAddress,
      postalCode: address.postalCode ?? '',
      tag: address.tag ?? '',
      isDefault: address.isDefault,
    });
    setErrors({});
    setFormError(null);
    setView('form');
  };

  const handleSave = async () => {
    if (submitting) return;
    const nextErrors = validateAddressForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstError = Object.values(nextErrors)[0];
      if (firstError) toast.warning(firstError);
      return;
    }

    const payload: AddressSaveRequest = {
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

    setSubmitting(true);
    setFormError(null);
    try {
      const saved = editing
        ? await apiCall(
            portalClient.PUT('/api/portal/member/addresses/{id}', {
              params: { path: { id: editing.id } },
              body: payload,
            }),
          )
        : await apiCall(
            portalClient.POST('/api/portal/member/addresses', {
              body: payload,
            }),
          );
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberAddresses });
      toast.success(editing ? '收货地址已更新' : '收货地址已新增');
      onSelect(saved);
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSelection = () => {
    const selected = addresses.find((address) => address.id === localSelectedId);
    if (!selected) {
      toast.warning('请先选择一个收货地址');
      return;
    }
    onSelect(selected);
  };

  const title = view === 'form' ? (editing ? '编辑收货地址' : '新增收货地址') : '选择收货地址';
  const description =
    view === 'form'
      ? '请填写真实有效的收货信息，保存后将自动用于本次订单。'
      : '请选择本次订单的收货地址，也可以新增或编辑已有地址。';

  const footer =
    view === 'form' ? (
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="md"
          disabled={submitting}
          onClick={() => {
            setView('list');
            setEditing(null);
            setErrors({});
            setFormError(null);
          }}
          leftIcon={<Icon name="arrow-left" size={15} />}
        >
          返回列表
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="md" disabled={submitting} onClick={onClose}>
            取消
          </Button>
          <Button size="md" loading={submitting} onClick={() => void handleSave()}>
            {editing ? '保存修改' : '保存并使用'}
          </Button>
        </div>
      </div>
    ) : (
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          size="md"
          onClick={startCreate}
          leftIcon={<Icon name="plus" size={15} />}
        >
          新增地址
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="md" onClick={onClose}>
            取消
          </Button>
          <Button
            size="md"
            disabled={addresses.length === 0 || localSelectedId === null}
            onClick={handleConfirmSelection}
          >
            确定使用
          </Button>
        </div>
      </div>
    );

  return (
    <Modal
      open={open}
      onClose={() => {
        if (submitting) return;
        onClose();
      }}
      title={title}
      description={description}
      size="lg"
      footer={footer}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      bodyClassName="px-6 pt-2 pb-5"
    >
      {view === 'list' ? (
        addressesQuery.isPending ? (
          <AddressListSkeleton />
        ) : addressesQuery.isError ? (
          <div className="rounded-xl border border-danger-200 bg-danger-50/60 p-5 text-center">
            <Icon name="alert-circle" size={24} className="mx-auto text-danger-600" />
            <p className="mt-2 text-sm font-medium text-ink-900">收货地址加载失败</p>
            <p className="mt-1 text-xs text-ink-500">{getErrorMessage(addressesQuery.error)}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              loading={addressesQuery.isFetching}
              onClick={() => void addressesQuery.refetch()}
              leftIcon={<Icon name="refresh" size={14} />}
            >
              重试
            </Button>
          </div>
        ) : addresses.length === 0 ? (
          <Empty
            icon="map-pin"
            size="sm"
            title="还没有收货地址"
            description="新增一个收货地址后即可继续下单。"
            action={
              <Button size="sm" onClick={startCreate} leftIcon={<Icon name="plus" size={14} />}>
                新增收货地址
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5" role="radiogroup" aria-label="收货地址列表">
            {addresses.map((address) => {
              const checked = localSelectedId === address.id;
              return (
                <div
                  key={address.id}
                  className={cn(
                    'rounded-xl border p-3.5 transition-colors',
                    checked
                      ? 'border-brand-400 bg-brand-50/50 ring-1 ring-brand-500/20'
                      : 'border-ink-200 bg-surface hover:border-ink-300',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <Radio
                      name="checkout-address"
                      checked={checked}
                      onChange={() => setLocalSelectedId(address.id)}
                      aria-label={`选择 ${address.receiverName} 的收货地址`}
                      className="mt-0.5"
                    />
                    <button
                      type="button"
                      onClick={() => setLocalSelectedId(address.id)}
                      className="min-w-0 flex-1 text-left focus-visible:outline-none"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink-900">
                          {address.receiverName}
                        </span>
                        <span className="text-sm text-ink-600 tabular-nums">
                          {address.receiverPhone}
                        </span>
                        {address.isDefault ? (
                          <Tag tone="brand" variant="soft" size="sm">
                            默认
                          </Tag>
                        ) : null}
                        {address.tag ? (
                          <Tag tone="neutral" variant="soft" size="sm">
                            {address.tag}
                          </Tag>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-ink-600">
                        {formatFullAddress(address)}
                      </p>
                      {address.postalCode ? (
                        <p className="mt-0.5 text-[11px] text-ink-400">
                          邮编 {address.postalCode}
                        </p>
                      ) : null}
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => startEdit(address)}
                      leftIcon={<Icon name="edit" size={14} />}
                      aria-label={`编辑 ${address.receiverName} 的地址`}
                    >
                      编辑
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="收货人" required error={errors.receiverName} htmlFor="addr-receiver-name">
              <Input
                id="addr-receiver-name"
                value={form.receiverName}
                maxLength={32}
                placeholder="请输入收货人姓名"
                autoComplete="name"
                invalid={Boolean(errors.receiverName)}
                onChange={(event) => updateField('receiverName', event.target.value)}
              />
            </FormField>
            <FormField label="手机号" required error={errors.receiverPhone} htmlFor="addr-receiver-phone">
              <Input
                id="addr-receiver-phone"
                value={form.receiverPhone}
                maxLength={11}
                inputMode="numeric"
                placeholder="11 位手机号"
                autoComplete="tel"
                invalid={Boolean(errors.receiverPhone)}
                onChange={(event) => updateField('receiverPhone', event.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="省份" required error={errors.province} htmlFor="addr-province">
              <Input
                id="addr-province"
                value={form.province}
                maxLength={32}
                placeholder="如：上海市"
                invalid={Boolean(errors.province)}
                onChange={(event) => updateField('province', event.target.value)}
              />
            </FormField>
            <FormField label="城市" required error={errors.city} htmlFor="addr-city">
              <Input
                id="addr-city"
                value={form.city}
                maxLength={32}
                placeholder="如：上海市"
                invalid={Boolean(errors.city)}
                onChange={(event) => updateField('city', event.target.value)}
              />
            </FormField>
            <FormField label="区 / 县" required error={errors.district} htmlFor="addr-district">
              <Input
                id="addr-district"
                value={form.district}
                maxLength={32}
                placeholder="如：浦东新区"
                invalid={Boolean(errors.district)}
                onChange={(event) => updateField('district', event.target.value)}
              />
            </FormField>
          </div>

          <FormField
            label="详细地址"
            required
            error={errors.detailAddress}
            hint="街道、门牌号、小区、楼栋及房间号等，5-100 个字符"
            htmlFor="addr-detail"
          >
            <Textarea
              id="addr-detail"
              value={form.detailAddress}
              maxLength={100}
              rows={3}
              placeholder="请输入详细地址"
              autoComplete="street-address"
              invalid={Boolean(errors.detailAddress)}
              onChange={(event) => updateField('detailAddress', event.target.value)}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="邮政编码" error={errors.postalCode} hint="选填，6 位数字" htmlFor="addr-postal">
              <Input
                id="addr-postal"
                value={form.postalCode}
                maxLength={10}
                inputMode="numeric"
                placeholder="如：200120"
                invalid={Boolean(errors.postalCode)}
                onChange={(event) => updateField('postalCode', event.target.value)}
              />
            </FormField>
            <FormField label="地址标签" error={errors.tag} hint="选填，如：家 / 公司 / 学校" htmlFor="addr-tag">
              <Input
                id="addr-tag"
                value={form.tag}
                maxLength={16}
                placeholder="如：家"
                invalid={Boolean(errors.tag)}
                onChange={(event) => updateField('tag', event.target.value)}
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-ink-200 bg-ink-50/60 px-4 py-3">
            <Switch
              checked={form.isDefault}
              onCheckedChange={(checked) => updateField('isDefault', checked)}
              label="设为默认地址"
              description="下单时优先使用该地址，每条地址仅可设置一个默认。"
              disabled={submitting}
            />
          </div>

          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
            保存地址
          </button>
        </form>
      )}
    </Modal>
  );
}

export default AddressModal;
