'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import Decimal from 'decimal.js';
import {
  cn,
  formatDate,
  formatDateTime,
  formatMoney,
  getCouponTypeMeta,
  yuanToCents,
} from '@sylvie/shared';
import { Button, Checkbox, Icon, Tag, useToast } from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { MarketingQueryError } from './ui';

type AvailableCoupon = ApiSchemas['CouponAvailableDto'];

function cleanAmount(value: string | null | undefined): string {
  const formatted = formatMoney(value ?? '0', { showSymbol: false, thousands: false });
  return formatted.replace(/\.00$/, '');
}

function formatDiscountText(rate: string): string {
  try {
    const zhe = new Decimal(rate || '1').times(10).toDecimalPlaces(1).toString();
    return `${zhe.replace(/\.0$/, '')}折`;
  } catch {
    return '折扣';
  }
}

function hasThreshold(value: string | null | undefined): boolean {
  try {
    return yuanToCents(value ?? '0') > 0;
  } catch {
    return false;
  }
}

function validityText(coupon: AvailableCoupon): string {
  if (coupon.validType === 1) {
    return coupon.validDays > 0 ? `领取后 ${coupon.validDays} 天内有效` : '领取后立即生效';
  }
  const start = coupon.startAt ? formatDate(coupon.startAt) : '';
  const end = coupon.endAt ? formatDate(coupon.endAt) : '';
  if (start && end) return `${start} 至 ${end}`;
  if (end) return `有效期至 ${end}`;
  if (start) return `${start} 起生效`;
  return '长期有效';
}

function receiveWindowText(coupon: AvailableCoupon): string {
  const start = coupon.receiveStartAt ? formatDateTime(coupon.receiveStartAt) : '';
  const end = coupon.receiveEndAt ? formatDateTime(coupon.receiveEndAt) : '';
  if (!start && !end) return '长期可领';
  if (start && end) return `${start} 至 ${end}`;
  if (start) return `${start} 起可领`;
  return `领至 ${end}`;
}

interface CouponCenterCardProps {
  coupon: AvailableCoupon;
  loggedIn: boolean;
  claiming: boolean;
  anyClaiming: boolean;
  onClaim: (coupon: AvailableCoupon) => void;
  onRequireLogin: () => void;
}

