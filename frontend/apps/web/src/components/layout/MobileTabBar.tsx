'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@sylvie/shared';
import { Icon, type IconName } from '@sylvie/ui';
import { useCartBadgeCount } from '@/hooks/use-cart-count';
import { useAuthStore } from '@/stores/auth';
import { CartBadge } from './CartBadge';

interface TabItem {
  key: string;
  href: string;
  label: string;
  icon: IconName;
  active: boolean;
  badge?: number;
}

/** H5 底部固定导航（md 以下显示）：首页 / 分类 / 购物车 / 我的，适配安全区。 */
export function MobileTabBar() {
  const pathname = usePathname();
  const accessToken = useAuthStore((state) => state.accessToken);
  const { count } = useCartBadgeCount();
  const isLoggedIn = Boolean(accessToken);

  const tabs: TabItem[] = [
    {
      key: 'home',
      href: '/',
      label: '首页',
      icon: 'home',
      active: pathname === '/',
    },
    {
      key: 'category',
      href: '/category/1',
      label: '分类',
      icon: 'grid',
      active: pathname.startsWith('/category'),
    },
    {
      key: 'cart',
      href: '/cart',
      label: '购物车',
      icon: 'shopping-cart',
      active: pathname.startsWith('/cart'),
      badge: count,
    },
    {
      key: 'mine',
      href: isLoggedIn ? '/member' : '/login',
      label: '我的',
      icon: 'user',
      active:
        pathname.startsWith('/member') ||
        pathname.startsWith('/orders') ||
        pathname.startsWith('/after-sales') ||
        pathname.startsWith('/login'),
    },
  ];

  return (
    <nav
      aria-label="底部导航"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200/80 bg-surface/95 shadow-[0_-8px_24px_-16px_rgba(12,10,9,0.35)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid h-14 max-w-md grid-cols-4">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.active ? 'page' : undefined}
              aria-label={tab.badge ? `${tab.label}，共 ${tab.badge} 件商品` : tab.label}
              className={cn(
                'relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:bg-brand-50 focus-visible:outline-none',
                tab.active ? 'text-brand-600' : 'text-ink-500 hover:text-ink-800',
              )}
            >
              <span className="relative inline-flex h-6 w-6 items-center justify-center">
                <Icon name={tab.icon} size={22} strokeWidth={tab.active ? 2.1 : 1.8} />
                {tab.badge ? (
                  <CartBadge count={tab.badge} className="absolute -top-1.5 -right-3" />
                ) : null}
              </span>
              <span>{tab.label}</span>
              {tab.active ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-7 rounded-full bg-brand-500"
                />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="h-[env(safe-area-inset-bottom)]" />
    </nav>
  );
}

export default MobileTabBar;
