'use client';

import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import { useEffect, useMemo, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { centsToYuan, cn, formatMoney, yuanToCents } from '@sylvie/shared';
import {
  Button,
  FormField,
  Icon,
  ImageUpload,
  Input,
  Modal,
  QuantityStepper,
  Radio,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { uploadPortalImage } from '@/lib/upload';
import { dictQueryKey, formatSpecs } from './order-utils';

type OrderDetailDto = ApiSchemas['OrderDetailDto'];
type OrderItemDetailDto = ApiSchemas['OrderItemDetailDto'];
type ApplyAfterSaleRequest = ApiSchemas['ApplyAfterSaleRequest'];

export interface AfterSaleApplyModalProps {
  open: boolean;
  order: OrderDetailDto;
  item: OrderItemDetailDto | null;
  onClose: () => void;
}

interface FormErrors {
  type?: string;
  reasonCode?: string;
  quantity?: string;
  applyAmount?: string;
  description?: string;
  images?: string;
}

const AS_APPLY_DAYS = 7;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

const TYPE_OPTIONS: ReadonlyArray<{ value: number; label: string; description: string }> = [
  { value: 0, label: '仅退款', description: '无需退回商品，审核通过后按申请金额退款' },
  { value: 1, label: '退货退款', description: '需寄回商品，商家确认收货后退款' },
  { value: 2, label: '换货', description: '需寄回商品，商家确认后重新发货' },
];

function safeCents(value: string): number {
  try {
    return Math.max(0, yuanToCents(value));
  } catch {
    return 0;
  }
}

/** 根据订单状态与时间计算允许申请的售后类型（与后端 AfterSale 资格口径保持一致）。 */
function getAllowedTypes(order: OrderDetailDto, item: OrderItemDetailDto): number[] {
  const status = order.orderStatus;
  if (status === 0 || status === 4 || status === 5) return [];
  if (item.refundedQty >= item.quantity) return [];

  const types: number[] = [];
  if (status === 1 || status === 2) types.push(0);

  if (status === 2 || status === 3) {
    let expired = false;
    if (status === 3 && order.finishedAt) {
      const finishedMs = new Date(order.finishedAt).getTime();
      if (Number.isFinite(finishedMs) && Date.now() - finishedMs > AS_APPLY_DAYS * 24 * 60 * 60 * 1000) {
        expired = true;
      }
    }
    if (!expired) types.push(1, 2);
  }

  return types;
}

function calcSuggestedAmount(
  item: OrderItemDetailDto,
  quantity: number,
  maxAmountCents: number,
): string {
  try {
    const proportional = new Decimal(item.payAmount)
      .times(quantity)
      .div(item.quantity > 0 ? item.quantity : 1)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const suggestedCents = Math.min(
      safeCents(proportional.toFixed(2)),
      maxAmountCents,
    );
    return centsToYuan(Math.max(0, suggestedCents));
  } catch {
    return centsToYuan(Math.max(0, maxAmountCents));
  }
}

export function AfterSaleApplyModal({ open, order, item, onClose }: AfterSaleApplyModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [afterSaleType, setAfterSaleType] = useState(0);
  const [reasonCode, setReasonCode] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [applyAmount, setApplyAmount] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allowedTypes = useMemo(
    () => (item ? getAllowedTypes(order, item) : []),
    [order, item],
  );
  const maxQty = item ? Math.max(0, item.quantity - item.refundedQty) : 0;
  const maxAmountCents = item
    ? Math.max(0, safeCents(item.payAmount) - safeCents(item.refundedAmount))
    : 0;

  const reasonsQuery = useQuery({
    queryKey: dictQueryKey('after_sale_reason'),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/dicts/{code}', {
          params: { path: { code: 'after_sale_reason' } },
        }),
      ),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const reasons = reasonsQuery.data ?? [];

  useEffect(() => {
    if (!open || !item) return;
    const allowed = getAllowedTypes(order, item);
    const nextMaxCents = Math.max(0, safeCents(item.payAmount) - safeCents(item.refundedAmount));
    const initialType =
      (allowed[0] === 0 || allowed[0] === 1) && nextMaxCents <= 0 && allowed.includes(2)
        ? 2
        : (allowed[0] ?? 0);
    setAfterSaleType(initialType);
    setReasonCode('');
    setQuantity(1);
    setApplyAmount(initialType === 2 ? '0.00' : calcSuggestedAmount(item, 1, nextMaxCents));
    setDescription('');
    setImages([]);
    setErrors({});
    setFormError(null);
    setSubmitting(false);
    // 仅在弹窗打开或订单/商品关键标识变化时重置，避免后台刷新导致表单被清空
  }, [open, item?.id, order.orderNo, order.orderStatus, order.finishedAt]);

  const suggestedAmount = item
    ? calcSuggestedAmount(item, quantity, maxAmountCents)
    : '0.00';

  const clearError = (field: keyof FormErrors) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFormError(null);
  };

  const handleTypeChange = (nextType: number) => {
    setAfterSaleType(nextType);
    clearError('type');
    clearError('applyAmount');
    if (nextType === 2) {
      setApplyAmount('0.00');
    } else if (item) {
      setApplyAmount(calcSuggestedAmount(item, quantity, maxAmountCents));
    }
  };

  const handleQuantityChange = (nextQuantity: number) => {
    const clamped = Math.min(Math.max(1, maxQty || 1), Math.max(1, Math.trunc(nextQuantity)));
    setQuantity(clamped);
    clearError('quantity');
    if (afterSaleType !== 2 && item) {
      setApplyAmount(calcSuggestedAmount(item, clamped, maxAmountCents));
      clearError('applyAmount');
    }
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};
    if (!item) {
      nextErrors.type = '订单商品信息缺失';
      return nextErrors;
    }
    if (allowedTypes.length === 0) {
      nextErrors.type = '当前订单商品暂不支持申请售后';
    } else if (!allowedTypes.includes(afterSaleType)) {
      nextErrors.type = '请选择售后类型';
    }
    if (!reasonCode) nextErrors.reasonCode = '请选择售后原因';
    if (quantity < 1 || quantity > maxQty) {
      nextErrors.quantity = `申请数量需在 1-${Math.max(0, maxQty)} 之间`;
    }
    if (description.trim().length > 500) nextErrors.description = '问题描述不能超过 500 字';
    if (images.length > 5) nextErrors.images = '凭证图片最多 5 张';

    if (afterSaleType !== 2) {
      const raw = applyAmount.trim();
      if (!raw) {
        nextErrors.applyAmount = '请填写申请退款金额';
      } else if (!AMOUNT_PATTERN.test(raw)) {
        nextErrors.applyAmount = '请输入正确的金额（最多两位小数）';
      } else if (maxAmountCents <= 0) {
        nextErrors.applyAmount = '该商品已无可退金额，无法申请退款';
      } else {
        const cents = yuanToCents(raw);
        if (cents <= 0) {
          nextErrors.applyAmount = '申请退款金额必须大于 0';
        } else if (cents > maxAmountCents) {
          nextErrors.applyAmount = `申请退款金额不能超过 ${formatMoney(centsToYuan(maxAmountCents))}`;
        }
      }
    }
    return nextErrors;
  };

  const handleSubmit = async () => {
    if (submitting || !item) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    const firstError =
      nextErrors.type ??
      nextErrors.reasonCode ??
      nextErrors.quantity ??
      nextErrors.applyAmount ??
      nextErrors.description ??
      nextErrors.images;
    if (firstError) {
      setFormError(firstError);
      toast.warning(firstError);
      return;
    }

    const selectedReason = reasons.find((reason) => reason.value === reasonCode);
    const body: ApplyAfterSaleRequest = {
      orderNo: order.orderNo,
      orderItemId: item.id,
      type: afterSaleType,
      reasonCode,
      reasonText: selectedReason?.label ?? reasonCode,
      description: description.trim() || null,
      images: images.length > 0 ? images : null,
      quantity,
      applyAmount:
        afterSaleType === 2 ? '0.00' : centsToYuan(yuanToCents(applyAmount.trim())),
    };

    setSubmitting(true);
    setFormError(null);
    try {
      const detail = await apiCall(
        portalClient.POST('/api/portal/after-sales', {
          body,
        }),
      );
      toast.success('售后申请已提交，请等待商家审核');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['after-sales'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.order(order.orderNo) }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: ['order-counts'] }),
      ]);
      onClose();
      router.push(`/after-sales/${encodeURIComponent(detail.afterSaleNo)}`);
    } catch (err) {
      const message = getErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const specText = item ? formatSpecs(item.specValues) || item.skuName : '';
  const noEligibility = Boolean(item) && allowedTypes.length === 0;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="申请售后"
      description={`订单号：${order.orderNo}`}
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button variant="outline" size="md" disabled={submitting} onClick={handleClose}>
            取消
          </Button>
          <Button
            size="md"
            loading={submitting}
            disabled={!item || noEligibility || submitting}
            onClick={() => void handleSubmit()}
          >
            提交申请
          </Button>
        </div>
      }
    >
      {!item ? (
        <p className="py-6 text-center text-sm text-ink-500">订单商品信息不存在，请刷新后重试。</p>
      ) : (
        <div className="space-y-5">
          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <span className="break-words">{formError}</span>
            </div>
          ) : null}

          <div className="flex gap-3 rounded-xl border border-ink-200/80 bg-ink-50/60 p-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-100">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.productName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-ink-300">
                  <Icon name="package" size={24} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900">
                {item.productName}
              </p>
              {specText ? <p className="mt-1 text-xs text-ink-500">{specText}</p> : null}
              <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-500">
                <span>购买数量：{item.quantity} 件</span>
                <span>实付：{formatMoney(item.payAmount)}</span>
                {item.refundedQty > 0 ? (
                  <span className="text-warning-600">
                    已退 {item.refundedQty} 件 / {formatMoney(item.refundedAmount)}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          {noEligibility ? (
            <div className="flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-sm leading-6 text-warning-700">
              <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
              <span>
                当前商品暂不支持申请售后：可能订单状态不符合、已全额退款或已超过申请时效。
              </span>
            </div>
          ) : (
            <>
              <FormField label="售后类型" required error={errors.type}>
                <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="售后类型">
                  {TYPE_OPTIONS.filter((option) => allowedTypes.includes(option.value)).map(
                    (option) => {
                      const checked = afterSaleType === option.value;
                      return (
                        <Radio
                          key={option.value}
                          name="after-sale-type"
                          checked={checked}
                          onChange={() => handleTypeChange(option.value)}
                          className={cn(
                            'flex w-full rounded-xl border p-3 transition-colors',
                            checked
                              ? 'border-brand-400 bg-brand-50/40 ring-1 ring-brand-500/20'
                              : 'border-ink-200 bg-surface hover:border-ink-300',
                          )}
                          label={
                            <span className="text-sm font-semibold text-ink-900">
                              {option.label}
                            </span>
                          }
                          description={option.description}
                        />
                      );
                    },
                  )}
                </div>
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="售后原因"
                  required
                  error={errors.reasonCode}
                  htmlFor="after-sale-reason"
                >
                  {reasonsQuery.isPending ? (
                    <Skeleton className="h-10 w-full" radius="lg" />
                  ) : reasonsQuery.isError ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700">
                      <span>售后原因加载失败</span>
                      <button
                        type="button"
                        onClick={() => void reasonsQuery.refetch()}
                        className="font-semibold underline underline-offset-2"
                      >
                        重试
                      </button>
                    </div>
                  ) : (
                    <Select
                      id="after-sale-reason"
                      value={reasonCode}
                      placeholder="请选择售后原因"
                      options={reasons.map((reason) => ({
                        label: reason.label,
                        value: reason.value,
                      }))}
                      invalid={Boolean(errors.reasonCode)}
                      onChange={(event) => {
                        setReasonCode(event.target.value);
                        clearError('reasonCode');
                      }}
                    />
                  )}
                </FormField>

                <FormField label="申请数量" required error={errors.quantity} hint={`最多可申请 ${maxQty} 件`}>
                  <div className="flex h-10 items-center">
                    <QuantityStepper
                      value={quantity}
                      min={1}
                      max={Math.max(1, maxQty)}
                      size="md"
                      disabled={maxQty <= 0}
                      onChange={handleQuantityChange}
                      inputLabel="申请售后数量"
                    />
                    {maxQty <= 0 ? (
                      <span className="ml-2 text-xs text-danger-600">该商品已全部退款</span>
                    ) : null}
                  </div>
                </FormField>
              </div>

              {afterSaleType !== 2 ? (
                <FormField
                  label="申请退款金额"
                  required
                  error={errors.applyAmount}
                  hint={`可退金额上限 ${formatMoney(centsToYuan(maxAmountCents))}，按实付比例建议 ${formatMoney(suggestedAmount)}`}
                  htmlFor="after-sale-amount"
                >
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-[12rem] flex-1">
                      <Input
                        id="after-sale-amount"
                        value={applyAmount}
                        inputMode="decimal"
                        placeholder="请输入退款金额（元）"
                        invalid={Boolean(errors.applyAmount)}
                        onChange={(event) => {
                          setApplyAmount(event.target.value);
                          clearError('applyAmount');
                        }}
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="md"
                      onClick={() => {
                        setApplyAmount(suggestedAmount);
                        clearError('applyAmount');
                      }}
                    >
                      使用建议金额
                    </Button>
                  </div>
                </FormField>
              ) : (
                <div className="rounded-xl bg-info-50 px-3.5 py-2.5 text-xs leading-5 text-info-700">
                  换货无需填写退款金额，审核通过后请寄回商品，商家将为您重新发货。
                </div>
              )}

              <FormField
                label="问题描述"
                hint={`选填，请描述商品问题或诉求（最多 500 字，${description.length}/500）`}
                error={errors.description}
                htmlFor="after-sale-description"
              >
                <Textarea
                  id="after-sale-description"
                  value={description}
                  maxLength={500}
                  rows={3}
                  placeholder="请描述具体情况，便于商家快速审核"
                  invalid={Boolean(errors.description)}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    clearError('description');
                  }}
                />
              </FormField>

              <FormField
                label="凭证图片"
                hint="选填，最多上传 5 张图片，单张不超过 5MB"
                error={errors.images}
              >
                <ImageUpload
                  value={images}
                  onChange={(next) => {
                    setImages(next);
                    clearError('images');
                  }}
                  upload={(file) => uploadPortalImage(file, 'aftersale')}
                  max={5}
                  onError={(uploadError) => toast.error(getErrorMessage(uploadError))}
                  tip="支持 JPG/PNG/WebP，单张不超过 5MB"
                />
              </FormField>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

export default AfterSaleApplyModal;