function CouponCenterCard({
  coupon,
  loggedIn,
  claiming,
  anyClaiming,
  onClaim,
  onRequireLogin,
}: CouponCenterCardProps) {
  const typeMeta = getCouponTypeMeta(coupon.type);
  const isDiscount = coupon.type === 1;
  const threshold = hasThreshold(coupon.minAmount);
  const totalLimited = coupon.totalCount > 0;
  const soldOut = totalLimited && coupon.receivedCount >= coupon.totalCount;
  const reachedLimit = loggedIn && coupon.claimedCount >= coupon.perUserLimit;
  const claimedOnce = loggedIn && coupon.claimedCount > 0;
  const remainingForUser = Math.max(0, coupon.perUserLimit - coupon.claimedCount);
  const canClaim = !soldOut && !reachedLimit && (loggedIn ? coupon.canClaim || remainingForUser > 0 : true);
  const progress = totalLimited
    ? Math.min(100, Math.round((coupon.receivedCount / coupon.totalCount) * 100))
    : null;

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-card',
        canClaim ? 'border-ink-200/70 hover:border-brand-200' : 'border-ink-200/60',
      )}
    >
      {/* 券面 */}
      <div
        className={cn(
          'relative overflow-hidden p-4 text-white sm:p-5',
          canClaim
            ? 'bg-gradient-to-br from-brand-500 via-brand-500 to-brand-600'
            : 'bg-gradient-to-br from-ink-500 to-ink-600',
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full bg-white/10 blur-2xl"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white">
                {typeMeta.label}
              </span>
              <span className="inline-flex items-center rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white">
                {coupon.scopeText || '全场通用'}
              </span>
            </div>
            <p className="mt-3 flex items-baseline gap-1 leading-none">
              {isDiscount ? (
                <span className="text-3xl font-black tracking-tight sm:text-4xl">
                  {formatDiscountText(coupon.discountRate)}
                </span>
              ) : (
                <>
                  <span className="text-base font-semibold">¥</span>
                  <span className="text-3xl font-black tracking-tight tabular-nums sm:text-4xl">
                    {cleanAmount(coupon.amount)}
                  </span>
                </>
              )}
            </p>
            <p className="mt-2 text-xs text-white/85">
              {threshold ? `满 ¥${cleanAmount(coupon.minAmount)} 可用` : '无门槛使用'}
              {isDiscount && hasThreshold(coupon.maxDiscountAmount)
                ? ` · 最高减 ¥${cleanAmount(coupon.maxDiscountAmount)}`
                : ''}
            </p>
          </div>

          <div className="shrink-0 text-right">
            {reachedLimit ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                <Icon name="check-circle" size={12} />
                已领取
              </span>
            ) : claimedOnce ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                已领 {coupon.claimedCount}/{coupon.perUserLimit}
              </span>
            ) : soldOut ? (
              <span className="inline-flex items-center rounded-full bg-ink-900/25 px-2.5 py-1 text-[11px] font-semibold text-white">
                已领完
              </span>
            ) : null}
            {!reachedLimit && !claimedOnce && !soldOut && loggedIn ? (
              <span className="inline-flex items-center rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                可领 {remainingForUser} 张
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* 券信息 */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-base leading-snug font-bold text-ink-900 sm:text-lg">
            {coupon.name}
          </h3>
          <Tag tone={typeMeta.tone} variant="soft" size="sm" className="shrink-0">
            每人限领 {coupon.perUserLimit} 张
          </Tag>
        </div>

        {coupon.description ? (
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-ink-500">{coupon.description}</p>
        ) : null}

        <dl className="mt-3.5 grid gap-2 text-xs">
          <div className="flex items-start justify-between gap-3">
            <dt className="inline-flex shrink-0 items-center gap-1.5 text-ink-500">
              <Icon name="clock" size={13} className="text-ink-400" />
              有效期
            </dt>
            <dd className="text-right text-ink-700">{validityText(coupon)}</dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="inline-flex shrink-0 items-center gap-1.5 text-ink-500">
              <Icon name="ticket" size={13} className="text-ink-400" />
              领取时间
            </dt>
            <dd className="text-right text-ink-700">{receiveWindowText(coupon)}</dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="inline-flex shrink-0 items-center gap-1.5 text-ink-500">
              <Icon name="users" size={13} className="text-ink-400" />
              领取进度
            </dt>
            <dd className="text-right text-ink-700 tabular-nums">
              已领 {coupon.receivedCount.toLocaleString('zh-CN')}
              {totalLimited ? ` / ${coupon.totalCount.toLocaleString('zh-CN')}` : ' 张（不限量）'}
            </dd>
          </div>
        </dl>

        {progress !== null ? (
          <div className="mt-2.5">
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-ink-100"
              role="progressbar"
              aria-label="优惠券领取进度"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  soldOut ? 'bg-ink-400' : 'bg-brand-500',
                )}
                style={{ width: `${Math.max(progress, 4)}%` }}
              />
            </div>
          </div>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink-100 pt-4">
          <span className="min-w-0 text-[11px] leading-4 text-ink-500">
            {soldOut
              ? '本券已全部领完'
              : reachedLimit
                ? `已达每人限领上限（${coupon.perUserLimit} 张）`
                : loggedIn && claimedOnce
                  ? `已领 ${coupon.claimedCount} 张，还可领 ${remainingForUser} 张`
                  : !loggedIn
                    ? '登录后即可领取'
                    : '领取后可在「我的优惠券」查看'}
          </span>

          {soldOut ? (
            <Button variant="secondary" size="md" disabled>
              已领完
            </Button>
          ) : reachedLimit ? (
            <Button variant="secondary" size="md" disabled leftIcon={<Icon name="check" size={15} />}>
              已达领取上限
            </Button>
          ) : !loggedIn ? (
            <Button
              size="md"
              onClick={onRequireLogin}
              leftIcon={<Icon name="ticket" size={15} />}
            >
              立即领取
            </Button>
          ) : (
            <Button
              size="md"
              loading={claiming}
              disabled={anyClaiming && !claiming}
              onClick={() => onClaim(coupon)}
              leftIcon={!claiming ? <Icon name="ticket" size={15} /> : undefined}
            >
              {claimedOnce ? '继续领取' : '立即领取'}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

function CouponCenterSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-36 animate-pulse rounded-2xl bg-ink-200/50 sm:rounded-3xl" />
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-40 animate-pulse rounded bg-ink-200/60" />
        <div className="h-5 w-28 animate-pulse rounded bg-ink-200/60" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs"
          >
            <div className="h-32 animate-pulse bg-ink-200/60" />
            <div className="space-y-3 p-4 sm:p-5">
              <div className="h-5 w-3/4 animate-pulse rounded bg-ink-200/60" />
              <div className="h-4 w-full animate-pulse rounded bg-ink-100" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-ink-100" />
              <div className="h-10 w-full animate-pulse rounded-xl bg-ink-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 领券中心（公开访问，可选登录态）：
 * - 支持「只看可领」筛选（URL 保留）；
 * - 未登录点击领取跳转 /login?redirect=/coupons；
 * - 已登录领取调用 POST /coupons/{id}/claim，成功后刷新可领列表与我的优惠券缓存。
 */
export function CouponCenterView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const authHydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const loggedIn = Boolean(accessToken);

  const onlyClaimable = searchParams.get('filter') === 'claimable';

  const setOnlyClaimable = useCallback(
    (next: boolean) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next) params.set('filter', 'claimable');
      else params.delete('filter');
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const couponsQuery = useQuery({
    queryKey: [...queryKeys.couponsAvailable, loggedIn],
    queryFn: () => apiCall(portalClient.GET('/api/portal/coupons/available')),
    enabled: authHydrated,
  });

  const [claimingId, setClaimingId] = useState<number | null>(null);

  const claimMutation = useMutation({
    mutationFn: (couponId: number) =>
      apiCall(
        portalClient.POST('/api/portal/coupons/{id}/claim', {
          params: { path: { id: couponId } },
        }),
      ),
    onSuccess: async (record) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.couponsAvailable }),
        queryClient.invalidateQueries({ queryKey: ['member', 'coupons'] }),
      ]);
      toast.success(
        record?.couponName ? `已领取「${record.couponName}」` : '优惠券领取成功',
      );
    },
    onError: async (error) => {
      toast.error(getErrorMessage(error));
      // 领取失败（如已达上限/已领完）时刷新列表状态
      await queryClient.invalidateQueries({ queryKey: queryKeys.couponsAvailable });
    },
  });

  const handleRequireLogin = () => {
    router.push(`/login?redirect=${encodeURIComponent('/coupons')}`);
  };

  const handleClaim = async (coupon: AvailableCoupon) => {
    if (!authHydrated) return;
    if (!loggedIn) {
      handleRequireLogin();
      return;
    }
    if (claimingId !== null) return;
    setClaimingId(coupon.id);
    try {
      await claimMutation.mutateAsync(coupon.id);
    } catch {
      // 错误提示由 onError 统一处理
    } finally {
      setClaimingId(null);
    }
  };

  const allCoupons = couponsQuery.data ?? [];
  const filteredCoupons = useMemo(
    () => (onlyClaimable ? allCoupons.filter((coupon) => coupon.canClaim) : allCoupons),
    [allCoupons, onlyClaimable],
  );
  const claimableCount = useMemo(
    () =>
      allCoupons.filter((coupon) => {
        if (coupon.totalCount > 0 && coupon.receivedCount >= coupon.totalCount) return false;
        if (!loggedIn) return true;
        return coupon.canClaim;
      }).length,
    [allCoupons, loggedIn],
  );

  if (!authHydrated || (couponsQuery.isLoading && !couponsQuery.data)) {
    return (
      <div className="shop-container py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
        <CouponCenterSkeleton />
      </div>
    );
  }

  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      {/* 页头 Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-surface to-warning-50 p-5 shadow-xs sm:rounded-3xl sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-brand-200/40 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/4 h-48 w-48 rounded-full bg-warning-200/30 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-brand-600 shadow-xs ring-1 ring-brand-100">
              <Icon name="ticket" size={13} />
              COUPON CENTER
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
              领券中心
            </h1>
            <p className="mt-2 max-w-xl text-xs leading-6 text-ink-500 sm:text-sm">
              先领券，再下单。满减券、折扣券与新人专享券每日放送，结算时满足门槛即可自动抵扣。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/member/coupons"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-4 text-sm font-medium text-ink-700 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              <Icon name="ticket" size={15} />
              我的优惠券
            </Link>
            <Link
              href="/activities"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <Icon name="zap" size={15} />
              限时活动
            </Link>
          </div>
        </div>
      </section>

      {couponsQuery.isError && !couponsQuery.data ? (
        <MarketingQueryError
          title="优惠券加载失败"
          message={getErrorMessage(couponsQuery.error)}
          onRetry={() => void couponsQuery.refetch()}
          retrying={couponsQuery.isFetching}
        />
      ) : (
        <>
          {/* 筛选栏 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200/70 bg-surface px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-xs text-ink-500 sm:text-sm">
                共 <strong className="font-semibold text-ink-900">{allCoupons.length}</strong> 张优惠券
                · 可领 <strong className="font-semibold text-brand-600">{claimableCount}</strong> 张
              </span>
              <Checkbox
                checked={onlyClaimable}
                onChange={(event) => setOnlyClaimable(event.target.checked)}
                label="只看可领"
                className="text-xs text-ink-700 sm:text-sm"
              />
            </div>
            {!loggedIn ? (
              <button
                type="button"
                onClick={handleRequireLogin}
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                <Icon name="user" size={13} />
                登录后领取，查看已领数量
                <Icon name="chevron-right" size={13} />
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-ink-400">
                <Icon name="check-circle" size={13} className="text-success-600" />
                已登录，可领取优惠券
              </span>
            )}
          </div>

          {couponsQuery.isError ? (
            <MarketingQueryError
              title="优惠券刷新失败"
              message={getErrorMessage(couponsQuery.error)}
              onRetry={() => void couponsQuery.refetch()}
              retrying={couponsQuery.isFetching}
            />
          ) : filteredCoupons.length === 0 ? (
            <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
              <EmptyBlock
                icon="ticket"
                title="暂无可领取的优惠券"
                description={
                  onlyClaimable && allCoupons.length > 0
                    ? '当前没有您还可领取的优惠券，可查看全部优惠券或稍后再来。'
                    : '优惠券正在加紧筹备中，先去看看限时活动与精选好物吧。'
                }
                action={
                  onlyClaimable && allCoupons.length > 0 ? (
                    <Button variant="outline" onClick={() => setOnlyClaimable(false)}>
                      查看全部优惠券
                    </Button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button onClick={() => void couponsQuery.refetch()}>刷新看看</Button>
                      <Link
                        href="/activities"
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-4 text-sm font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        逛逛限时活动
                      </Link>
                    </div>
                  )
                }
              />
            </div>
          ) : (
            <>
              <ul
                className={cn(
                  'grid gap-4 sm:grid-cols-2 xl:grid-cols-3',
                  couponsQuery.isFetching && 'opacity-90',
                )}
              >
                {filteredCoupons.map((coupon) => (
                  <li key={coupon.id}>
                    <CouponCenterCard
                      coupon={coupon}
                      loggedIn={loggedIn}
                      claiming={claimingId === coupon.id}
                      anyClaiming={claimingId !== null}
                      onClaim={(item) => void handleClaim(item)}
                      onRequireLogin={handleRequireLogin}
                    />
                  </li>
                ))}
              </ul>

              <p className="text-center text-[11px] leading-5 text-ink-400">
                优惠券的具体适用范围与叠加规则以结算页为准；领取后可在「我的优惠券」查看与使用。
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default CouponCenterView;
