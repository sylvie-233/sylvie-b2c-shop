'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn } from '@sylvie/shared';
import { Button, Drawer, Icon, IconButton, useToast, type IconName } from '@sylvie/ui';
import { useCartBadgeCount } from '@/hooks/use-cart-count';
import { portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { CartBadge } from './CartBadge';

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { href: '/', label: '首页', icon: 'home' },
  { href: '/search', label: '全部商品', icon: 'grid' },
  { href: '/coupons', label: '领券中心', icon: 'ticket' },
  { href: '/activities', label: '限时活动', icon: 'zap' },
  { href: '/help', label: '帮助中心', icon: 'book-open' },
  { href: '/service', label: '客服中心', icon: 'headset' },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/search') {
    return (
      pathname === '/search' ||
      pathname.startsWith('/category') ||
      pathname.startsWith('/product')
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* -------------------------------------------------------------------------- */
/* 品牌 Logo                                                                   */
/* -------------------------------------------------------------------------- */

function BrandLogo({ onClick, className }: { onClick?: () => void; className?: string }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      aria-label="Sylvie 商城首页"
      className={cn(
        'group inline-flex shrink-0 items-center rounded-lg focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none',
        className,
      )}
    >
      <span className="text-[21px] leading-none font-black tracking-[-0.045em] text-brand-500 transition-colors group-hover:text-brand-600 sm:text-[24px]">
        Sylvie
      </span>
      <span
        aria-hidden="true"
        className="ml-0.5 inline-block h-2 w-2 rounded-full bg-brand-500 ring-2 ring-brand-100 group-hover:bg-brand-600"
      />
      <span className="ml-1.5 hidden text-[11px] font-medium tracking-wider text-ink-400 sm:inline">
        商城
      </span>
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* 搜索框                                                                      */
/* -------------------------------------------------------------------------- */

function HeaderSearch({
  onSubmitted,
  className,
}: {
  onSubmitted?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const inputId = useId();
  const [keyword, setKeyword] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = keyword.trim();
    router.push(query ? `/search?keyword=${encodeURIComponent(query)}` : '/search');
    onSubmitted?.();
  };

  return (
    <form role="search" onSubmit={handleSubmit} className={cn('relative w-full', className)}>
      <label htmlFor={inputId} className="sr-only">
        搜索商品
      </label>
      <input
        id={inputId}
        type="search"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        placeholder="搜索商品 / 品牌 / 分类"
        autoComplete="off"
        enterKeyHint="search"
        className="h-10 w-full rounded-full border border-ink-200 bg-ink-50/80 pr-16 pl-10 text-sm text-ink-900 transition-colors placeholder:text-ink-400 focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
      />
      <Icon
        name="search"
        size={16}
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400"
      />
      <button
        type="submit"
        aria-label="搜索"
        className="absolute top-1/2 right-1 inline-flex h-8 -translate-y-1/2 items-center gap-1 rounded-full bg-brand-500 px-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none sm:px-3"
      >
        <Icon name="search" size={14} strokeWidth={2.2} />
        <span className="hidden sm:inline">搜索</span>
      </button>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Header                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * 全站顶部导航：
 * - sticky 毛玻璃；
 * - 桌面端展示主导航 + 搜索框 + 购物车角标 + 用户菜单；
 * - lg 以下通过汉堡按钮打开 Drawer 导航，H5 不溢出、适配安全区。
 */
export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { count: cartCount } = useCartBadgeCount();

  const authHydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const member = useAuthStore((state) => state.member);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const ready = authHydrated;
  const isLoggedIn = Boolean(accessToken);
  const displayName =
    member?.nickname?.trim() || member?.maskedMobile || member?.mobile || 'Sylvie 会员';
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? 'S';

  // 路由变化时收起浮层
  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  // 用户菜单：点击外部关闭、Esc 关闭并归还焦点
  useEffect(() => {
    if (!userMenuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (userMenuRef.current && target && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setUserMenuOpen(false);
    setMobileOpen(false);
    setLoggingOut(true);

    const refreshToken = useAuthStore.getState().refreshToken;
    try {
      if (refreshToken) {
        await apiCall(
          portalClient.POST('/api/portal/auth/logout', {
            body: { refreshToken },
          }),
        );
      }
    } catch {
      // 服务端撤销失败不阻塞本地退出
    } finally {
      useAuthStore.getState().logout();
      queryClient.removeQueries({ queryKey: queryKeys.cartCount });
      queryClient.removeQueries({ queryKey: queryKeys.cart });
      setLoggingOut(false);
      toast.success('已退出登录');
      router.push('/');
    }
  }, [loggingOut, queryClient, router, toast]);

  const userArea = !ready ? (
    <div className="flex items-center gap-1" aria-hidden="true">
      <span className="hidden h-9 w-24 animate-pulse rounded-full bg-ink-200/60 sm:inline-block" />
      <span className="h-9 w-9 animate-pulse rounded-full bg-ink-200/60" />
    </div>
  ) : isLoggedIn ? (
    <div ref={userMenuRef} className="relative">
      <button
        ref={menuButtonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={userMenuOpen}
        aria-controls="header-user-menu"
        aria-label={`用户菜单：${displayName}`}
        onClick={() => setUserMenuOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setUserMenuOpen(true);
          }
        }}
        className="inline-flex h-10 items-center gap-1.5 rounded-full p-1 text-sm text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none sm:pr-2"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-bold text-white shadow-sm"
        >
          {initial}
        </span>
        <span className="hidden max-w-[5.5rem] truncate text-sm font-medium sm:inline">
          {displayName}
        </span>
        <Icon
          name="chevron-down"
          size={14}
          className={cn(
            'hidden text-ink-400 transition-transform duration-200 sm:block',
            userMenuOpen && 'rotate-180',
          )}
        />
      </button>

      {userMenuOpen ? (
        <div
          id="header-user-menu"
          role="menu"
          aria-label="用户菜单"
          className="absolute right-0 z-50 mt-2 w-56 origin-top-right animate-scale-in overflow-hidden rounded-2xl border border-ink-200/80 bg-surface p-1.5 shadow-popover"
        >
          <div className="px-2.5 pt-2 pb-2">
            <p className="truncate text-sm font-semibold text-ink-900">{displayName}</p>
            <p className="mt-0.5 truncate text-xs text-ink-500">
              {member?.maskedMobile || 'Sylvie 会员'}
            </p>
          </div>
          <div className="my-1 h-px bg-ink-100" aria-hidden="true" />
          <Link
            href="/member"
            role="menuitem"
            onClick={() => setUserMenuOpen(false)}
            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-ink-700 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:bg-brand-50 focus-visible:outline-none"
          >
            <Icon name="user" size={16} className="text-ink-400" />
            个人中心
          </Link>
          <Link
            href="/orders"
            role="menuitem"
            onClick={() => setUserMenuOpen(false)}
            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-ink-700 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:bg-brand-50 focus-visible:outline-none"
          >
            <Icon name="receipt" size={16} className="text-ink-400" />
            我的订单
          </Link>
          <div className="my-1 h-px bg-ink-100" aria-hidden="true" />
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-ink-700 transition-colors hover:bg-danger-50 hover:text-danger-700 focus-visible:bg-danger-50 focus-visible:outline-none disabled:opacity-60"
          >
            <Icon name="logout" size={16} className="text-ink-400" />
            {loggingOut ? '正在退出…' : '退出登录'}
          </button>
        </div>
      ) : null}
    </div>
  ) : (
    <Link
      href="/login"
      className="inline-flex h-9 items-center gap-1 rounded-full px-1.5 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none sm:gap-1.5 sm:px-3"
    >
      <Icon name="user" size={17} className="text-ink-500" />
      <span className="sm:hidden">登录</span>
      <span className="hidden sm:inline">登录 / 注册</span>
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/70 bg-surface/85 backdrop-blur-xl">
      <div className="shop-container flex h-16 items-center gap-2 sm:gap-3 lg:gap-4">
        <IconButton
          icon="menu"
          label="打开导航菜单"
          variant="ghost"
          size="md"
          onClick={() => setMobileOpen(true)}
          aria-expanded={mobileOpen}
          className="-ml-1.5 lg:hidden"
        />

        <BrandLogo />

        <nav aria-label="主导航" className="hidden items-center gap-0.5 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative inline-flex h-9 items-center rounded-lg px-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none xl:px-3',
                  active
                    ? 'text-ink-900'
                    : 'text-ink-600 hover:bg-ink-100/70 hover:text-ink-900',
                )}
              >
                {item.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 -bottom-[13px] h-0.5 rounded-full bg-brand-500 xl:inset-x-3"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="hidden min-w-0 flex-1 md:flex md:justify-center">
          <HeaderSearch className="w-full max-w-[22rem] lg:max-w-[16rem] xl:max-w-[22rem]" />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0 sm:gap-1.5 md:ml-0">
          <Link
            href="/search"
            aria-label="搜索商品"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none md:hidden"
          >
            <Icon name="search" size={20} />
          </Link>

          <Link
            href="/cart"
            aria-label={cartCount > 0 ? `购物车，共 ${cartCount} 件商品` : '购物车'}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="shopping-cart" size={21} />
            <CartBadge count={cartCount} className="absolute -top-0.5 -right-0.5" />
          </Link>

          {userArea}
        </div>
      </div>

      {/* 移动端导航抽屉 */}
      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={<BrandLogo onClick={() => setMobileOpen(false)} />}
        size="sm"
        aria-label="导航菜单"
        bodyClassName="flex flex-col gap-5 px-5 py-5"
      >
        <HeaderSearch onSubmitted={() => setMobileOpen(false)} />

        <nav aria-label="移动端导航" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                  active
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-ink-700 hover:bg-ink-50',
                )}
              >
                <span
                  className={cn(
                    'inline-flex h-8 w-8 items-center justify-center rounded-lg',
                    active ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-500',
                  )}
                >
                  <Icon name={item.icon} size={17} />
                </span>
                {item.label}
                <Icon name="chevron-right" size={15} className="ml-auto text-ink-300" />
              </Link>
            );
          })}
        </nav>

        <div className="rounded-2xl border border-ink-200/80 bg-ink-50/60 p-4">
          {!ready ? (
            <div className="space-y-2.5" aria-hidden="true">
              <span className="block h-4 w-28 animate-pulse rounded bg-ink-200/70" />
              <span className="block h-9 w-full animate-pulse rounded-xl bg-ink-200/70" />
            </div>
          ) : isLoggedIn ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-bold text-white"
                >
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-900">{displayName}</p>
                  <p className="truncate text-xs text-ink-500">
                    {member?.maskedMobile || '欢迎回来'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/member"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface text-xs font-medium text-ink-700 transition-colors hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  <Icon name="user" size={14} />
                  个人中心
                </Link>
                <Link
                  href="/orders"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface text-xs font-medium text-ink-700 transition-colors hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  <Icon name="receipt" size={14} />
                  我的订单
                </Link>
              </div>
              <Button
                variant="outline"
                size="md"
                fullWidth
                loading={loggingOut}
                onClick={handleLogout}
                leftIcon={<Icon name="logout" size={15} />}
              >
                退出登录
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold text-ink-900">登录 Sylvie 商城</p>
                <p className="mt-1 text-xs leading-5 text-ink-500">
                  登录后可同步购物车、查看订单与专属优惠。
                </p>
              </div>
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <Icon name="user" size={16} />
                登录 / 注册
              </Link>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-ink-400">正品保障 · 极速发货 · 7 天无理由退换</p>
      </Drawer>
    </header>
  );
}

export default Header;
