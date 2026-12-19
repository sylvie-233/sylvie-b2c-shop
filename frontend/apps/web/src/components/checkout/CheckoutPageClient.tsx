'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiCall } from '@sylvie/api-client';
import { cn, formatDate, formatMoney, yuanToCents } from '@sylvie/shared';
import { getCouponTypeMeta } from '@sylvie/shared';
import {
  Button,
  FormField,
  Icon,
  Input,
  PriceText,
  Radio,
  Skeleton,
  Spinner,
  Switch,
  Tag,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { trackOrderEvent } from '@/lib/traffic';
import { queryKeys } from '@/lib/query-keys';
import { formatSpecValues } from '@/stores/guest-cart';
import { AddressModal, type AddressDto } from './AddressModal';
import { CheckoutPriceSummary } from './CheckoutPriceSummary';

type PreviewRequest = ApiSchemas['PreviewRequest'];
type PreviewItem = ApiSchemas['PreviewItem'];
type CouponOption = ApiSchemas['CouponOption'];
type CreateOrderRequest = ApiSchemas['CreateOrderRequest'];
type CartView = ApiSchemas['CartView'];

const CART_EMPTY_CODE = 40010;
const PREVIEW_QUERY_ROOT = 'checkout-preview';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type InvoiceType = 0 | 1 | 2;

interface InvoiceErrors {
  title?: string;
  taxNo?: string;
  email?: string;
}

function validateInvoice(
  type: InvoiceType,
  title: string,
  taxNo: string,
  email: string,
): InvoiceErrors {
  if (type === 0) return {};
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

function formatFullAddress(address: AddressDto): string {
  return `${address.province}${address.city}${address.district}${address.detailAddress}`;
}

function formatDiscountRate(rate: string): string {
  try {
    const numeric = new Decimal(rate);
    if (!numeric.isFinite() || numeric.lte(0) || numeric.gte(1)) return '';
    return `${numeric.times(10).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1).replace(/\.0$/, '')} 折`;
  } catch {
    return '';
  }
}

function formatDeductRate(rate: string): string {
  try {
    const numeric = new Decimal(rate);
    if (!numeric.isFinite() || numeric.lte(0)) return '';
    return `${numeric.times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0)}%`;
  } catch {
    return '';
  }
}

function formatCouponCondition(coupon: CouponOption): string {
  const parts: string[] = [];
  if (coupon.couponType === 1) {
    const rateText = formatDiscountRate(coupon.discountRate);
    if (rateText) parts.push(rateText);
  }
  let minCents = 0;
  try {
    minCents = Math.max(0, yuanToCents(coupon.minAmount));
  } catch {
    minCents = 0;
  }
  if (minCents > 0) parts.push(`满 ${formatMoney(coupon.minAmount)} 可用`);
  else parts.push('无门槛');
  if (coupon.validEndAt) parts.push(`${formatDate(coupon.validEndAt)} 到期`);
  return parts.join(' · ');
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function CheckoutHeader({ isBuyNow }: { isBuyNow: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <nav aria-label="面包屑" className="mb-1 flex items-center gap-1 text-xs text-ink-400">
          <Link href="/" className="transition-colors hover:text-brand-600">
            首页
          </Link>
          <Icon name="chevron-right" size={12} />
          <Link
            href={isBuyNow ? '/search' : '/cart'}
            className="transition-colors hover:text-brand-600"
          >
            {isBuyNow ? '全部商品' : '购物车'}
          </Link>
          <Icon name="chevron-right" size={12} />
          <span className="text-ink-600">确认订单</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">确认订单</h1>
        <p className="mt-1 text-sm text-ink-500">
          {isBuyNow ? '立即购买商品，请核对收货信息与优惠后提交订单。' : '请核对商品、收货地址与优惠信息，确认无误后提交订单。'}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <ol className="hidden items-center gap-1.5 text-xs sm:flex" aria-label="下单流程">
          <li className="inline-flex items-center gap-1.5 font-semibold text-brand-600">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[11px] text-white">
              1
            </span>
            确认订单
          </li>
          <Icon name="chevron-right" size={13} className="text-ink-300" />
          <li className="inline-flex items-center gap-1.5 text-ink-400">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink-100 text-[11px] text-ink-500">
              2
            </span>
            支付订单
          </li>
          <Icon name="chevron-right" size={13} className="text-ink-300" />
          <li className="inline-flex items-center gap-1.5 text-ink-400">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink-100 text-[11px] text-ink-500">
              3
            </span>
            完成
          </li>
        </ol>
        <Link
          href={isBuyNow ? '/search' : '/cart'}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          <Icon name="arrow-left" size={15} />
          {isBuyNow ? '继续逛逛' : '返回购物车'}
        </Link>
      </div>
    </div>
  );
}

export function CheckoutSkeleton() {
  return (
    <div
      className="shop-container py-6 md:py-8"
      role="status"
      aria-live="polite"
      aria-label="确认订单加载中"
    >
      <Skeleton className="h-7 w-32" />
      <Skeleton className="mt-2.5 h-4 w-64" />
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-20 w-full" radius="xl" />
          </div>
          <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
            <Skeleton className="h-4 w-24" />
            {[0, 1].map((item) => (
              <div key={item} className="mt-4 flex gap-3">
                <Skeleton className="h-16 w-16 shrink-0" radius="xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-2/5" />
                  <Skeleton className="h-5 w-24" />
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-16 w-full" radius="xl" />
            <Skeleton className="mt-3 h-16 w-full" radius="xl" />
          </div>
        </div>
        <div className="hidden lg:block">
          <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-card">
            <Skeleton className="h-5 w-24" />
            <div className="mt-4 space-y-3">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex justify-between gap-4">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
            <Skeleton className="mt-6 h-12 w-full" radius="xl" />
          </div>
        </div>
      </div>
      <span className="sr-only">正在加载结算信息…</span>
    </div>
  );
}

function CheckoutEmptyState({
  isBuyNow,
  title,
  description,
}: {
  isBuyNow: boolean;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
      <EmptyBlock
        icon="receipt"
        title={title}
        description={description}
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isBuyNow ? (
              <Link
                href="/cart"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                返回购物车
              </Link>
            ) : null}
            <Link
              href="/search"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              去逛逛
              <Icon name="arrow-right" size={15} />
            </Link>
          </div>
        }
      />
    </div>
  );
}

export function CheckoutPageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const searchParams = useSearchParams();

  const skuIdRaw = searchParams.get('skuId');
  const skuIdValid = skuIdRaw !== null && /^\d+$/.test(skuIdRaw) && Number(skuIdRaw) > 0;
  const hasInvalidSkuParam = skuIdRaw !== null && !skuIdValid;
  const isBuyNow = skuIdValid;
  const buyNowSkuId = skuIdValid ? Number(skuIdRaw) : null;
  const qtyRaw = searchParams.get('quantity');
  const parsedQty = qtyRaw !== null && /^\d+$/.test(qtyRaw) ? Number(qtyRaw) : 1;
  const buyNowQuantity = Number.isFinite(parsedQty) ? Math.min(99, Math.max(1, parsedQty)) : 1;

  const [cartItemIds, setCartItemIds] = useState<number[] | null>(null);
  const cartQuery = useQuery({
    queryKey: queryKeys.cart,
    queryFn: () => apiCall(portalClient.GET('/api/portal/cart')),
    enabled: !isBuyNow && !hasInvalidSkuParam,
  });

  useEffect(() => {
    if (isBuyNow || hasInvalidSkuParam || cartItemIds !== null || !cartQuery.data) return;
    const ids = (cartQuery.data as CartView).items
      .filter((item) => item.valid && item.selected)
      .map((item) => item.id);
    setCartItemIds(ids);
  }, [isBuyNow, hasInvalidSkuParam, cartItemIds, cartQuery.data]);

  const [addressId, setAddressId] = useState<number | null>(null);
  const [couponRecordId, setCouponRecordId] = useState<number | null>(null);
  const [usePoints, setUsePoints] = useState(false);
  const seededRef = useRef(false);

  const [remark, setRemark] = useState('');
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(0);
  const [invoiceTitle, setInvoiceTitle] = useState('');
  const [invoiceTaxNo, setInvoiceTaxNo] = useState('');
  const [invoiceEmail, setInvoiceEmail] = useState('');
  const [invoiceTouched, setInvoiceTouched] = useState(false);

  const [showUnavailableCoupons, setShowUnavailableCoupons] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressModalView, setAddressModalView] = useState<'list' | 'form'>('list');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const cartSelectionKey = (cartItemIds ?? []).join(',');
  const previewKey = useMemo(
    () =>
      [
        PREVIEW_QUERY_ROOT,
        isBuyNow ? `sku:${buyNowSkuId ?? 0}:${buyNowQuantity}` : `cart:${cartSelectionKey}`,
        addressId === null ? 'address:auto' : `address:${addressId}`,
        couponRecordId === null ? 'coupon:auto' : `coupon:${couponRecordId}`,
        usePoints ? 'points:1' : 'points:0',
      ] as const,
    [isBuyNow, buyNowSkuId, buyNowQuantity, cartSelectionKey, addressId, couponRecordId, usePoints],
  );

  const hasCartItemsToCheckout =
    isBuyNow || (cartItemIds !== null && cartItemIds.length > 0);
  const previewEnabled = !hasInvalidSkuParam && hasCartItemsToCheckout;

  const previewQuery = useQuery({
    queryKey: previewKey,
    queryFn: () => {
      const body: PreviewRequest = { usePoints };
      if (isBuyNow && buyNowSkuId) {
        body.items = [{ skuId: buyNowSkuId, quantity: buyNowQuantity }];
      } else {
        body.cartItemIds = cartItemIds ?? [];
      }
      if (addressId !== null) body.addressId = addressId;
      if (couponRecordId !== null) body.couponRecordId = couponRecordId;
      return apiCall(portalClient.POST('/api/portal/checkout/preview', { body }));
    },
    enabled: previewEnabled,
    placeholderData: (previousData) => previousData,
    staleTime: 0,
  });

  const preview = previewQuery.data;

  useEffect(() => {
    if (!previewQuery.isSuccess || !previewQuery.data || seededRef.current) return;
    seededRef.current = true;
    const data = previewQuery.data;
    setAddressId((prev) => (prev === null ? (data.addressId ?? null) : prev));
    setCouponRecordId((prev) => (prev === null ? (data.selectedCouponRecordId ?? 0) : prev));
  }, [previewQuery.isSuccess, previewQuery.data]);

  const activeAddress = useMemo<AddressDto | null>(() => {
    if (!preview) return null;
    if (addressId !== null) {
      const matched = preview.addresses.find((address) => address.id === addressId);
      if (matched) return matched;
    }
    if (preview.addressId !== null && preview.addressId !== undefined) {
      return preview.addresses.find((address) => address.id === preview.addressId) ?? null;
    }
    return null;
  }, [preview, addressId]);

  const effectiveCouponId = couponRecordId ?? preview?.selectedCouponRecordId ?? 0;
  const applicableCoupons = (preview?.coupons ?? []).filter((coupon) => coupon.applicable);
  const unavailableCoupons = (preview?.coupons ?? []).filter((coupon) => !coupon.applicable);
  const selectedCouponOption = preview?.coupons.find(
    (coupon) => coupon.recordId === effectiveCouponId,
  );
  const selectedCouponUnavailable = Boolean(
    effectiveCouponId > 0 && selectedCouponOption && !selectedCouponOption.applicable,
  );

  const hasInvalidItem = Boolean(preview?.items.some((item) => !item.valid));
  const itemsTotalQuantity = preview
    ? preview.items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0)
    : 0;

  const invoiceErrors = validateInvoice(invoiceType, invoiceTitle, invoiceTaxNo, invoiceEmail);
  const showInvoiceErrors = invoiceTouched && invoiceType !== 0;

  const previewErrorCode =
    previewQuery.error instanceof ApiError ? previewQuery.error.code : null;
  const isCartEmptyError = previewErrorCode === CART_EMPTY_CODE;

  const points = preview?.points;
  const pointsUsable = Boolean(points && points.maxDeductPoints > 0 && points.balance > 0);
  const deductRateText = points ? formatDeductRate(points.deductRate) : '';

  const submitDisabledReason = !preview
    ? '订单信息尚未加载完成'
    : !activeAddress
      ? '请先添加收货地址'
      : hasInvalidItem
        ? '存在不可购买的商品，请调整后再提交'
        : selectedCouponUnavailable
          ? `所选优惠券不可用：${selectedCouponOption?.reason || '请重新选择'}`
          : preview.items.length === 0
            ? '没有可结算的商品'
            : null;

  const canSubmit = Boolean(preview) && !submitDisabledReason;

  const openAddressModal = (view: 'list' | 'form') => {
    setAddressModalView(view);
    setAddressModalOpen(true);
  };

  const handleAddressSelect = (address: AddressDto) => {
    seededRef.current = true;
    setAddressId(address.id);
    setAddressModalOpen(false);
    setSubmitError(null);
    void queryClient.invalidateQueries({ queryKey: [PREVIEW_QUERY_ROOT] });
  };

  const handleCouponChange = (recordId: number) => {
    seededRef.current = true;
    setCouponRecordId(recordId);
    setSubmitError(null);
  };

  const handlePointsToggle = (checked: boolean) => {
    seededRef.current = true;
    setUsePoints(checked);
    setSubmitError(null);
  };

  const validateBeforeSubmit = (): string | null => {
    if (!preview) return '订单信息尚未加载完成，请稍后重试';
    if (!activeAddress) return '请先选择或新增收货地址';
    if (preview.items.length === 0) return '没有可结算的商品';
    const invalidItem = preview.items.find((item) => !item.valid);
    if (invalidItem) {
      return `商品「${invalidItem.productName || '未知商品'}」当前不可购买：${invalidItem.invalidReason || '请返回购物车调整'}`;
    }
    if (selectedCouponUnavailable) {
      return `所选优惠券不可用：${selectedCouponOption?.reason || '请重新选择优惠券'}`;
    }
    if (remark.trim().length > 200) return '买家备注不能超过 200 字';
    if (invoiceType !== 0) {
      const errors = validateInvoice(invoiceType, invoiceTitle, invoiceTaxNo, invoiceEmail);
      const firstError = errors.title ?? errors.taxNo ?? errors.email;
      if (firstError) {
        setInvoiceTouched(true);
        return firstError;
      }
    }
    return null;
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!preview) return;
    if (previewQuery.isFetching) {
      toast.info('正在更新订单金额，请稍候再提交');
      return;
    }

    const validationMessage = validateBeforeSubmit();
    if (validationMessage || !activeAddress) {
      const message = validationMessage ?? '请先选择收货地址';
      setSubmitError(message);
      toast.warning(message);
      if (!activeAddress) openAddressModal(preview.addresses.length === 0 ? 'form' : 'list');
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const body: CreateOrderRequest = {
        addressId: activeAddress.id,
        couponRecordId: effectiveCouponId,
        usePoints,
        pointsToUse: usePoints ? preview.pointsUsed : 0,
        remark: remark.trim(),
        source: typeof window !== 'undefined' && window.innerWidth < 768 ? 1 : 0,
      };
      if (isBuyNow && buyNowSkuId) {
        body.items = [{ skuId: buyNowSkuId, quantity: buyNowQuantity }];
      } else {
        body.cartItemIds = cartItemIds ?? [];
      }
      if (invoiceType !== 0) {
        body.invoice = {
          type: invoiceType,
          title: invoiceTitle.trim(),
          taxNo: invoiceType === 2 ? invoiceTaxNo.trim() : undefined,
          email: invoiceEmail.trim(),
        };
      }

      const result = await apiCall(
        portalClient.POST('/api/portal/orders', {
          params: { header: { 'Idempotency-Key': idempotencyKeyRef.current } },
          body,
        }),
      );
      idempotencyKeyRef.current = null;

      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cartCount });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['order-counts'] });

      trackOrderEvent(2, result.orderNo);
      toast.success(result.idempotent ? '订单已提交，正在前往收银台' : '订单提交成功，请尽快完成支付');
      router.replace(`/pay/${encodeURIComponent(result.orderNo)}`);
    } catch (error) {
      const message = getErrorMessage(error);
      setSubmitError(message);
      toast.error(message);
      await previewQuery.refetch().catch(() => undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const header = <CheckoutHeader isBuyNow={isBuyNow} />;

  if (hasInvalidSkuParam) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {header}
        <div className="mt-6">
          <CheckoutEmptyState
            isBuyNow
            title="商品参数不正确"
            description="未能识别要购买的商品，请返回商品详情页重新选择规格。"
          />
        </div>
      </div>
    );
  }

  if (!isBuyNow && cartItemIds === null) {
    if (cartQuery.isError && !cartQuery.data) {
      return (
        <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
          {header}
          <div className="mt-6 rounded-2xl border border-danger-200 bg-danger-50/60 p-8 text-center">
            <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs">
              <Icon name="alert-circle" size={26} />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-ink-900">购物车信息加载失败</h2>
            <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(cartQuery.error)}</p>
            <Button
              className="mt-5"
              onClick={() => void cartQuery.refetch()}
              loading={cartQuery.isFetching}
              leftIcon={<Icon name="refresh" size={15} />}
            >
              重新加载
            </Button>
          </div>
        </div>
      );
    }
    return <CheckoutSkeleton />;
  }

  if (!isBuyNow && cartItemIds !== null && cartItemIds.length === 0) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {header}
        <div className="mt-6">
          <CheckoutEmptyState
            isBuyNow={false}
            title="没有选择要结算的商品"
            description="请返回购物车勾选有效商品后再结算；已失效商品不会参与结算。"
          />
        </div>
      </div>
    );
  }

  if (previewQuery.isError) {
    if (isCartEmptyError) {
      return (
        <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
          {header}
          <div className="mt-6">
            <CheckoutEmptyState
              isBuyNow={isBuyNow}
              title="暂无可结算的商品"
              description={
                isBuyNow
                  ? '商品可能已失效或暂不可购买，请返回商品页重新选择。'
                  : '购物车中没有可结算的有效商品，请返回购物车重新选择。'
              }
            />
          </div>
        </div>
      );
    }
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {header}
        <div className="mt-6 rounded-2xl border border-danger-200 bg-danger-50/60 p-8 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs">
            <Icon name="alert-circle" size={26} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink-900">结算信息加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(previewQuery.error)}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button
              onClick={() => void previewQuery.refetch()}
              loading={previewQuery.isFetching}
              leftIcon={<Icon name="refresh" size={15} />}
            >
              重新加载
            </Button>
            <Link
              href={isBuyNow ? '/search' : '/cart'}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              {isBuyNow ? '继续逛逛' : '返回购物车'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!preview) {
    return <CheckoutSkeleton />;
  }

  if (preview.items.length === 0) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {header}
        <div className="mt-6">
          <CheckoutEmptyState
            isBuyNow={isBuyNow}
            title="暂无可结算的商品"
            description="没有找到可结算的商品，请返回重新选择。"
          />
        </div>
      </div>
    );
  }

  const isFetching = previewQuery.isFetching;
  const disabledReason = submitDisabledReason;

  const submitButton = (
    <Button
      size="lg"
      loading={submitting}
      disabled={!canSubmit || isFetching || submitting}
      onClick={() => void handleSubmit()}
      rightIcon={!submitting ? <Icon name="arrow-right" size={16} /> : undefined}
    >
      提交订单
    </Button>
  );

  return (
    <div className="shop-container py-5 pb-44 md:py-8 lg:pb-12">
      {header}

      {submitError ? (
        <div
          role="alert"
          className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
        >
          <div className="flex min-w-0 items-start gap-2">
            <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
            <span className="break-words">下单失败：{submitError}</span>
          </div>
          <button
            type="button"
            aria-label="关闭错误提示"
            onClick={() => setSubmitError(null)}
            className="shrink-0 rounded-md p-0.5 text-danger-600 transition-colors hover:bg-danger-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-500/40"
          >
            <Icon name="x" size={15} />
          </button>
        </div>
      ) : null}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* 收货地址 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="map-pin" size={17} className="text-brand-500" />
                收货地址
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openAddressModal(activeAddress ? 'list' : 'form')}
                leftIcon={<Icon name={activeAddress ? 'edit' : 'plus'} size={14} />}
              >
                {activeAddress ? '更换地址' : '新增地址'}
              </Button>
            </div>

            {activeAddress ? (
              <div className="mt-3 rounded-xl border border-brand-100 bg-brand-50/40 px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink-900">
                    {activeAddress.receiverName}
                  </span>
                  <span className="text-sm text-ink-600 tabular-nums">
                    {activeAddress.receiverPhone}
                  </span>
                  {activeAddress.isDefault ? (
                    <Tag tone="brand" variant="soft" size="sm">
                      默认
                    </Tag>
                  ) : null}
                  {activeAddress.tag ? (
                    <Tag tone="neutral" variant="soft" size="sm">
                      {activeAddress.tag}
                    </Tag>
                  ) : null}
                </div>
                <p className="mt-1.5 text-sm leading-6 text-ink-700">
                  {formatFullAddress(activeAddress)}
                </p>
                {activeAddress.postalCode ? (
                  <p className="mt-0.5 text-xs text-ink-400">邮编 {activeAddress.postalCode}</p>
                ) : null}
              </div>
            ) : (
              <div className="mt-3 flex flex-col items-start gap-3 rounded-xl border border-dashed border-warning-200 bg-warning-50/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <Icon name="map-pin" size={18} className="mt-0.5 shrink-0 text-warning-600" />
                  <div>
                    <p className="text-sm font-medium text-ink-900">还没有收货地址</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-500">
                      请先新增收货地址，添加后即可计算运费并提交订单。
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => openAddressModal('form')}
                  leftIcon={<Icon name="plus" size={14} />}
                >
                  新增收货地址
                </Button>
              </div>
            )}
          </section>

          {/* 商品清单 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="package" size={17} className="text-brand-500" />
                商品清单
                <span className="text-xs font-normal text-ink-500">共 {itemsTotalQuantity} 件</span>
              </h2>
              {isFetching ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-400" role="status">
                  <Spinner size="xs" className="text-brand-500" />
                  正在更新
                </span>
              ) : null}
            </div>

            {hasInvalidItem ? (
              <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs leading-5 text-danger-700">
                <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
                部分商品当前不可购买，请返回购物车调整后再提交订单。
              </p>
            ) : null}

            <ul className="mt-3 divide-y divide-ink-100">
              {preview.items.map((item: PreviewItem) => {
                const specText = formatSpecValues(item.specValues) || item.skuName || '';
                return (
                  <li
                    key={item.lineKey}
                    className={cn('flex gap-3 py-3.5 first:pt-1 last:pb-1', !item.valid && 'opacity-80')}
                  >
                    <Link
                      href={`/product/${item.productId}`}
                      className="relative block h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-100 sm:h-[72px] sm:w-[72px]"
                      aria-label={`查看商品 ${item.productName || '商品'}`}
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.productName || '商品图片'}
                          loading="lazy"
                          decoding="async"
                          className={cn(
                            'h-full w-full object-cover',
                            !item.valid && 'grayscale-[45%]',
                          )}
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-ink-300">
                          <Icon name="package" size={24} />
                        </span>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={`/product/${item.productId}`}
                            className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900 transition-colors hover:text-brand-600"
                          >
                            {item.productName || '商品信息已失效'}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {specText ? (
                              <span className="inline-flex max-w-full items-center truncate rounded-md bg-ink-100 px-2 py-0.5 text-[11px] leading-4 text-ink-600">
                                {specText}
                              </span>
                            ) : null}
                            {item.activityName ? (
                              <Tag tone="brand" variant="soft" size="sm">
                                {item.activityName}
                              </Tag>
                            ) : null}
                          </div>
                          {!item.valid ? (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-danger-50 px-2 py-0.5 text-[11px] leading-4 text-danger-700">
                              <Icon name="alert-circle" size={12} />
                              {item.invalidReason || '商品已失效'}
                            </p>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-right">
                          <PriceText
                            price={item.unitPrice}
                            originalPrice={item.originalPrice}
                            size="sm"
                          />
                          <p className="mt-1 text-xs text-ink-500 tabular-nums">
                            × {item.quantity}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-ink-700 tabular-nums">
                            {formatMoney(item.lineAmount)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 优惠券 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="ticket" size={17} className="text-brand-500" />
                优惠券
              </h2>
              {applicableCoupons.length > 0 ? (
                <span className="text-xs text-ink-500">
                  {applicableCoupons.length} 张可用，已选优惠{' '}
                  <span className="font-semibold text-brand-600 tabular-nums">
                    {formatMoney(preview.couponAmount)}
                  </span>
                </span>
              ) : null}
            </div>

            {preview.coupons.length === 0 ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-50 px-3.5 py-3 text-sm text-ink-500">
                <span>本单暂无可用优惠券</span>
                <Link
                  href="/coupons"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
                >
                  去领券中心
                  <Icon name="chevron-right" size={13} />
                </Link>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5" role="radiogroup" aria-label="选择优惠券">
                {selectedCouponUnavailable && selectedCouponOption ? (
                  <p className="flex items-start gap-1.5 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs leading-5 text-warning-700">
                    <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
                    当前所选优惠券不可用：{selectedCouponOption.reason || '不满足使用条件'}，请重新选择。
                  </p>
                ) : null}

                <Radio
                  name="checkout-coupon"
                  checked={effectiveCouponId === 0}
                  onChange={() => handleCouponChange(0)}
                  className={cn(
                    'flex w-full rounded-xl border px-3.5 py-3 transition-colors',
                    effectiveCouponId === 0
                      ? 'border-brand-400 bg-brand-50/40 ring-1 ring-brand-500/20'
                      : 'border-ink-200 bg-surface hover:border-ink-300',
                  )}
                  label={<span className="text-sm font-medium text-ink-800">不使用优惠券</span>}
                  description="按当前商品金额直接结算"
                />

                {applicableCoupons.map((coupon, index) => {
                  const checked = effectiveCouponId === coupon.recordId;
                  return (
                    <Radio
                      key={coupon.recordId}
                      name="checkout-coupon"
                      checked={checked}
                      onChange={() => handleCouponChange(coupon.recordId)}
                      className={cn(
                        'flex w-full rounded-xl border px-3.5 py-3 transition-colors',
                        checked
                          ? 'border-brand-400 bg-brand-50/40 ring-1 ring-brand-500/20'
                          : 'border-ink-200 bg-surface hover:border-ink-300',
                      )}
                      label={
                        <div className="flex w-full min-w-0 items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-ink-900">
                                {coupon.couponName}
                              </span>
                              <Tag tone="neutral" variant="soft" size="sm">
                                {getCouponTypeMeta(coupon.couponType).label}
                              </Tag>
                              {index === 0 ? (
                                <Tag tone="brand" variant="solid" size="sm">
                                  最优
                                </Tag>
                              ) : null}
                            </div>
                            <p className="mt-1 text-xs leading-4 text-ink-500">
                              {formatCouponCondition(coupon)}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold text-brand-600 tabular-nums">
                            -{formatMoney(coupon.discountAmount)}
                          </span>
                        </div>
                      }
                    />
                  );
                })}

                {unavailableCoupons.length > 0 ? (
                  <div className="pt-1">
                    <button
                      type="button"
                      aria-expanded={showUnavailableCoupons}
                      onClick={() => setShowUnavailableCoupons((value) => !value)}
                      className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-ink-500 transition-colors hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      <Icon
                        name={showUnavailableCoupons ? 'chevron-up' : 'chevron-down'}
                        size={14}
                      />
                      不可用优惠券（{unavailableCoupons.length}）
                    </button>
                    {showUnavailableCoupons ? (
                      <ul className="mt-2 space-y-1.5 rounded-xl bg-ink-50 px-3 py-2.5">
                        {unavailableCoupons.map((coupon) => (
                          <li
                            key={coupon.recordId}
                            className="flex flex-wrap items-start justify-between gap-2 text-xs leading-5 text-ink-500"
                          >
                            <span className="min-w-0 break-words">{coupon.couponName}</span>
                            <span className="shrink-0 text-right text-ink-400">
                              {coupon.reason || '当前订单不可用'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </section>

          {/* 积分抵扣 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="sparkles" size={17} className="text-brand-500" />
              积分抵扣
            </h2>
            {points ? (
              <div className="mt-3">
                <Switch
                  checked={usePoints}
                  onCheckedChange={handlePointsToggle}
                  disabled={!pointsUsable}
                  className="w-full"
                  label={
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-900">
                      使用积分抵扣
                      <span className="text-xs font-normal text-ink-500">
                        当前积分 {points.balance}
                      </span>
                    </span>
                  }
                  description={
                    pointsUsable
                      ? `本单按规则最多可用 ${points.maxDeductPoints} 积分，可抵 ${formatMoney(points.maxDeductAmount)}；当前余额 ${points.balance} 积分${points.maxDeductPoints > points.balance ? '，实际最多使用余额部分' : ''}（每 ${points.pointsPerYuanDeduct} 积分抵 ¥1${deductRateText ? `，最高抵商品金额的 ${deductRateText}` : ''}）`
                      : `当前积分 ${points.balance}，本单暂无可抵扣积分`
                  }
                />
                {usePoints && preview.pointsUsed > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50/70 px-3.5 py-2.5 text-xs text-brand-800">
                    <span>本单使用 {preview.pointsUsed} 积分</span>
                    <span className="font-semibold tabular-nums">
                      抵扣 {formatMoney(preview.pointAmount)}
                    </span>
                  </div>
                ) : null}
                {usePoints && preview.pointsUsed === 0 && pointsUsable ? (
                  <p className="mt-3 text-xs text-ink-500">当前订单暂未产生积分抵扣金额。</p>
                ) : null}
              </div>
            ) : (
              <Skeleton className="mt-3 h-12 w-full" radius="xl" />
            )}
          </section>

          {/* 买家备注 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="edit" size={17} className="text-brand-500" />
                买家备注
              </h2>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  remark.length >= 200 ? 'text-warning-600' : 'text-ink-400',
                )}
              >
                {remark.length}/200
              </span>
            </div>
            <Textarea
              className="mt-3"
              value={remark}
              maxLength={200}
              rows={3}
              placeholder="选填：如有特殊配送要求或开票说明，可在此留言（最多 200 字）"
              aria-label="买家备注"
              onChange={(event) => setRemark(event.target.value)}
            />
          </section>

          {/* 发票 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="file-text" size={17} className="text-brand-500" />
              发票信息
            </h2>
            <div
              className="mt-3 flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="发票类型"
            >
              {(
                [
                  { value: 0 as const, label: '不开发票' },
                  { value: 1 as const, label: '个人' },
                  { value: 2 as const, label: '企业' },
                ] satisfies ReadonlyArray<{ value: InvoiceType; label: string }>
              ).map((option) => {
                const checked = invoiceType === option.value;
                return (
                  <Radio
                    key={option.value}
                    name="invoice-type"
                    checked={checked}
                    onChange={() => {
                      setInvoiceType(option.value);
                      if (option.value !== 0) setInvoiceTouched(true);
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

            {invoiceType !== 0 ? (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label="发票抬头"
                    required
                    error={showInvoiceErrors ? invoiceErrors.title : undefined}
                    htmlFor="checkout-invoice-title"
                  >
                    <Input
                      id="checkout-invoice-title"
                      value={invoiceTitle}
                      maxLength={128}
                      placeholder={invoiceType === 2 ? '请输入企业名称' : '请输入个人姓名'}
                      invalid={showInvoiceErrors && Boolean(invoiceErrors.title)}
                      onChange={(event) => setInvoiceTitle(event.target.value)}
                      onBlur={() => setInvoiceTouched(true)}
                    />
                  </FormField>
                  <FormField
                    label="接收邮箱"
                    required
                    error={showInvoiceErrors ? invoiceErrors.email : undefined}
                    htmlFor="checkout-invoice-email"
                  >
                    <Input
                      id="checkout-invoice-email"
                      type="email"
                      value={invoiceEmail}
                      maxLength={128}
                      placeholder="用于接收电子发票"
                      autoComplete="email"
                      invalid={showInvoiceErrors && Boolean(invoiceErrors.email)}
                      onChange={(event) => setInvoiceEmail(event.target.value)}
                      onBlur={() => setInvoiceTouched(true)}
                    />
                  </FormField>
                </div>
                {invoiceType === 2 ? (
                  <FormField
                    label="企业税号"
                    required
                    error={showInvoiceErrors ? invoiceErrors.taxNo : undefined}
                    hint="请填写统一社会信用代码或纳税人识别号"
                    htmlFor="checkout-invoice-tax"
                  >
                    <Input
                      id="checkout-invoice-tax"
                      value={invoiceTaxNo}
                      maxLength={32}
                      placeholder="请输入企业税号"
                      invalid={showInvoiceErrors && Boolean(invoiceErrors.taxNo)}
                      onChange={(event) => setInvoiceTaxNo(event.target.value)}
                      onBlur={() => setInvoiceTouched(true)}
                    />
                  </FormField>
                ) : null}
                <p className="flex items-start gap-1.5 rounded-lg bg-ink-50 px-3 py-2 text-xs leading-5 text-ink-500">
                  <Icon name="info" size={14} className="mt-0.5 shrink-0" />
                  电子发票将在订单完成后可申请开具，并发送至所填邮箱。
                </p>
              </div>
            ) : null}
          </section>

          {/* 移动端金额明细 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5 lg:hidden">
            <CheckoutPriceSummary preview={preview} usePoints={usePoints} />
          </section>
        </div>

        {/* 桌面端结算侧栏 */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-card">
            <CheckoutPriceSummary
              preview={preview}
              usePoints={usePoints}
              showSubmit
              submitting={submitting}
              isFetching={isFetching}
              canSubmit={canSubmit}
              disabledReason={disabledReason}
              onSubmit={() => void handleSubmit()}
            />
          </div>
        </aside>
      </div>

      {/* 移动端固定提交栏 */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem_+_env(safe-area-inset-bottom))] z-30 border-t border-ink-200/80 bg-surface/95 shadow-[0_-8px_24px_-16px_rgba(12,10,9,0.35)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-[75rem] items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs text-ink-500">应付</span>
              <PriceText price={preview.payAmount} size="md" />
              <span className="text-[11px] text-ink-400">({itemsTotalQuantity} 件)</span>
            </div>
            <p
              className={cn(
                'truncate text-[11px] leading-4',
                disabledReason ? 'text-warning-600' : 'text-ink-500',
              )}
            >
              {isFetching ? '正在重新计算金额…' : (disabledReason ?? '提交后请尽快完成支付')}
            </p>
          </div>
          {submitButton}
        </div>
      </div>

      <AddressModal
        open={addressModalOpen}
        initialView={addressModalView}
        selectedId={activeAddress?.id ?? null}
        onClose={() => setAddressModalOpen(false)}
        onSelect={handleAddressSelect}
      />
    </div>
  );
}

export default CheckoutPageClient;
