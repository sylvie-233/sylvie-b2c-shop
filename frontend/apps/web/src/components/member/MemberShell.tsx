'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn } from '@sylvie/shared';
import { Badge, Icon, Skeleton, type IconName } from '@sylvie/ui';
import { portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { memberKeys } from './query-keys';

interface MemberNavItem {
  href: string;
  label: string;
  icon: IconName;
  /** 自定义激活判断；默认精确匹配（href === pathname） */
  match: (pathname: string) => boolean;
}

const MEMBER_NAV: ReadonlyArray<MemberNavItem> = [
  {
    href: '/member',
    label: '个人中心',
    icon: 'user',
    match: (pathname) => pathname === '/member' || pathname.startsWith('/member/profile'),
  },
  {
    href: '/orders',
    label: '我的订单',
    icon: 'receipt',
    match: (pathname) => pathname === '/orders' || pathname.startsWith('/orders/'),
  },
  {
    href: '/member/addresses',
    label: '收货地址',
    icon: 'map-pin',
    match: (pathname) => pathname.startsWith('/member/addresses'),
  },
  {
    href: '/member/points',
    label: '我的积分',
    icon: 'star',
    match: (pathname) => pathname.startsWith('/member/points'),
  },
  {
    href: '/member/coupons',
    label: '我的优惠券',
    icon: 'ticket',
    match: (pathname) => pathname.startsWith('/member/coupons'),
  },
  {
    href: '/member/favorites',
    label: '我的收藏',
    icon: 'heart',
    match: (pathname) => pathname.startsWith('/member/favorites'),
  },
  {
    href: '/member/footprints',
    label: '我的足迹',
    icon: 'history',
    match: (pathname) => pathname.startsWith('/member/footprints'),
  },
  {
    href: '/member/messages',
    label: '消息中心',
    icon: 'bell',
    match: (pathname) => pathname.startsWith('/member/messages'),
  },
  {
    href: '/member/security',
    label: '账户安全',
    icon: 'shield',
    match: (pathname) => pathname.startsWith('/member/security'),
  },
];

function MemberAvatar({
  avatarUrl,
  nickname,
  size = 'md',
}: {
  avatarUrl?: string;
  nickname?: string;
  size?: 'sm' | 'md';
}) {
  const trimmed = (avatarUrl ?? '').trim();
  const displayName = (nickname ?? '').trim() || '会员';
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? 'S';
  const sizeClass = size === 'sm' ? 'h-10 w-10 text-sm' : 'h-14 w-14 text-lg';

  if (trimmed) {
    return (
      <img
        src={trimmed}
        alt={`${displayName} 的头像`}
        loading="lazy"
        decoding="async"
        className={cn('shrink-0 rounded-full object-cover ring-2 ring-surface shadow-sm', sizeClass)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 font-bold text-white shadow-sm ring-2 ring-surface',
        sizeClass,
      )}
    >
      {initial}
    </span>
  );
}

export interface MemberShellProps {
  children: ReactNode;
}

/**
 * 会员中心壳层：
 * - 桌面端（lg+）：左侧用户卡 + 纵向导航，右侧内容区；
 * - 移动端/平板：顶部用户卡 + 横向可滚动 tabs；
 * - 未读数徽标与个人资料在壳层统一查询，与子页共享缓存。
 */
export function MemberShell({ children }: MemberShellProps) {
  const pathname = usePathname();
  const accessToken = useAuthStore((state) => state.accessToken);
  const member = useAuthStore((state) => state.member);
  const setMember = useAuthStore((state) => state.setMember);

  const profileQuery = useQuery({
    queryKey: queryKeys.memberProfile,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/profile')),
    enabled: Boolean(accessToken),
  });

  const unreadQuery = useQuery({
    queryKey: memberKeys.unreadCount,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/messages/unread-count')),
    enabled: Boolean(accessToken),
  });

  useEffect(() => {
    if (profileQuery.data) {
      setMember(profileQuery.data);
    }
  }, [profileQuery.data, setMember]);

  const profile = profileQuery.data ?? member;
  const loadingProfile = profileQuery.isLoading && !profile;
  const unreadCount = unreadQuery.data?.count ?? 0;
  const displayName = profile?.nickname?.trim() || profile?.maskedMobile || 'Sylvie 会员';
  const level = profile?.level ?? 1;
  const points = profile?.pointsBalance ?? 0;
  const maskedMobile = profile?.maskedMobile || profile?.mobile || '';

  return (
    <div className="shop-container py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="grid gap-5 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-6">
        {/* 桌面端侧栏 */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-4">
            <section className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
              <div className="h-16 bg-gradient-to-r from-brand-500 via-brand-400 to-warning-500" />
              <div className="-mt-7 px-4 pb-4">
                {loadingProfile ? (
                  <div className="space-y-3">
                    <div className="flex items-end gap-3">
                      <Skeleton className="h-14 w-14 shrink-0" radius="full" />
                      <div className="flex-1 space-y-2 pb-1">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                    <Skeleton className="h-10 w-full" radius="xl" />
                  </div>
                ) : (
                  <>
                    <div className="flex items-end gap-3">
                      <MemberAvatar avatarUrl={profile?.avatarUrl} nickname={displayName} />
                      <div className="min-w-0 flex-1 pb-1">
                        <p className="truncate text-sm font-bold text-ink-900">{displayName}</p>
                        <p className="mt-0.5 truncate text-[11px] text-ink-500">
                          {maskedMobile || '欢迎回来'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3.5 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-brand-50 px-2.5 py-2">
                        <p className="text-[10px] text-brand-700/80">会员等级</p>
                        <p className="mt-0.5 text-sm font-bold text-brand-700 tabular-nums">
                          Lv.{level}
                        </p>
                      </div>
                      <div className="rounded-xl bg-ink-50 px-2.5 py-2">
                        <p className="text-[10px] text-ink-500">可用积分</p>
                        <p className="mt-0.5 text-sm font-bold text-ink-900 tabular-nums">
                          {points.toLocaleString('zh-CN')}
                        </p>
                      </div>
                    </div>
                    <Link
                      href="/member/profile"
                      className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      <Icon name="edit" size={14} />
                      编辑资料
                    </Link>
                  </>
                )}
              </div>
            </section>

            <nav
              aria-label="会员中心导航"
              className="rounded-2xl border border-ink-200/70 bg-surface p-2 shadow-xs"
            >
              <ul className="space-y-0.5">
                {MEMBER_NAV.map((item) => {
                  const active = item.match(pathname);
                  const isMessages = item.href === '/member/messages';
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                          active
                            ? 'bg-brand-50 font-semibold text-brand-700'
                            : 'font-medium text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                            active
                              ? 'bg-brand-500 text-white'
                              : 'bg-ink-100 text-ink-500 group-hover:bg-ink-200/70 group-hover:text-ink-700',
                          )}
                        >
                          <Icon name={item.icon} size={15} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {isMessages && unreadCount > 0 ? (
                          <Badge count={unreadCount} max={99} />
                        ) : null}
                        {active ? (
                          <Icon name="chevron-right" size={14} className="text-brand-500" />
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="rounded-2xl border border-ink-200/70 bg-gradient-to-br from-ink-50 to-brand-50/60 p-4 text-xs">
              <p className="font-semibold text-ink-800">需要帮助？</p>
              <p className="mt-1 leading-5 text-ink-500">购物、配送、售后常见问题可前往帮助中心查看。</p>
              <Link
                href="/help"
                className="mt-2.5 inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-800"
              >
                进入帮助中心
                <Icon name="arrow-right" size={13} />
              </Link>
            </div>
          </div>
        </aside>

        {/* 移动端/平板：用户摘要 + 横向 tabs */}
        <div className="space-y-4 lg:hidden">
          <section className="flex items-center gap-3 rounded-2xl border border-ink-200/70 bg-surface p-3.5 shadow-xs">
            {loadingProfile ? (
              <>
                <Skeleton className="h-10 w-10 shrink-0" radius="full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </>
            ) : (
              <>
                <MemberAvatar avatarUrl={profile?.avatarUrl} nickname={displayName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink-900">{displayName}</p>
                  <p className="mt-0.5 truncate text-xs text-ink-500">
                    Lv.{level} 会员 · 积分 {points.toLocaleString('zh-CN')}
                  </p>
                </div>
                <Link
                  href="/member/profile"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-ink-200 bg-surface px-2.5 text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  <Icon name="edit" size={13} />
                  编辑
                </Link>
              </>
            )}
          </section>

          <nav
            aria-label="会员中心导航"
            className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
          >
            {MEMBER_NAV.map((item) => {
              const active = item.match(pathname);
              const isMessages = item.href === '/member/messages';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                    active
                      ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                      : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300 hover:text-ink-900',
                  )}
                >
                  <Icon name={item.icon} size={14} />
                  {item.label}
                  {isMessages && unreadCount > 0 ? (
                    <span
                      className={cn(
                        'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums',
                        active ? 'bg-white text-brand-600' : 'bg-danger-500 text-white',
                      )}
                    >
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

export default MemberShell;
