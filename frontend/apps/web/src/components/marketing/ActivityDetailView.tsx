'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiCall, ApiError } from '@sylvie/api-client';
import { cn, formatDateTime, getActivityTypeMeta, type Tone } from '@sylvie/shared';
import {
  Countdown,
  Icon,
  PriceText,
  Skeleton,
  StatusBadge,
  Tag,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { SectionTitle } from '@/components/common/SectionTitle';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import {
  formatActivityDiscount,
  formatActivitySavings,
  getActivityPhase,
  parseActivityRule,
  type ActivityPhase,
} from './activity-utils';
import { MarketingQueryError } from './ui';

type ActivityDto = ApiSchemas['ActivityDto'];
type ActivityItemDto = ApiSchemas['ActivityItemDto'];

const PHASE_META: Record<ActivityPhase, { label: string; tone: Tone }> = {
  upcoming: { label: '即将开始', tone: 'warning' },
  active: { label: '进行中', tone: 'success' },
  ended: { label: '已结束', tone: 'neutral' },
};

/** 活动曝光/点击埋点：静默上报，任何失败都不影响浏览与跳转 */
function trackActivityAction(activityId: number, action: 'exposure' | 'click'): void {
  void apiCall(
    portalClient.POST('/api/portal/activities/{id}/track', {
      params: { path: { id: activityId } },
      body: { action },
    }),
  ).catch(() => undefined);
}

function BackToList() {
  return (
    <Link
      href="/activities"
      className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
    >
      <Icon name="arrow-left" size={16} />
      返回活动列表
    </Link>
  );
}

function DetailSkeleton() {
  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      <Skeleton className="h-5 w-28" />
      <div className="relative h-64 overflow-hidden rounded-2xl bg-ink-200/60 sm:h-80 sm:rounded-3xl">
        <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-ink-200/80 via-ink-100/60 to-ink-200/80" />
      </div>
      <div className="space-y-3 rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6">
        <Skeleton className="h-5 w-32" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-20 w-full" radius="xl" />
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <Skeleton className="h-6 w-36" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs"
            >
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-6 w-28" />
                <Skeleton className="h-2 w-full" radius="full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MissingState() {
  return (
    <div className="shop-container py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
      <div className="mx-auto max-w-xl rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
        <EmptyBlock
          icon="zap"
          title="活动不存在或已下线"
          description="该活动可能已结束、被删除或链接有误，去看看其他正在进行的活动吧。"
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/activities"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                查看其他活动
              </Link>
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                返回首页
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}

function ActivityItemCard({
  item,
  activity,
  phase,
  onTrackClick,
}: {
  item: ActivityItemDto;
  activity: ActivityDto;
  phase: ActivityPhase;
  onTrackClick: () => void;
}) {
  const unavailable = item.skuStatus !== 1;
  const soldOut = !unavailable && item.activityStock > 0 && item.stockAvailable <= 0;
  const blocked = unavailable || soldOut;
  const originalPrice = item.originalPrice || '0';
  const activityPrice = item.activityPrice || '0';
  const discountText = formatActivityDiscount(activityPrice, originalPrice);
  const savings = formatActivitySavings(activityPrice, originalPrice);
  const limit = item.limitPerUser;
  const stock = item.activityStock;
  const sold = item.soldCount;
  const available = item.stockAvailable;
  const progress =
    stock > 0 ? Math.min(100, Math.max(0, Math.round((sold / stock) * 100))) : null;
  const lowStock = !blocked && stock > 0 && available > 0 && available <= 10;

  const coverBadge =
    activity.type === 3
      ? { label: '限量秒杀', tone: 'danger' as Tone, icon: 'zap' as const }
      : activity.type === 4
        ? { label: '新人专享', tone: 'info' as Tone, icon: 'star' as const }
        : activity.type === 0
          ? { label: '限时折扣', tone: 'brand' as Tone, icon: 'clock' as const }
          : null;

  return (
    <Link
      href={`/product/${item.productId}`}
      onClick={onTrackClick}
      aria-label={`查看活动商品 ${item.productName || item.skuName || item.productId}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle focus-visible:outline-none"
    >
      <div className="relative aspect-square overflow-hidden bg-ink-100">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.productName || item.skuName || '活动商品'}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={cn(
              'h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none',
              blocked && 'opacity-75 grayscale-[35%]',
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-300">
            <Icon name="package" size={40} strokeWidth={1.4} />
          </div>
        )}

        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
          {coverBadge ? (
            <Tag tone={coverBadge.tone} variant="solid" size="sm" icon={coverBadge.icon}>
              {coverBadge.label}
            </Tag>
          ) : null}
          {discountText ? (
            <Tag tone="warning" variant="solid" size="sm">
              {discountText}
            </Tag>
          ) : null}
        </div>

        {unavailable ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-900/45">
            <span className="rounded-full bg-ink-900/85 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm backdrop-blur-sm">
              商品已下架
            </span>
          </div>
        ) : soldOut ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-900/45">
            <span className="rounded-full bg-ink-900/85 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm backdrop-blur-sm">
              本场已抢光
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <h3 className="line-clamp-2 min-h-[2.6em] text-sm leading-snug font-semibold text-ink-900 transition-colors group-hover:text-brand-700 sm:text-[15px]">
          {item.productName || '活动商品'}
        </h3>
        {item.skuName ? (
          <p className="mt-1 line-clamp-1 text-xs text-ink-500">规格：{item.skuName}</p>
        ) : null}

        <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2">
          <PriceText price={activityPrice} originalPrice={originalPrice} size="md" />
          {savings ? (
            <span className="inline-flex items-center rounded-md bg-danger-50 px-1.5 py-0.5 text-[11px] font-semibold text-danger-700">
              立省 ¥{savings}
            </span>
          ) : null}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {limit > 0 ? (
            <Tag tone="warning" variant="soft" size="sm" icon="users">
              每人限购 {limit} 件
            </Tag>
          ) : (
            <Tag tone="neutral" variant="soft" size="sm">
              不限购
            </Tag>
          )}
          {activity.type === 3 ? (
            <Tag tone="danger" variant="soft" size="sm" icon="zap">
              限量秒杀 · 先到先得
            </Tag>
          ) : null}
          {activity.type === 4 ? (
            <Tag tone="info" variant="soft" size="sm" icon="star">
              新人专享价
            </Tag>
          ) : null}
          {activity.type === 0 ? (
            <Tag tone="brand" variant="soft" size="sm" icon="clock">
              限时特惠
            </Tag>
          ) : null}
        </div>

        <div className="mt-3 border-t border-ink-100 pt-3">
          {stock > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-500">
                <span>
                  {blocked ? '活动库存已抢光' : `已抢 ${sold.toLocaleString('zh-CN')} / ${stock.toLocaleString('zh-CN')} 件`}
                </span>
                <span
                  className={cn(
                    'tabular-nums',
                    blocked ? 'text-ink-400' : lowStock ? 'font-semibold text-danger-600' : 'text-ink-600',
                  )}
                >
                  {blocked ? '剩 0 件' : `剩 ${available.toLocaleString('zh-CN')} 件`}
                </span>
              </div>
              <div
                className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink-100"
                role="progressbar"
                aria-label="活动库存进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress ?? 0}
              >
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    blocked
                      ? 'bg-ink-400'
                      : progress !== null && progress >= 80
                        ? 'bg-danger-500'
                        : 'bg-brand-500',
                  )}
                  style={{ width: `${Math.max(progress ?? 0, 4)}%` }}
                />
              </div>
            </>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-success-600">
              <Icon name="check-circle" size={13} />
              库存充足，不限量
            </p>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs">
          <span
            className={cn(
              'min-w-0 font-medium',
              unavailable || soldOut
                ? 'text-ink-400'
                : lowStock
                  ? 'text-danger-600'
                  : 'text-ink-500',
            )}
          >
            {unavailable
              ? '商品已下架'
              : soldOut
                ? '本场已抢光，可查看商品其他规格'
                : lowStock
                  ? `仅剩 ${available} 件，抓紧抢购`
                  : phase === 'upcoming'
                    ? '开抢后可用活动价购买'
                    : phase === 'ended'
                      ? '活动已结束'
                      : '点击查看商品详情'}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-600">
            查看商品
            <Icon
              name="arrow-right"
              size={13}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </span>
        </div>
      </div>
    </Link>
  );
}

function RuleSection({
  activity,
  phase,
}: {
  activity: ActivityDto;
  phase: ActivityPhase;
}) {
  const parsed = useMemo(() => parseActivityRule(activity.ruleJson), [activity.ruleJson]);
  const isReduce = activity.type === 1;
  const isGift = activity.type === 2;
  if (!isReduce && !isGift) return null;

  return (
    <section className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6">
      <div className="flex items-start gap-3 border-b border-ink-100 pb-4">
        <span
          className={cn(
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            isReduce ? 'bg-danger-50 text-danger-600' : 'bg-success-50 text-success-600',
          )}
        >
          <Icon name={isReduce ? 'ticket' : 'sparkles'} size={19} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-900">
            {isReduce ? '满减阶梯' : '满赠好礼'}
          </h2>
          <p className="mt-1 text-xs leading-5 text-ink-500">
            {isReduce
              ? '订单商品金额满足对应门槛自动立减，无需领取，可与优惠券叠加使用（以结算页为准）。'
              : '订单商品金额满足对应门槛即可获赠好礼，赠品随单发出，数量有限送完即止。'}
          </p>
        </div>
      </div>

      <div className="pt-4">
        {isReduce ? (
          parsed.reduceTiers.length > 0 ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {parsed.reduceTiers.map((tier, index) => (
                <li
                  key={`${tier.threshold}-${tier.discount}-${index}`}
                  className="relative flex items-center justify-between gap-3 overflow-hidden rounded-xl border border-danger-100 bg-gradient-to-r from-danger-50 via-surface to-brand-50 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-ink-500">满减阶梯 {index + 1}</p>
                    <p className="mt-0.5 text-lg font-bold text-ink-900 tabular-nums">
                      满 ¥{tier.threshold}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-lg bg-danger-600 px-3 py-1.5 text-sm font-bold text-white shadow-sm">
                    立减 ¥{tier.discount}
                  </span>
                </li>
              ))}
            </ul>
          ) : parsed.freeform.length > 0 ? (
            <div className="rounded-xl bg-ink-50 px-4 py-3 text-xs leading-6 whitespace-pre-wrap text-ink-600">
              {parsed.freeform.join('\n')}
            </div>
          ) : (
            <p className="text-sm text-ink-500">满足活动门槛即可自动立减，具体以结算页展示为准。</p>
          )
        ) : parsed.giftTiers.length > 0 ? (
          <ul className="space-y-3">
            {parsed.giftTiers.map((tier, index) => (
              <li
                key={`${tier.threshold}-${index}`}
                className="rounded-xl border border-success-100 bg-success-50/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-lg bg-success-600 px-2.5 py-1 text-xs font-semibold text-white">
                    {tier.threshold ? `满 ¥${tier.threshold}` : '满额赠礼'}
                  </span>
                  <span className="text-xs text-ink-600">即可获赠</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {tier.gifts.map((gift, giftIndex) => (
                    <Tag
                      key={`${gift}-${giftIndex}`}
                      tone="success"
                      variant="soft"
                      icon="sparkles"
                    >
                      {gift}
                    </Tag>
                  ))}
                </div>
                {tier.notes.length > 0 ? (
                  <p className="mt-2 text-[11px] leading-4 text-ink-500">
                    {tier.notes.join(' · ')}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : parsed.freeform.length > 0 ? (
          <div className="rounded-xl bg-ink-50 px-4 py-3 text-xs leading-6 whitespace-pre-wrap text-ink-600">
            {parsed.freeform.join('\n')}
          </div>
        ) : (
          <p className="text-sm text-ink-500">赠品清单与门槛以活动结算页展示为准。</p>
        )}
      </div>

      {isReduce && phase === 'active' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-xs text-brand-700">
          <Icon name="info" size={14} />
          满减优惠将在结算时按商品金额自动计算，与其他优惠的叠加规则以结算页为准。
        </div>
      ) : null}
    </section>
  );
}

export interface ActivityDetailViewProps {
  /** 路由参数中的活动 ID（原始字符串） */
  id: string;
}

/**
 * 活动详情页：
 * - Hero 展示封面、类型、时间、倒计时与状态（未开始 / 进行中 / 已结束）；
 * - 满减/满赠解析 ruleJson 展示阶梯或赠品；
 * - 单品活动展示 SKU 网格（原价/活动价/折扣/库存进度/限购/秒杀提示）；
 * - 进入页面静默上报 exposure，点击商品跳转商品详情前静默上报 click。
 */
export function ActivityDetailView({ id }: ActivityDetailViewProps) {
  const numericId = Number(id);
  const validId = /^\d+$/.test(id) && Number.isSafeInteger(numericId) && numericId > 0;

  const activityQuery = useQuery({
    queryKey: queryKeys.activity(id),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/activities/{id}', {
          params: { path: { id: numericId } },
        }),
      ),
    enabled: validId,
  });

  const activity = activityQuery.data;
  const trackedRef = useRef<number | null>(null);
  const [, setClockTick] = useState(0);
  const refreshPhase = () => setClockTick((tick) => tick + 1);

  // 进入活动详情后上报一次曝光（静默失败）
  useEffect(() => {
    if (!activity) return;
    if (trackedRef.current === activity.id) return;
    trackedRef.current = activity.id;
    trackActivityAction(activity.id, 'exposure');
  }, [activity]);

  if (!validId) {
    return <MissingState />;
  }

  if (activityQuery.isLoading && !activity) {
    return <DetailSkeleton />;
  }

  if (activityQuery.isError && !activity) {
    const notFound = activityQuery.error instanceof ApiError && activityQuery.error.status === 404;
    return (
      <div className="shop-container space-y-5 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
        <BackToList />
        {notFound ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
            <EmptyBlock
              icon="zap"
              title="活动不存在或已下线"
              description="该活动可能已结束、被删除或链接有误，去看看其他正在进行的活动吧。"
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Link
                    href="/activities"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    查看其他活动
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    返回首页
                  </Link>
                </div>
              }
            />
          </div>
        ) : (
          <>
            <MarketingQueryError
              title="活动加载失败"
              message={getErrorMessage(activityQuery.error)}
              onRetry={() => void activityQuery.refetch()}
              retrying={activityQuery.isFetching}
            />
            <div className="text-center">
              <Link
                href="/activities"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
              >
                <Icon name="arrow-left" size={14} />
                返回活动列表
              </Link>
            </div>
          </>
        )}
      </div>
    );
  }

  if (!activity) {
    return <MissingState />;
  }

  const phase = getActivityPhase(activity.startAt, activity.endAt, Date.now());
  const phaseMeta = PHASE_META[phase];
  const typeMeta = getActivityTypeMeta(activity.type);
  const items = activity.items ?? [];
  const coverUrl = activity.coverUrl?.trim();
  const isRuleActivity = activity.type === 1 || activity.type === 2;
  const noItemsHint =
    activity.type === 1
      ? {
          title: '全场满减，无需挑选指定商品',
          description: '活动期间购买全场商品，订单金额满足满减阶梯即可自动立减，可与优惠券叠加使用。',
          cta: '去选购商品',
          icon: 'ticket' as const,
        }
      : activity.type === 2
        ? {
            title: '全场满赠，满额即赠好礼',
            description: '活动期间购买全场商品，订单金额满足门槛即可获赠对应好礼，赠品随单发出，数量有限。',
            cta: '去选购商品',
            icon: 'sparkles' as const,
          }
        : {
            title: '活动商品准备中',
            description: '运营同学正在上架活动商品，请稍后再来查看，或先逛逛其他活动。',
            cta: '查看其他活动',
            icon: 'package' as const,
          };

  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      <BackToList />

      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-ink-900 text-white shadow-card sm:rounded-3xl">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            loading="eager"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div
            aria-hidden="true"
            className={cn(
              'absolute inset-0 bg-gradient-to-br',
              activity.type === 1
                ? 'from-danger-600 via-brand-600 to-brand-800'
                : activity.type === 2
                  ? 'from-success-600 via-info-600 to-info-700'
                  : activity.type === 3
                    ? 'from-warning-500 via-brand-500 to-danger-700'
                    : activity.type === 4
                      ? 'from-info-500 via-info-600 to-brand-700'
                      : 'from-brand-500 via-brand-600 to-brand-800',
            )}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-ink-950/90 via-ink-950/70 to-ink-950/25"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 right-10 h-56 w-56 rounded-full bg-white/10 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-brand-400/20 blur-3xl"
        />

        <div className="relative max-w-3xl p-5 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge meta={typeMeta} variant="solid" size="md" dot={false} />
            <StatusBadge
              label={phaseMeta.label}
              tone={phaseMeta.tone}
              variant="solid"
              size="md"
            />
            {activity.limitPerUser > 0 ? (
              <span className="inline-flex h-6 items-center gap-1 rounded-lg border border-white/30 bg-white/10 px-2 text-xs font-medium text-white backdrop-blur-sm">
                <Icon name="users" size={12} />
                每人限购 {activity.limitPerUser} 件
              </span>
            ) : null}
            {activity.type === 3 && phase === 'active' ? (
              <Tag tone="danger" variant="solid" size="md" icon="zap">
                秒杀进行中
              </Tag>
            ) : null}
          </div>

          <h1 className="mt-3 text-2xl leading-tight font-bold tracking-tight sm:text-3xl lg:text-4xl">
            {activity.name}
          </h1>

          {activity.description ? (
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/85 sm:text-base">
              {activity.description}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/80 sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="clock" size={15} />
              {formatDateTime(activity.startAt)} 至 {formatDateTime(activity.endAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="receipt" size={15} />
              活动编号 {activity.activityNo}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {phase === 'active' ? (
              <div className="inline-flex items-center rounded-xl bg-surface px-3 py-2 text-ink-900 shadow-sm">
                <Countdown target={activity.endAt} prefix="距结束" onEnd={refreshPhase} />
              </div>
            ) : phase === 'upcoming' ? (
              <>
                <div className="inline-flex items-center rounded-xl bg-surface px-3 py-2 text-ink-900 shadow-sm">
                  <Countdown target={activity.startAt} prefix="距开始" onEnd={refreshPhase} />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-warning-500/90 px-3 py-2 text-sm font-medium text-white">
                  <Icon name="clock" size={15} />
                  活动未开始，敬请期待
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-sm font-medium text-white">
                <Icon name="check-circle" size={15} />
                活动已结束
              </span>
            )}
          </div>
        </div>
      </section>

      {/* 未开始 / 已结束提示 */}
      {phase === 'upcoming' ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-warning-200 bg-warning-50 px-4 py-3 text-xs leading-5 text-warning-700 sm:text-sm"
        >
          <Icon name="clock" size={16} className="mt-0.5 shrink-0" />
          <span>
            活动将于 <strong className="font-semibold">{formatDateTime(activity.startAt)}</strong>{' '}
            开始，当前可提前查看活动商品与规则，开抢后活动价格方可生效。
          </span>
        </div>
      ) : phase === 'ended' ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-ink-200 bg-ink-100/80 px-4 py-3 text-xs leading-5 text-ink-700 sm:text-sm"
        >
          <Icon name="info" size={16} className="mt-0.5 shrink-0 text-ink-500" />
          <span>
            活动已于 <strong className="font-semibold">{formatDateTime(activity.endAt)}</strong>{' '}
            结束，活动价格不再生效，点击商品可查看当前售价；去看看其他正在进行的活动吧。
          </span>
        </div>
      ) : null}

      {/* 满减 / 满赠规则 */}
      <RuleSection activity={activity} phase={phase} />

      {/* 活动商品 / 全场活动提示 */}
      {items.length > 0 ? (
        <section className="space-y-4">
          <SectionTitle
            as="h2"
            title={isRuleActivity ? '参与活动商品' : '活动商品'}
            subtitle={`共 ${items.length} 件活动商品，点击可进入商品详情页选择规格购买`}
          />
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <li key={item.id} className="min-w-0">
                <ActivityItemCard
                  item={item}
                  activity={activity}
                  phase={phase}
                  onTrackClick={() => trackActivityAction(activity.id, 'click')}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <div className="flex flex-col items-center px-6 py-10 text-center sm:py-12">
            <span
              className={cn(
                'inline-flex h-14 w-14 items-center justify-center rounded-2xl',
                activity.type === 1
                  ? 'bg-danger-50 text-danger-600'
                  : activity.type === 2
                    ? 'bg-success-50 text-success-600'
                    : 'bg-brand-50 text-brand-600',
              )}
            >
              <Icon name={noItemsHint.icon} size={26} strokeWidth={1.7} />
            </span>
            <h2 className="mt-4 text-base font-bold text-ink-900 sm:text-lg">
              {noItemsHint.title}
            </h2>
            <p className="mt-1.5 max-w-md text-xs leading-5 text-ink-500 sm:text-sm">
              {noItemsHint.description}
            </p>
            <Link
              href={isRuleActivity ? '/search' : '/activities'}
              className="mt-5 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              {noItemsHint.cta}
              <Icon name="arrow-right" size={15} />
            </Link>
          </div>
        </section>
      )}

      {/* 底部说明与快捷入口 */}
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-ink-200/70 bg-surface px-4 py-4 text-center shadow-xs sm:flex-row sm:justify-between sm:text-left">
        <p className="text-[11px] leading-5 text-ink-500 sm:text-xs">
          活动价格、库存与限购规则以下单结算页为准；活动商品售罄或下架时以商品详情页展示为准。
        </p>
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
          <Link
            href="/coupons"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="ticket" size={14} />
            去领券中心
          </Link>
          <Link
            href="/activities"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="zap" size={14} />
            更多活动
          </Link>
        </div>
      </div>
    </div>
  );
}

export default ActivityDetailView;
