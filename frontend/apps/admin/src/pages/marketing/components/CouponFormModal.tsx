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
  Switch,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import {
  COUPON_SCOPE_FORM_OPTIONS,
  COUPON_TYPE_FORM_OPTIONS,
  COUPON_VALID_TYPE_OPTIONS,
  ENABLE_STATUS_FORM_OPTIONS,
  FormErrorAlert,
  FormSection,
  discountRateToZhe,
  isPositiveDecimal,
  isoToLocalInput,
  localInputToIso,
  normalizeMoneyInput,
  normalizeNonNegativeInt,
  normalizeOptionalMoneyInput,
  normalizeOptionalNonNegativeInt,
  zheToDiscountRate,
} from './shared';
import { ScopeSelector } from './ScopeSelector';

type CouponAdminDto = components['schemas']['CouponAdminDto'];
type CouponSaveRequest = components['schemas']['CouponSaveRequest'];

type CouponTypeValue = '0' | '1' | '2';
type CouponScopeValue = '0' | '1' | '2';
type CouponValidTypeValue = '0' | '1';
type CouponStatusValue = '0' | '1';

interface CouponFormState {
  name: string;
  type: CouponTypeValue;
  amount: string;
  zhe: string;
  maxDiscountAmount: string;
  minAmount: string;
  scopeType: CouponScopeValue;
  scopeIds: number[];
  validType: CouponValidTypeValue;
  startAt: string;
  endAt: string;
  validDays: string;
  receiveStartAt: string;
  receiveEndAt: string;
  totalCount: string;
  perUserLimit: string;
  isPublic: boolean;
  status: CouponStatusValue;
  description: string;
}

interface CouponErrors {
  name?: string;
  amount?: string;
  zhe?: string;
  maxDiscountAmount?: string;
  minAmount?: string;
  scopeIds?: string;
  startAt?: string;
  endAt?: string;
  validDays?: string;
  receiveStartAt?: string;
  receiveEndAt?: string;
  totalCount?: string;
  perUserLimit?: string;
  description?: string;
}

function toFormState(coupon: CouponAdminDto | null): CouponFormState {
  if (!coupon) {
    return {
      name: '',
      type: '0',
      amount: '',
      zhe: '8.5',
      maxDiscountAmount: '0',
      minAmount: '0',
      scopeType: '0',
      scopeIds: [],
      validType: '1',
      startAt: '',
      endAt: '',
      validDays: '7',
      receiveStartAt: '',
      receiveEndAt: '',
      totalCount: '0',
      perUserLimit: '1',
      isPublic: true,
      status: '1',
      description: '',
    };
  }
  return {
    name: coupon.name,
    type: String(coupon.type) as CouponTypeValue,
    amount: coupon.amount,
    zhe: discountRateToZhe(coupon.discountRate),
    maxDiscountAmount: coupon.maxDiscountAmount,
    minAmount: coupon.minAmount,
    scopeType: String(coupon.scopeType) as CouponScopeValue,
    scopeIds: [...coupon.scopeIds],
    validType: String(coupon.validType) as CouponValidTypeValue,
    startAt: isoToLocalInput(coupon.startAt),
    endAt: isoToLocalInput(coupon.endAt),
    validDays: coupon.validDays > 0 ? String(coupon.validDays) : '7',
    receiveStartAt: isoToLocalInput(coupon.receiveStartAt),
    receiveEndAt: isoToLocalInput(coupon.receiveEndAt),
    totalCount: String(coupon.totalCount),
    perUserLimit: String(coupon.perUserLimit),
    isPublic: coupon.isPublic,
    status: coupon.status === 1 ? '1' : '0',
    description: coupon.description,
  };
}

