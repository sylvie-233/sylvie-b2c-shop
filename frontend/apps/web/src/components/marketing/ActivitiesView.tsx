'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime, getActivityTypeMeta } from '@sylvie/shared';
import { Countdown, Icon, Skeleton, StatusBadge, Tabs } from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { ACTIVITY_TYPE_OPTIONS } from './activity-utils';
import { MarketingQueryError } from './ui';

type ActivityItem = ApiSchemas['ActivityDto'];

const ACTIVITY_LIMIT = 20;

function ActivityCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
      <Skeleton className="aspect-[16/9] w-full rounded-none" />
      <div className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-20" radius="full" />
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <div className="flex items-center justify-between border-t border-ink-100 pt-3.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-24" radius="xl" />
        </div>
      </div>
    </div>
  );
}

function ActivitiesSkeleton() {
  return (
    <div className="shop-container space-y-6 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="space-y-3">
        <Skeleton className="h-5 w-28" radius="full" />
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-10 w-full max-w-xl" radius="xl" />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <ActivityCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}

function ActivityCover({ activity }: { activity: ActivityItem }) {
  const typeMeta = getActivityTypeMeta(activity.type);
  const cover = activity.coverUrl?.trim();

  if (cover) {
    return (
      <div className="relative aspect-[16/9] overflow-hidden bg-ink-100">
        <img
          src={cover}
          alt={activity.name}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/55 via-ink-950/5 to-transparent"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative flex aspect-[16/9] items-center justify-center overflow-hidden bg-gradient-to-br text-white',
        activity.type === 1
          ? 'from-danger-500 via-danger-600 to-brand-600'
          : activity.type === 2
            ? 'from-success-500 via-success-600 to-info-600'
            : activity.type === 3
              ? 'from-warning-500 via-brand-500 to-danger-600'
              : activity.type === 4
                ? 'from-info-500 via-info-600 to-brand-600'
                : 'from-brand-500 via-brand-600 to-brand-700',
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-8 h-36 w-36 rounded-full bg-white/15 blur-2xl"
      />
      <div className="relative flex flex-col items-center text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
          <Icon
            name={
              activity.type === 1
                ? 'ticket'
                : activity.type === 2
                  ? 'sparkles'
                  : activity.type === 3
                    ? 'zap'
                    : activity.type === 4
                      ? 'star'
                      : 'clock'
            }
            size={24}
          />
        </span>
        <p className="mt-2.5 text-xl font-black tracking-tight">{typeMeta.label}</p>
        <p className="mt-0.5 text-[11px] tracking-[0.18em] text-white/70 uppercase">
          SYLVIE SPECIAL
        </p>
      </div>
    </div>
  );
}

export function ActivitiesView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawType = searchParams.get('type');
  const activeOption =
    ACTIVITY_TYPE_OPTIONS.find(
      (option) => option.type !== undefined && String(option.type) === rawType,
    ) ?? ACTIVITY_TYPE_OPTIONS[0];
  const type = activeOption?.type;

  const setTypeParam = useCallback(
    (nextType: number | undefined) => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextType === undefined) params.delete('type');
      else params.set('type', String(nextType));
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const activitiesQuery = useQuery({
    queryKey: queryKeys.activities({ type: type ?? null, limit: ACTIVITY_LIMIT }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/activities', {
          params: {
            query: {
              limit: ACTIVITY_LIMIT,
              ...(type !== undefined ? { type } : {}),
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  if (activitiesQuery.isLoading && !activitiesQuery.data) {
    return <ActivitiesSkeleton />;
  }

  const activities = activitiesQuery.data ?? [];
  const activeLabel = activeOption?.label ?? '全部';

  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      {/* 页头 */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            <Icon name="zap" size={13} />
            LIMITED TIME
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            限时活动
          </h1>
          <p className="mt-2 max-w-2xl text-xs leading-6 text-ink-500 sm:text-sm">
            限时折扣、秒杀、满减与新人专享集中放送，精选科技好物限时特惠，先领券再下单更划算。
          </p>
        </div>
        <Link
          href="/coupons"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-4 text-sm font-medium text-ink-700 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          <Icon name="ticket" size={15} />
          领券中心
        </Link>
      </header>

      {/* 类型筛选 */}
      <Tabs
        items={ACTIVITY_TYPE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        value={activeOption?.value ?? 'all'}
        onValueChange={(value) => {
          const option = ACTIVITY_TYPE_OPTIONS.find((item) => item.value === value);
          if (option) setTypeParam(option.type);
        }}
        variant="pill"
        listClassName="max-w-full"
      />

      {activitiesQuery.isError && !activitiesQuery.data ? (
        <MarketingQueryError
          title="活动加载失败"
          message={getErrorMessage(activitiesQuery.error)}
          onRetry={() => void activitiesQuery.refetch()}
          retrying={activitiesQuery.isFetching}
        />
      ) : activities.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="zap"
            title={type !== undefined ? `暂无进行中的「${activeLabel}」活动` : '暂无进行中的活动'}
            description={
              type !== undefined
                ? '当前分类下没有正在进行的活动，可查看全部活动或稍后再来。'
                : '新的限时活动正在筹备中，先逛逛精选好物或去领券中心看看吧。'
            }
            action={
              type !== undefined ? (
                <button
                  type="button"
                  onClick={() => setTypeParam(undefined)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  查看全部活动
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Link
                    href="/coupons"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <Icon name="ticket" size={15} />
                    去领券中心
                  </Link>
                  <Link
                    href="/search"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    去逛逛
                  </Link>
                </div>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
            <span>
              共 <strong className="font-semibold text-ink-800">{activities.length}</strong>{' '}
              个进行中的{type !== undefined ? `「${activeLabel}」` : ''}活动
            </span>
            <span className="inline-flex items-center gap-1">
              <Icon name="clock" size={13} />
              按结束时间排序，先结束的活动优先展示
            </span>
          </div>

          {activitiesQuery.isError ? (
            <MarketingQueryError
              title="活动列表刷新失败"
              message={getErrorMessage(activitiesQuery.error)}
              onRetry={() => void activitiesQuery.refetch()}
              retrying={activitiesQuery.isFetching}
            />
          ) : (
            <ul
              className={cn(
                'grid gap-5 sm:grid-cols-2 xl:grid-cols-3',
                activitiesQuery.isFetching && 'opacity-85',
              )}
            >
              {activities.map((activity) => {
                const typeMeta = getActivityTypeMeta(activity.type);
                const itemCount = activity.items?.length ?? 0;
                return (
                  <li key={activity.id} className="min-w-0">
                    <Link
                      href={`/activities/${activity.id}`}
                      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle focus-visible:outline-none"
                    >
                      <div className="relative">
                        <ActivityCover activity={activity} />
                        <div className="absolute top-3 left-3">
                          <StatusBadge meta={typeMeta} variant="solid" size="md" dot={false} />
                        </div>
                        <div className="absolute right-3 bottom-3">
                          <div className="inline-flex items-center rounded-lg bg-surface/95 px-2 py-1 shadow-sm backdrop-blur-sm">
                            <Countdown target={activity.endAt} prefix="距结束" />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-5">
                        <h2 className="line-clamp-2 text-base leading-snug font-bold text-ink-900 transition-colors group-hover:text-brand-700 sm:text-lg">
                          {activity.name}
                        </h2>
                        {activity.description ? (
                          <p className="mt-2 line-clamp-2 text-xs leading-5 text-ink-500 sm:text-sm">
                            {activity.description}
                          </p>
                        ) : null}

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-ink-500 sm:text-xs">
                          <span className="inline-flex items-center gap-1">
                            <Icon name="clock" size={13} className="shrink-0 text-ink-400" />
                            {formatDateTime(activity.startAt)} 至 {formatDateTime(activity.endAt)}
                          </span>
                          {itemCount > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <Icon name="package" size={13} className="shrink-0 text-ink-400" />
                              含 {itemCount} 件活动商品
                            </span>
                          ) : null}
                          {activity.limitPerUser > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <Icon name="users" size={13} className="shrink-0 text-ink-400" />
                              每人限购 {activity.limitPerUser} 件
                            </span>
                          ) : null}
                        </div>

                        {itemCount > 0 ? (
                          <div className="mt-3 flex items-center gap-1.5">
                            {activity.items.slice(0, 4).map((item) => (
                              <span
                                key={item.id}
                                className="h-9 w-9 overflow-hidden rounded-lg border border-ink-100 bg-ink-50"
                              >
                                {item.imageUrl ? (
                                  <img
                                    src={item.imageUrl}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="flex h-full w-full items-center justify-center text-ink-300">
                                    <Icon name="package" size={15} />
                                  </span>
                                )}
                              </span>
                            ))}
                            {itemCount > 4 ? (
                              <span className="text-[11px] text-ink-400">+{itemCount - 4}</span>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-ink-100 pt-4">
                          <span className="text-xs text-ink-500">
                            {activity.type === 1
                              ? '满减阶梯，结算自动抵扣'
                              : activity.type === 2
                                ? '满额即赠好礼'
                                : activity.type === 3
                                  ? '限量秒杀，先到先得'
                                  : activity.type === 4
                                    ? '新用户专享价'
                                    : '限时特惠，不容错过'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
                            查看活动
                            <Icon
                              name="arrow-right"
                              size={14}
                              className="transition-transform duration-200 group-hover:translate-x-0.5"
                            />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export default ActivitiesView;
