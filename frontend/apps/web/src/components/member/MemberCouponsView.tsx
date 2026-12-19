'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { apiCall } from '@sylvie/api-client';
import Decimal from 'decimal.js';
import {
  cn,
  formatDate,
  formatMoney,
  getCouponTypeMeta,
  yuanToCents,
  type StatusMeta,
} from '@sylvie/shared';
import { Icon, Skeleton, StatusBadge, Tabs } from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { MemberPageHeader, MemberQueryError } from './ui';

type CouponStatus = 0 | 1 | 2;

interface MemberCouponRecord {
  id: number;
  recordNo: string;
  couponId: number;
  couponName: string;
  couponType: number;
  amount: string;
  discountRate: string;
  maxDiscountAmount: string;
  minAmount: string;
  scopeType: number;
  scopeIds: number[];
  scopeText: string;
  status: number;
  validStartAt: string;
  validEndAt: string;
  usedAt?: string | null;
  orderNo: string;
  createdAt: string;
}

const STATUS_OPTIONS: ReadonlyArray<{ value: '0' | '1' | '2'; label: string; status: CouponStatus }> = [
  { value: '0', label: '未使用', status: 0 },
  { value: '1', label: '已使用', status: 1 },
  { value: '2', label: '已过期', status: 2 },
];

const STATUS_META: Record<number, StatusMeta> = {
  0: { label: '未使用', tone: 'brand', color: '#ea4a12' },
  1: { label: '已使用', tone: 'success', color: '#059669' },
  2: { label: '已过期', tone: 'neutral', color: '#78716c' },
  3: { label: '已作废', tone: 'danger', color: '#dc2626' },
};

function trimAmountTrailingZero(text: string): string {
  return text.replace(/\.00$/, '');
}

function cleanAmount(value: string | null | undefined, withSymbol = false): string {
  const formatted = formatMoney(value ?? '0', {
    showSymbol: withSymbol,
    thousands: false,
  });
  return trimAmountTrailingZero(formatted);
}

function formatDiscountText(rate: string): string {
  try {
    const zhe = new Decimal(rate || '1').times(10).toDecimalPlaces(1).toString();
    return `${zhe.replace(/\.0$/, '')}折`;
  } catch {
    return '折扣';
  }
}

function hasThreshold(minAmount: string | null | undefined): boolean {
  try {
    return yuanToCents(minAmount ?? '0') > 0;
  } catch {
    return false;
  }
}

function isDiscountType(couponType: number): boolean {
  return couponType === 1;
}

function getUseHref(record: MemberCouponRecord): string {
  const scopeId = record.scopeIds?.[0];
  if (scopeId && record.scopeType === 1) return `/category/${scopeId}`;
  if (scopeId && record.scopeType === 2) return `/product/${scopeId}`;
  return '/search';
}

function getThresholdText(record: MemberCouponRecord): string {
  if (!hasThreshold(record.minAmount)) return '无门槛使用';
  return `满 ¥${cleanAmount(record.minAmount)} 可用`;
}

function CouponValueBlock({
  record,
  muted,
}: {
  record: MemberCouponRecord;
  muted: boolean;
}) {
  const discount = isDiscountType(record.couponType);
  return (
    <div
      className={cn(
        'relative flex w-[92px] shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-4 text-white sm:w-[116px]',
        muted
          ? 'bg-gradient-to-br from-ink-400 to-ink-500'
          : 'bg-gradient-to-br from-brand-500 via-brand-500 to-brand-600',
      )}
    >
      {discount ? (
        <>
          <span className="text-2xl leading-none font-black tracking-tight sm:text-3xl">
            {formatDiscountText(record.discountRate)}
          </span>
          <span className="mt-1 text-[10px] text-white/80">
            {hasThreshold(record.maxDiscountAmount)
              ? `最高减 ¥${cleanAmount(record.maxDiscountAmount)}`
              : '无最高优惠限制'}
          </span>
        </>
      ) : (
        <>
          <span className="flex items-baseline gap-0.5 leading-none">
            <span className="text-sm font-semibold">¥</span>
            <span className="text-2xl font-black tracking-tight tabular-nums sm:text-3xl">
              {cleanAmount(record.amount)}
            </span>
          </span>
          <span className="mt-1 text-[10px] text-white/80">
            {hasThreshold(record.minAmount)
              ? `满 ¥${cleanAmount(record.minAmount)} 可用`
              : '无门槛使用'}
          </span>
        </>
      )}
    </div>
  );
}

