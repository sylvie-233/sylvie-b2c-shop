'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime, getOrderStatusMeta, getPayStatusMeta } from '@sylvie/shared';
import {
  Button,
  Icon,
  PriceText,
  Skeleton,
  StatusBadge,
  type IconName,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { SectionTitle } from '@/components/common/SectionTitle';
import { portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { getOrderStatusCount, memberKeys } from './query-keys';
import { MemberQueryError } from './ui';

interface QuickEntry {
  href: string;
  label: string;
  description: string;
  icon: IconName;
  iconClass: string;
  bgClass: string;
}

const QUICK_ENTRIES: ReadonlyArray<QuickEntry> = [
  {
    href: '/member/addresses',
    label: '收货地址',
    description: '管理常用地址',
    icon: 'map-pin',
    iconClass: 'text-brand-600',
    bgClass: 'bg-brand-50',
  },
  {
    href: '/member/favorites',
    label: '我的收藏',
    description: '心仪好物随时看',
    icon: 'heart',
    iconClass: 'text-danger-600',
    bgClass: 'bg-danger-50',
  },
  {
    href: '/member/footprints',
    label: '我的足迹',
    description: '找回浏览过的商品',
    icon: 'history',
    iconClass: 'text-info-600',
    bgClass: 'bg-info-50',
  },
  {
    href: '/member/points',
    label: '我的积分',
    description: '积分抵现与明细',
    icon: 'star',
    iconClass: 'text-warning-600',
    bgClass: 'bg-warning-50',
  },
  {
    href: '/member/coupons',
    label: '我的优惠券',
    description: '查看可用与过期券',
    icon: 'ticket',
    iconClass: 'text-brand-600',
    bgClass: 'bg-brand-50',
  },
  {
    href: '/coupons',
    label: '领券中心',
    description: '每日领专属好券',
    icon: 'sparkles',
    iconClass: 'text-success-600',
    bgClass: 'bg-success-50',
  },
  {
    href: '/activities',
    label: '限时活动',
    description: '秒杀满减不错过',
    icon: 'zap',
    iconClass: 'text-danger-600',
    bgClass: 'bg-danger-50',
  },
  {
    href: '/help',
    label: '帮助中心',
    description: '购物问题快速解答',
    icon: 'book-open',
    iconClass: 'text-ink-600',
    bgClass: 'bg-ink-100',
  },
];

interface StatCardConfig {
  key: string;
  label: string;
  hint: string;
  href: string;
  icon: IconName;
  iconClass: string;
  bgClass: string;
  /** 对应接口加载失败时为 null，展示占位「—」而非误导性的 0 */
  value: number | null;
}

export function MemberOverview() {
  const authMember = useAuthStore((state) => state.member);

  const profileQuery = useQuery({
    queryKey: queryKeys.memberProfile,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/profile')),
  });

  const countsQuery = useQuery({
    queryKey: memberKeys.orderCounts,
    queryFn: () => apiCall(portalClient.GET('/api/portal/orders/counts')),
  });

  const unreadQuery = useQuery({
    queryKey: memberKeys.unreadCount,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/messages/unread-count')),
  });

  const couponsQuery = useQuery({
    queryKey: queryKeys.memberCoupons({ status: 0 }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/coupons/my', {
          params: { query: { status: 0 } },
        }),
      ),
  });

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders({ page: 1, size: 3 }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/orders', {
          params: { query: { page: 1, size: 3 } },
        }),
      ),
  });

  const profile = profileQuery.data ?? authMember;
  const profileLoading = profileQuery.isLoading && !profile;
  const profileError = profileQuery.isError && !profile;

  const unreadCount = unreadQuery.data?.count ?? 0;
  const couponCount = couponsQuery.data?.length ?? 0;
  const points = profile?.pointsBalance ?? 0;
  const statusMap = countsQuery.data?.status;
  const countsUnavailable = countsQuery.isError && !countsQuery.data;
  const unreadUnavailable = unreadQuery.isError && !unreadQuery.data;
  const couponsUnavailable = couponsQuery.isError && !couponsQuery.data;
  const pointsUnavailable = profileError;

  const stats: StatCardConfig[] = [
    {
      key: 'unpaid',
      label: '待付款',
      hint: '待支付订单',
      href: '/orders?status=0',
      icon: 'wallet',
      iconClass: 'text-warning-600',
      bgClass: 'bg-warning-50',
      value: countsUnavailable ? null : getOrderStatusCount(statusMap, 0),
    },
    {
      key: 'unshipped',
      label: '待发货',
      hint: '等待商家发货',
      href: '/orders?status=1',
      icon: 'package',
      iconClass: 'text-info-600',
      bgClass: 'bg-info-50',
      value: countsUnavailable ? null : getOrderStatusCount(statusMap, 1),
    },
    {
      key: 'unreceived',
      label: '待收货',
      hint: '包裹运输中',
      href: '/orders?status=2',
      icon: 'truck',
      iconClass: 'text-brand-600',
      bgClass: 'bg-brand-50',
      value: countsUnavailable ? null : getOrderStatusCount(statusMap, 2),
    },
    {
      key: 'unread',
      label: '未读消息',
      hint: '订单与系统通知',
      href: '/member/messages',
      icon: 'bell',
      iconClass: 'text-danger-600',
      bgClass: 'bg-danger-50',
      value: unreadUnavailable ? null : unreadCount,
    },
    {
      key: 'coupons',
      label: '可用优惠券',
      hint: '结算时直接抵扣',
      href: '/member/coupons',
      icon: 'ticket',
      iconClass: 'text-brand-600',
      bgClass: 'bg-brand-50',
      value: couponsUnavailable ? null : couponCount,
    },
    {
      key: 'points',
      label: '可用积分',
      hint: '积分可抵扣现金',
      href: '/member/points',
      icon: 'star',
      iconClass: 'text-success-600',
      bgClass: 'bg-success-50',
      value: pointsUnavailable ? null : points,
    },
  ];

  const statsLoading =
    (profileQuery.isLoading && !profileQuery.data) ||
    (countsQuery.isLoading && !countsQuery.data) ||
    (unreadQuery.isLoading && !unreadQuery.data) ||
    (couponsQuery.isLoading && !couponsQuery.data);
  const statsError =
    countsQuery.isError || unreadQuery.isError || couponsQuery.isError;
  const statsRetrying =
    countsQuery.isFetching || unreadQuery.isFetching || couponsQuery.isFetching;

  const retryStats = () => {
    if (countsQuery.isError) void countsQuery.refetch();
    if (unreadQuery.isError) void unreadQuery.refetch();
    if (couponsQuery.isError) void couponsQuery.refetch();
  };

  const displayName = profile?.nickname?.trim() || profile?.maskedMobile || 'Sylvie 会员';
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? 'S';
  const displayMobile = profile?.maskedMobile || profile?.mobile || '';
  const level = profile?.level ?? 1;
  const recentOrders = ordersQuery.data?.list ?? [];

  return (
    <div className="space-y-5 sm:space-y-6">
      <h1 className="sr-only">会员中心</h1>

      {/* 用户卡 */}
      {profileError ? (
        <MemberQueryError
          title="个人资料加载失败"
          message="暂时无法获取您的会员信息，请稍后重试。"
          onRetry={() => void profileQuery.refetch()}
          retrying={profileQuery.isFetching}
        />
      ) : profileLoading ? (
        <div className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs sm:rounded-3xl">
          <div className="h-24 animate-pulse bg-gradient-to-r from-brand-100 via-brand-50 to-warning-50" />
          <div className="-mt-10 px-5 pb-5 sm:px-7 sm:pb-6">
            <div className="flex flex-wrap items-end gap-4">
              <Skeleton className="h-20 w-20 shrink-0 ring-4 ring-surface" radius="full" />
              <div className="min-w-0 flex-1 space-y-2 pb-1">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-3 w-52" />
              </div>
              <Skeleton className="h-10 w-28" radius="xl" />
            </div>
          </div>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-brand-100/80 bg-surface shadow-xs sm:rounded-3xl">
          <div className="relative h-24 overflow-hidden bg-gradient-to-r from-brand-500 via-brand-400 to-warning-500 sm:h-28">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 right-10 h-32 w-32 rounded-full bg-white/15 blur-2xl"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-warning-200/30 blur-2xl"
            />
            <p className="absolute top-4 right-5 hidden text-xs font-semibold tracking-[0.2em] text-white/75 uppercase sm:block">
              MEMBER CENTER
            </p>
          </div>
          <div className="relative -mt-10 px-4 pb-5 sm:px-7 sm:pb-6">
            <div className="flex flex-wrap items-end gap-4">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`${displayName} 的头像`}
                  loading="lazy"
                  decoding="async"
                  className="h-20 w-20 shrink-0 rounded-full object-cover shadow-card ring-4 ring-surface"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-2xl font-bold text-white shadow-card ring-4 ring-surface"
                >
                  {initial}
                </span>
              )}

              <div className="min-w-0 flex-1 pb-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-bold tracking-tight text-ink-900 sm:text-xl">
                    {displayName}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100">
                    <Icon name="star" size={11} />
                    Lv.{level} 会员
                  </span>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                  <span>{displayMobile || '已绑定手机号'}</span>
                  {profile?.createdAt ? (
                    <span className="hidden sm:inline">
                      注册于 {formatDateTime(profile.createdAt).slice(0, 10)}
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <div className="flex flex-1 items-center gap-2 rounded-xl bg-ink-50 px-3 py-2 sm:flex-none">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-warning-50 text-warning-600">
                    <Icon name="star" size={16} />
                  </span>
                  <div className="leading-tight">
                    <p className="text-[10px] text-ink-500">可用积分</p>
                    <p className="text-sm font-bold text-ink-900 tabular-nums">
                      {points.toLocaleString('zh-CN')}
                    </p>
                  </div>
                </div>
                <Link
                  href="/member/profile"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  <Icon name="edit" size={15} />
                  编辑资料
                </Link>
                <Link
                  href="/member/security"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  <Icon name="shield" size={15} />
                  账户安全
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 统计卡 */}
      <section aria-labelledby="member-stats-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="member-stats-title" className="text-sm font-semibold text-ink-800">
            我的待办与资产
          </h2>
          {statsError ? (
            <Button
              variant="ghost"
              size="sm"
              loading={statsRetrying}
              onClick={retryStats}
              leftIcon={<Icon name="refresh" size={13} />}
            >
              部分数据加载失败，点击重试
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {stats.map((stat) => (
            <Link
              key={stat.key}
              href={stat.href}
              className="group flex flex-col rounded-2xl border border-ink-200/70 bg-surface p-3.5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none sm:p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'inline-flex h-9 w-9 items-center justify-center rounded-xl',
                    stat.bgClass,
                    stat.iconClass,
                  )}
                >
                  <Icon name={stat.icon} size={18} />
                </span>
                <Icon
                  name="arrow-right"
                  size={14}
                  className="text-ink-300 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand-500"
                />
              </div>
              <div className="mt-3">
                {statsLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : stat.value === null ? (
                  <p className="text-2xl leading-none font-bold text-ink-300">—</p>
                ) : (
                  <p className="text-2xl leading-none font-bold text-ink-900 tabular-nums">
                    {stat.value.toLocaleString('zh-CN')}
                  </p>
                )}
                <p className="mt-2 text-xs font-medium text-ink-700">{stat.label}</p>
                <p className="mt-0.5 text-[11px] leading-4 text-ink-400">{stat.hint}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 快捷入口 */}
      <section aria-labelledby="member-quick-title" className="space-y-3">
        <h2 id="member-quick-title" className="text-sm font-semibold text-ink-800">
          快捷入口
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {QUICK_ENTRIES.map((entry) => (
            <Link
              key={entry.href}
              href={entry.href}
              className="group flex items-center gap-3 rounded-2xl border border-ink-200/70 bg-surface p-3.5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <span
                className={cn(
                  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105',
                  entry.bgClass,
                  entry.iconClass,
                )}
              >
                <Icon name={entry.icon} size={19} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">
                  {entry.label}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-ink-500">
                  {entry.description}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 最近订单 */}
      <section aria-labelledby="member-orders-title" className="space-y-3">
        <SectionTitle
          id="member-orders-title"
          as="h2"
          title="最近订单"
          subtitle="查看最新订单状态与物流进度"
          moreHref="/orders"
          moreLabel="全部订单"
        />

        {ordersQuery.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-5 w-16" radius="full" />
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <Skeleton className="h-14 w-14 shrink-0" radius="xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton className="h-5 w-20" />
                </div>
              </div>
            ))}
          </div>
        ) : ordersQuery.isError ? (
          <MemberQueryError
            title="最近订单加载失败"
            message="暂时无法获取订单列表，请稍后重试。"
            onRetry={() => void ordersQuery.refetch()}
            retrying={ordersQuery.isFetching}
          />
        ) : recentOrders.length === 0 ? (
          <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
            <EmptyBlock
              icon="receipt"
              title="还没有订单"
              description="快去挑选心仪的好物，下单后可在这里查看订单进度。"
              actionLabel="去逛逛"
              actionHref="/search"
              size="sm"
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {recentOrders.map((order) => {
              const firstItem = order.items[0];
              const itemCount = order.items.length;
              return (
                <li key={order.orderNo}>
                  <Link
                    href={`/orders/${encodeURIComponent(order.orderNo)}`}
                    className="group block rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs transition duration-200 hover:border-brand-200 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 pb-3">
                      <div className="flex min-w-0 items-center gap-2 text-xs text-ink-500">
                        <Icon name="receipt" size={14} className="shrink-0 text-ink-400" />
                        <span className="truncate font-mono text-[11px] text-ink-600 sm:text-xs">
                          {order.orderNo}
                        </span>
                        <span aria-hidden="true" className="text-ink-300">
                          ·
                        </span>
                        <span className="shrink-0">{formatDateTime(order.createdAt)}</span>
                      </div>
                      <StatusBadge meta={getOrderStatusMeta(order.orderStatus)} />
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      {firstItem ? (
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
                          {firstItem.imageUrl ? (
                            <img
                              src={firstItem.imageUrl}
                              alt={firstItem.productName}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-ink-300">
                              <Icon name="package" size={22} />
                            </span>
                          )}
                        </div>
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-sm font-medium text-ink-900 group-hover:text-brand-700">
                          {firstItem?.productName || '订单商品'}
                        </p>
                        <p className="mt-1 line-clamp-1 text-xs text-ink-500">
                          {firstItem?.skuName || ''}
                          {itemCount > 1 ? ` 等 ${itemCount} 种商品` : ''}
                        </p>
                        <p className="mt-1 text-[11px] text-ink-400">
                          共 {order.totalQuantity} 件
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[10px] text-ink-400">实付金额</p>
                        <PriceText price={order.payAmount} size="sm" className="mt-0.5" />
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-2.5 text-xs">
                      <span className="text-ink-500">
                        {getPayStatusMeta(order.payStatus).label}
                        {order.actions.canCancel ? ' · 可取消' : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-brand-600">
                        查看详情
                        <Icon
                          name="arrow-right"
                          size={13}
                          className="transition-transform duration-200 group-hover:translate-x-0.5"
                        />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="pt-1 text-center text-[11px] text-ink-400">
        如需帮助，可前往{' '}
        <Link href="/help" className="font-medium text-brand-600 hover:text-brand-700">
          帮助中心
        </Link>{' '}
        或联系在线客服。
      </p>
    </div>
  );
}

export default MemberOverview;