function validateCouponForm(
  form: CouponFormState,
  editing: CouponAdminDto | null,
): { errors: CouponErrors; payload?: CouponSaveRequest } {
  const errors: CouponErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = '请输入优惠券名称';
  else if (name.length > 64) errors.name = '优惠券名称不能超过 64 个字符';

  const typeNum = Number(form.type) as 0 | 1 | 2;

  let amount = '0.00';
  if (typeNum === 0 || typeNum === 2) {
    const normalized = normalizeMoneyInput(form.amount);
    if (normalized === null || !isPositiveDecimal(normalized)) {
      errors.amount = '请输入大于 0 的面额（最多两位小数）';
    } else {
      amount = normalized;
    }
  }

  let discountRate = '1.000000';
  let maxDiscountAmount = '0.00';
  if (typeNum === 1) {
    const rate = zheToDiscountRate(form.zhe);
    if (rate === null) {
      errors.zhe = '请输入大于 0 且小于 10 的折数，如 8.5 表示 8.5 折';
    } else {
      discountRate = rate;
    }
    const normalizedMax = normalizeOptionalMoneyInput(form.maxDiscountAmount);
    if (normalizedMax === null) {
      errors.maxDiscountAmount = '请输入合法金额（≥0，最多两位小数）';
    } else {
      maxDiscountAmount = normalizedMax;
    }
  }

  const minAmount = normalizeOptionalMoneyInput(form.minAmount);
  if (minAmount === null) {
    errors.minAmount = '请输入合法金额（≥0，最多两位小数）';
  }

  const scopeNum = Number(form.scopeType) as 0 | 1 | 2;
  const scopeIds =
    scopeNum === 0
      ? []
      : Array.from(new Set(form.scopeIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (scopeNum !== 0 && scopeIds.length === 0) {
    errors.scopeIds = scopeNum === 1 ? '请至少选择一个适用类目' : '请至少选择一个适用商品';
  }

  const validTypeNum = Number(form.validType) as 0 | 1;
  let startIso: string | null = null;
  let endIso: string | null = null;
  let validDays = 0;
  if (validTypeNum === 0) {
    startIso = localInputToIso(form.startAt);
    endIso = localInputToIso(form.endAt);
    if (!form.startAt.trim()) errors.startAt = '请选择有效期开始时间';
    else if (!startIso) errors.startAt = '开始时间格式不正确';
    if (!form.endAt.trim()) errors.endAt = '请选择有效期结束时间';
    else if (!endIso) errors.endAt = '结束时间格式不正确';
    if (form.startAt.trim() && form.endAt.trim() && form.startAt >= form.endAt) {
      errors.endAt = '结束时间必须晚于开始时间';
    }
  } else {
    const days = normalizeNonNegativeInt(form.validDays);
    if (days === null || days <= 0) {
      errors.validDays = '请输入大于 0 的整数天数';
    } else {
      validDays = days;
    }
  }

  let receiveStartIso: string | null = null;
  let receiveEndIso: string | null = null;
  if (form.receiveStartAt.trim()) {
    receiveStartIso = localInputToIso(form.receiveStartAt);
    if (!receiveStartIso) errors.receiveStartAt = '领取开始时间格式不正确';
  }
  if (form.receiveEndAt.trim()) {
    receiveEndIso = localInputToIso(form.receiveEndAt);
    if (!receiveEndIso) errors.receiveEndAt = '领取结束时间格式不正确';
  }
  if (
    form.receiveStartAt.trim() &&
    form.receiveEndAt.trim() &&
    form.receiveStartAt >= form.receiveEndAt
  ) {
    errors.receiveEndAt = '领取结束时间必须晚于开始时间';
  }

  const totalCount = normalizeOptionalNonNegativeInt(form.totalCount);
  if (totalCount === null) {
    errors.totalCount = '请输入不小于 0 的整数（0 表示不限）';
  } else if (editing && totalCount > 0 && totalCount < editing.receivedCount) {
    errors.totalCount = `发行总量不能小于已领取数量（${editing.receivedCount}）`;
  }

  const perUserLimit = normalizeNonNegativeInt(form.perUserLimit);
  if (perUserLimit === null || perUserLimit < 1) {
    errors.perUserLimit = '每人限领数量至少为 1';
  }

  const description = form.description.trim();
  if (description.length > 255) errors.description = '使用说明不能超过 255 个字符';

  if (Object.keys(errors).length > 0) return { errors };

  const payload: CouponSaveRequest = {
    name,
    type: typeNum,
    amount,
    discountRate,
    maxDiscountAmount,
    minAmount: minAmount ?? '0.00',
    scopeType: scopeNum,
    scopeIds,
    validType: validTypeNum,
    startAt: validTypeNum === 0 ? startIso : null,
    endAt: validTypeNum === 0 ? endIso : null,
    validDays: validTypeNum === 1 ? validDays : 0,
    receiveStartAt: receiveStartIso,
    receiveEndAt: receiveEndIso,
    totalCount: totalCount ?? 0,
    perUserLimit: perUserLimit ?? 1,
    isPublic: form.isPublic,
    status: Number(form.status) as 0 | 1,
    description,
  };
  return { errors, payload };
}

export interface CouponFormModalProps {
  /** 传入则为编辑，null 为新增 */
  coupon: CouponAdminDto | null;
  onClose: () => void;
}

/** 优惠券新增/编辑弹窗（含类目/商品范围选择、折扣换算与表单校验）。 */
export function CouponFormModal({ coupon, onClose }: CouponFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CouponFormState>(() => toFormState(coupon));
  const [errors, setErrors] = useState<CouponErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof CouponErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof CouponFormState>(key: K, value: CouponFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleTypeChange = (value: string) => {
    const nextType = value as CouponTypeValue;
    setForm((prev) => {
      let zhe = prev.zhe;
      if (nextType === '1' && zheToDiscountRate(zhe) === null) {
        zhe = '8.5';
      }
      return { ...prev, type: nextType, zhe };
    });
    clearError('amount');
    clearError('zhe');
    clearError('maxDiscountAmount');
  };

  const handleScopeTypeChange = (value: string) => {
    const nextScope = value as CouponScopeValue;
    setForm((prev) => ({
      ...prev,
      scopeType: nextScope,
      scopeIds: nextScope === '0' ? [] : prev.scopeIds,
    }));
    clearError('scopeIds');
  };

  const handleValidTypeChange = (value: string) => {
    const nextValid = value as CouponValidTypeValue;
    setForm((prev) => {
      if (nextValid === '0' && !prev.startAt && !prev.endAt) {
        return {
          ...prev,
          validType: nextValid,
          startAt: isoToLocalInput(new Date().toISOString()),
          endAt: isoToLocalInput(new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()),
        };
      }
      return { ...prev, validType: nextValid };
    });
    clearError('startAt');
    clearError('endAt');
    clearError('validDays');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const { errors: nextErrors, payload } = validateCouponForm(form, coupon);
    setErrors(nextErrors);
    if (!payload) {
      setFormError(null);
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      if (coupon) {
        await apiCall(
          adminClient.PUT('/api/admin/coupons/{id}', {
            params: { path: { id: coupon.id } },
            body: payload,
          }),
        );
        toast.success(`优惠券「${payload.name}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/coupons', { body: payload }));
        toast.success(`优惠券「${payload.name}」已创建`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, coupon ? '更新优惠券失败' : '创建优惠券失败');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const isDiscount = form.type === '1';
  const isFixedValidity = form.validType === '0';

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="xl"
      title={coupon ? `编辑优惠券 · ${coupon.couponNo}` : '新增优惠券'}
      description={
        coupon
          ? '修改券面、适用范围、有效期与领取设置；已作废券不可编辑。'
          : '配置券类型、面额/折扣、适用范围与领取规则，保存后即可发放。'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="coupon-form"
            loading={submitting}
            leftIcon={<Icon name={coupon ? 'check' : 'plus'} size={15} />}
          >
            {coupon ? '保存修改' : '创建优惠券'}
          </Button>
        </>
      }
    >
      <form id="coupon-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormSection title="基础信息" description="券名称、类型与启停状态">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="优惠券名称"
              htmlFor="coupon-name"
              required
              error={errors.name}
              className="sm:col-span-2"
            >
              <Input
                id="coupon-name"
                value={form.name}
                maxLength={64}
                invalid={Boolean(errors.name)}
                placeholder="如：双旦焕新季 满 300 减 40"
                onChange={(event) => {
                  update('name', event.target.value);
                  clearError('name');
                }}
              />
            </FormField>

            <FormField label="券类型" htmlFor="coupon-type" required>
              <Select
                id="coupon-type"
                options={COUPON_TYPE_FORM_OPTIONS}
                value={form.type}
                onChange={(event) => handleTypeChange(event.target.value)}
              />
            </FormField>

            <FormField label="状态" htmlFor="coupon-status" required>
              <Select
                id="coupon-status"
                options={ENABLE_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) => update('status', event.target.value as CouponStatusValue)}
              />
            </FormField>

            <FormField
              label="使用说明"
              htmlFor="coupon-description"
              error={errors.description}
              hint="展示在前台券面/领券页，最多 255 字"
              className="sm:col-span-2"
            >
              <Textarea
                id="coupon-description"
                rows={2}
                value={form.description}
                invalid={Boolean(errors.description)}
                placeholder="如：全场通用，满 200 元可用，立减 30 元"
                onChange={(event) => {
                  update('description', event.target.value);
                  clearError('description');
                }}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="优惠内容" description={isDiscount ? '折扣券按订单金额打折，可设封顶' : '满减券/新人券直接减免固定金额'}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {isDiscount ? (
              <>
                <FormField
                  label="折扣（折）"
                  htmlFor="coupon-zhe"
                  required
                  error={errors.zhe}
                  hint={
                    zheToDiscountRate(form.zhe)
                      ? `换算折扣率：${zheToDiscountRate(form.zhe)}（0~1 之间）`
                      : '例如 8.5 表示 8.5 折（折扣率 0.85）'
                  }
                >
                  <Input
                    id="coupon-zhe"
                    value={form.zhe}
                    inputMode="decimal"
                    invalid={Boolean(errors.zhe)}
                    placeholder="8.5"
                    rightSlot={<span className="text-xs text-ink-500">折</span>}
                    onChange={(event) => {
                      update('zhe', event.target.value);
                      clearError('zhe');
                    }}
                  />
                </FormField>
                <FormField
                  label="最高优惠金额"
                  htmlFor="coupon-max-discount"
                  error={errors.maxDiscountAmount}
                  hint="0 或留空表示不封顶"
                >
                  <Input
                    id="coupon-max-discount"
                    value={form.maxDiscountAmount}
                    inputMode="decimal"
                    invalid={Boolean(errors.maxDiscountAmount)}
                    placeholder="0.00"
                    rightSlot={<span className="text-xs text-ink-500">元</span>}
                    onChange={(event) => {
                      update('maxDiscountAmount', event.target.value);
                      clearError('maxDiscountAmount');
                    }}
                  />
                </FormField>
              </>
            ) : (
              <FormField
                label={form.type === '2' ? '新人券面额' : '满减面额'}
                htmlFor="coupon-amount"
                required
                error={errors.amount}
                hint="直减金额，必须大于 0"
              >
                <Input
                  id="coupon-amount"
                  value={form.amount}
                  inputMode="decimal"
                  invalid={Boolean(errors.amount)}
                  placeholder="20.00"
                  rightSlot={<span className="text-xs text-ink-500">元</span>}
                  onChange={(event) => {
                    update('amount', event.target.value);
                    clearError('amount');
                  }}
                />
              </FormField>
            )}

            <FormField
              label="使用门槛"
              htmlFor="coupon-min-amount"
              error={errors.minAmount}
              hint="订单适用金额需满该值；0 或留空表示无门槛"
            >
              <Input
                id="coupon-min-amount"
                value={form.minAmount}
                inputMode="decimal"
                invalid={Boolean(errors.minAmount)}
                placeholder="0.00"
                rightSlot={<span className="text-xs text-ink-500">元</span>}
                onChange={(event) => {
                  update('minAmount', event.target.value);
                  clearError('minAmount');
                }}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection
          title="适用范围"
          description={
            form.scopeType === '0'
              ? '全场商品可用'
              : form.scopeType === '1'
                ? '按类目限定可用商品'
                : '按商品限定可用商品'
          }
        >
          <div className="space-y-3">
            <FormField label="范围类型" htmlFor="coupon-scope-type" required className="max-w-xs">
              <Select
                id="coupon-scope-type"
                options={COUPON_SCOPE_FORM_OPTIONS}
                value={form.scopeType}
                onChange={(event) => handleScopeTypeChange(event.target.value)}
              />
            </FormField>
            <ScopeSelector
              scopeType={Number(form.scopeType) as 0 | 1 | 2}
              value={form.scopeIds}
              onChange={(ids) => {
                update('scopeIds', ids);
                clearError('scopeIds');
              }}
              error={errors.scopeIds}
            />
          </div>
        </FormSection>

        <FormSection title="有效期与领取设置" description="控制券的生效时间、领取时间与发行数量">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="有效期类型" htmlFor="coupon-valid-type" required>
              <Select
                id="coupon-valid-type"
                options={COUPON_VALID_TYPE_OPTIONS}
                value={form.validType}
                onChange={(event) => handleValidTypeChange(event.target.value)}
              />
            </FormField>

            {isFixedValidity ? (
              <>
                <div className="hidden sm:block" aria-hidden="true" />
                <FormField
                  label="生效开始时间"
                  htmlFor="coupon-start-at"
                  required
                  error={errors.startAt}
                >
                  <Input
                    id="coupon-start-at"
                    type="datetime-local"
                    value={form.startAt}
                    invalid={Boolean(errors.startAt)}
                    onChange={(event) => {
                      update('startAt', event.target.value);
                      clearError('startAt');
                      clearError('endAt');
                    }}
                  />
                </FormField>
                <FormField
                  label="生效结束时间"
                  htmlFor="coupon-end-at"
                  required
                  error={errors.endAt}
                >
                  <Input
                    id="coupon-end-at"
                    type="datetime-local"
                    value={form.endAt}
                    invalid={Boolean(errors.endAt)}
                    onChange={(event) => {
                      update('endAt', event.target.value);
                      clearError('endAt');
                    }}
                  />
                </FormField>
              </>
            ) : (
              <FormField
                label="领取后有效天数"
                htmlFor="coupon-valid-days"
                required
                error={errors.validDays}
                hint="从领取时刻起计算，单位：天"
              >
                <Input
                  id="coupon-valid-days"
                  value={form.validDays}
                  inputMode="numeric"
                  invalid={Boolean(errors.validDays)}
                  placeholder="7"
                  rightSlot={<span className="text-xs text-ink-500">天</span>}
                  onChange={(event) => {
                    update('validDays', event.target.value);
                    clearError('validDays');
                  }}
                />
              </FormField>
            )}

            <FormField
              label="领取开始时间"
              htmlFor="coupon-receive-start"
              error={errors.receiveStartAt}
              hint="留空表示立即可以领取"
            >
              <Input
                id="coupon-receive-start"
                type="datetime-local"
                value={form.receiveStartAt}
                invalid={Boolean(errors.receiveStartAt)}
                onChange={(event) => {
                  update('receiveStartAt', event.target.value);
                  clearError('receiveStartAt');
                  clearError('receiveEndAt');
                }}
              />
            </FormField>
            <FormField
              label="领取结束时间"
              htmlFor="coupon-receive-end"
              error={errors.receiveEndAt}
              hint="留空表示不限领取截止时间"
            >
              <Input
                id="coupon-receive-end"
                type="datetime-local"
                value={form.receiveEndAt}
                invalid={Boolean(errors.receiveEndAt)}
                onChange={(event) => {
                  update('receiveEndAt', event.target.value);
                  clearError('receiveEndAt');
                }}
              />
            </FormField>

            <FormField
              label="发行总量"
              htmlFor="coupon-total-count"
              error={errors.totalCount}
              hint={
                coupon
                  ? `已领取 ${coupon.receivedCount} 张；0 表示不限量`
                  : '0 表示不限量'
              }
            >
              <Input
                id="coupon-total-count"
                value={form.totalCount}
                inputMode="numeric"
                invalid={Boolean(errors.totalCount)}
                placeholder="0"
                rightSlot={<span className="text-xs text-ink-500">张</span>}
                onChange={(event) => {
                  update('totalCount', event.target.value);
                  clearError('totalCount');
                }}
              />
            </FormField>
            <FormField
              label="每人限领"
              htmlFor="coupon-per-user-limit"
              required
              error={errors.perUserLimit}
              hint="同一会员最多可领取张数（≥1）"
            >
              <Input
                id="coupon-per-user-limit"
                value={form.perUserLimit}
                inputMode="numeric"
                invalid={Boolean(errors.perUserLimit)}
                placeholder="1"
                rightSlot={<span className="text-xs text-ink-500">张</span>}
                onChange={(event) => {
                  update('perUserLimit', event.target.value);
                  clearError('perUserLimit');
                }}
              />
            </FormField>

            <div className="flex items-center sm:col-span-2">
              <Switch
                checked={form.isPublic}
                onCheckedChange={(checked) => update('isPublic', checked)}
                label="公开可领"
                description="启用后展示在前台领券中心；关闭后仅支持后台定向发放"
              />
            </div>
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}

export default CouponFormModal;