function CouponRecordCard({ record }: { record: MemberCouponRecord }) {
  const statusMeta = STATUS_META[record.status] ?? STATUS_META[2];
  const typeMeta = getCouponTypeMeta(record.couponType);
  const usable = record.status === 0;
  const muted = !usable;
  const orderNo = record.orderNo?.trim();

  return (
    <article
      className={cn(
        'flex overflow-hidden rounded-2xl border bg-surface shadow-xs transition-shadow',
        usable
          ? 'border-ink-200/70 hover:border-brand-200 hover:shadow-card'
          : 'border-ink-200/60',
      )}
    >
      <CouponValueBlock record={record} muted={muted} />

      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <StatusBadge meta={typeMeta} size="sm" dot={false} />
            <StatusBadge meta={statusMeta} size="sm" />
          </div>
          <span className="shrink-0 text-[11px] text-ink-400">编号 {record.recordNo}</span>
        </div>

        <h3
          className={cn(
            'mt-2 line-clamp-2 text-sm font-bold leading-snug sm:text-base',
            usable ? 'text-ink-900' : 'text-ink-700',
          )}
        >
          {record.couponName}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1">
            <Icon name="ticket" size={13} className="text-ink-400" />
            {getThresholdText(record)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="grid" size={13} className="text-ink-400" />
            {record.scopeText || '全场通用'}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-ink-500">
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" size={12} className="text-ink-400" />
            {formatDate(record.validStartAt)} 至 {formatDate(record.validEndAt)}
          </span>
          {record.usedAt ? <span>使用时间：{formatDate(record.usedAt)}</span> : null}
        </div>

        {orderNo ? (
          <div className="mt-2 text-[11px] text-ink-500">
            订单号：
            <Link
              href={`/orders/${encodeURIComponent(orderNo)}`}
              className="font-mono text-brand-600 hover:text-brand-700 hover:underline"
            >
              {orderNo}
            </Link>
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3">
          <span className="text-[11px] text-ink-400">
            {usable
              ? `有效期至 ${formatDate(record.validEndAt)}`
              : record.status === 1
                ? '已使用，感谢惠顾'
                : '优惠券已过期'}
          </span>
          <div className="flex items-center gap-2">
            {usable ? (
              <Link
                href={getUseHref(record)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-brand-500 px-3.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                去使用
                <Icon name="arrow-right" size={13} />
              </Link>
            ) : record.status === 2 || record.status === 3 ? (
              <Link
                href="/coupons"
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-ink-200 bg-surface px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                再领一张
              </Link>
            ) : (
              <Link
                href="/coupons"
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-ink-200 bg-surface px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                去领券中心
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function CouponsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-9 w-64 max-w-full" />
      <div className="space-y-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs"
          >
            <Skeleton className="h-36 w-[92px] shrink-0 rounded-none sm:w-[116px]" />
            <div className="flex-1 space-y-2.5 p-4">
              <div className="flex justify-between">
                <Skeleton className="h-5 w-24" radius="full" />
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MemberCouponsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawStatus = searchParams.get('status');
  const activeOption =
    STATUS_OPTIONS.find((option) => option.value === rawStatus) ?? STATUS_OPTIONS[0];
  const status = activeOption?.status ?? 0;

  const setStatusParam = useCallback(
    (nextStatus: CouponStatus) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('status', String(nextStatus));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const couponsQuery = useQuery({
    queryKey: queryKeys.memberCoupons({ status }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/coupons/my', {
          params: { query: { status } },
        }),
      ),
  });

  if (couponsQuery.isLoading && !couponsQuery.data) {
    return <CouponsSkeleton />;
  }

  const records = (couponsQuery.data ?? []) as MemberCouponRecord[];
  const currentLabel = activeOption?.label ?? '未使用';

  const emptyTitle =
    status === 0 ? '暂无可用优惠券' : status === 1 ? '暂无已使用的优惠券' : '暂无已过期的优惠券';
  const emptyDescription =
    status === 0
      ? '去领券中心看看，领取专属优惠券后下单更划算。'
      : status === 1
        ? '使用优惠券的订单会记录在这里，未使用优惠券的订单可在我的订单中查看。'
        : '过期的优惠券会保存在这里，可前往领券中心领取新的优惠券。';

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="我的优惠券"
        description="查看已领取的优惠券，未使用优惠券可在下单时抵扣"
        action={
          <Link
            href="/coupons"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <Icon name="ticket" size={15} />
            领券中心
          </Link>
        }
      />

      <Tabs
        items={STATUS_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        value={activeOption?.value ?? '0'}
        onValueChange={(value) => {
          const option = STATUS_OPTIONS.find((item) => item.value === value);
          if (option) setStatusParam(option.status);
        }}
        variant="line"
      />

      {couponsQuery.isError ? (
        <MemberQueryError
          title="优惠券加载失败"
          message={getErrorMessage(couponsQuery.error)}
          onRetry={() => void couponsQuery.refetch()}
          retrying={couponsQuery.isFetching}
        />
      ) : records.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="ticket"
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={status === 1 ? '查看我的订单' : '去领券中心'}
            actionHref={status === 1 ? '/orders' : '/coupons'}
          />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-ink-500">
            <span>
              {currentLabel}优惠券共{' '}
              <strong className="font-semibold text-ink-800">{records.length}</strong> 张
            </span>
            {status === 0 ? (
              <span className="hidden items-center gap-1 sm:inline-flex">
                <Icon name="info" size={13} />
                结算时满足门槛自动可选
              </span>
            ) : null}
          </div>
          <ul className="grid gap-3.5 xl:grid-cols-2">
            {records.map((record) => (
              <li key={record.id} className={cn(couponsQuery.isFetching && 'opacity-80')}>
                <CouponRecordCard record={record} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default MemberCouponsView;
