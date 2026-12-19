import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Icon, IconButton, useToast } from '@sylvie/ui';
import { adminClient, apiCall } from '@/lib/api';
import { useAuthStore, type AdminInfo, type AdminProfile, type MenuNode } from '@/lib/auth';
import { findFirstAccessiblePath } from '@/lib/menu';
import { resolvePageMeta, type PageMeta } from '@/lib/page-meta';
import { ChangePasswordModal } from './ChangePasswordModal';
import { SidebarContent } from './SidebarContent';

const EMPTY_MENUS: MenuNode[] = [];

function AdminAvatar({ admin }: { admin: AdminInfo | null }) {
  const name = admin?.nickname || admin?.username || '管理员';
  const initial = name.trim().charAt(0).toUpperCase() || 'A';

  if (admin?.avatarUrl) {
    return (
      <img
        src={admin.avatarUrl}
        alt=""
        className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-ink-200"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600 text-xs font-semibold text-white"
    >
      {initial}
    </span>
  );
}

function Breadcrumb({ meta, homePath }: { meta: PageMeta; homePath: string }) {
  return (
    <nav aria-label="面包屑" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm text-ink-500">
        <li className="shrink-0">
          <Link
            to={homePath}
            aria-label="返回首页"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <Icon name="home" size={16} />
          </Link>
        </li>
        <li aria-hidden="true" className="shrink-0 text-ink-300">
          <Icon name="chevron-right" size={14} />
        </li>
        {meta.group ? (
          <>
            <li className="hidden shrink-0 text-ink-500 sm:block">{meta.group}</li>
            <li aria-hidden="true" className="hidden shrink-0 text-ink-300 sm:block">
              <Icon name="chevron-right" size={14} />
            </li>
          </>
        ) : null}
        <li className="min-w-0">
          <span
            aria-current="page"
            className="block truncate text-sm font-semibold text-ink-900"
            title={meta.title}
          >
            {meta.title}
          </span>
        </li>
      </ol>
    </nav>
  );
}

const DRAWER_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 后台整体布局：
 * - 桌面端左侧 236px 固定深色侧边栏；移动端折叠为左侧抽屉（Esc / 遮罩关闭、焦点陷阱）
 * - 顶栏：面包屑 + 修改密码 + 退出登录
 * - 内容区：max-w-admin（1440px），背景 surface-muted
 */
export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const admin = useAuthStore((state) => state.admin);
  const clearAuth = useAuthStore((state) => state.logout);
  const setAdmin = useAuthStore((state) => state.setAdmin);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  const meta = resolvePageMeta(location.pathname);
  const menus = admin?.menus ?? EMPTY_MENUS;
  const homePath = findFirstAccessiblePath(menus) || '/dashboard';
  const displayName = admin?.nickname || admin?.username || '管理员';

  // 静默同步最新资料 / 菜单权限（失败不阻塞页面，后端不可达时沿用本地会话）
  const meQuery = useQuery({
    queryKey: ['admin', 'auth', 'me'],
    queryFn: () => apiCall<AdminProfile>(adminClient.GET('/api/admin/auth/me')),
    staleTime: 5 * 60 * 1000,
    retry: false,
    enabled: Boolean(admin),
  });

  useEffect(() => {
    if (meQuery.data) setAdmin(meQuery.data);
  }, [meQuery.data, setAdmin]);

  useEffect(() => {
    document.title = `${meta.title} · Sylvie 商城管理后台`;
  }, [meta.title]);

  // 路由变化时关闭移动端抽屉
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // 移动端抽屉：锁定滚动、初始聚焦、Esc 关闭、Tab 焦点陷阱、关闭后恢复焦点
  useEffect(() => {
    if (!mobileOpen || typeof document === 'undefined') return;

    const previousActive =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      drawerRef.current?.focus({ preventScroll: true });
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const container = drawerRef.current;
      if (!container) return;

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(DRAWER_FOCUSABLE),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusables.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      if (previousActive && document.contains(previousActive)) {
        previousActive.focus({ preventScroll: true });
      }
    };
  }, [mobileOpen]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    const refreshToken = useAuthStore.getState().refreshToken;

    try {
      if (refreshToken) {
        await apiCall(
          adminClient.POST('/api/admin/auth/logout', {
            body: { refreshToken },
          }),
        );
      }
    } catch {
      // 退出接口失败不阻塞本地清理，避免用户被滞留在后台
    } finally {
      clearAuth();
      queryClient.clear();
      setLoggingOut(false);
      setMobileOpen(false);
      toast.success('已退出登录');
      navigate('/login', { replace: true });
    }
  }, [clearAuth, loggingOut, navigate, queryClient, toast]);

  return (
    <div className="min-h-dvh bg-surface-muted">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[80] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-600 focus:shadow-popover focus:ring-2 focus:ring-brand-500/40 focus:outline-none"
      >
        跳到主要内容
      </a>

      {/* 桌面端固定侧边栏 */}
      <aside
        aria-label="侧边栏"
        className="fixed inset-y-0 left-0 z-40 hidden w-[236px] lg:block"
      >
        <SidebarContent
          menus={menus}
          onNavigate={() => setMobileOpen(false)}
          onLogout={() => void handleLogout()}
          logoutLoading={loggingOut}
        />
      </aside>

      {/* 移动端左侧抽屉 */}
      {mobileOpen
        ? createPortal(
            <div className="fixed inset-0 z-50 lg:hidden">
              <div
                aria-hidden="true"
                onClick={() => setMobileOpen(false)}
                className="absolute inset-0 animate-fade-in bg-overlay backdrop-blur-[2px] motion-reduce:animate-none"
              />
              <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label="导航菜单"
                tabIndex={-1}
                className="animate-admin-slide-in-left relative z-10 h-full w-[264px] max-w-[86vw] shadow-modal focus:outline-none"
              >
                <SidebarContent
                  menus={menus}
                  onNavigate={() => setMobileOpen(false)}
                  onLogout={() => void handleLogout()}
                  logoutLoading={loggingOut}
                  showCloseButton
                  onClose={() => setMobileOpen(false)}
                />
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* 右侧主区域 */}
      <div className="flex min-h-dvh flex-col lg:pl-[236px]">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-ink-200/70 bg-surface/90 px-4 backdrop-blur-md sm:gap-3 sm:px-6">
          <IconButton
            icon="menu"
            label="打开导航菜单"
            variant="ghost"
            size="md"
            onClick={() => setMobileOpen(true)}
            className="lg:hidden"
          />

          <div className="min-w-0 flex-1">
            <Breadcrumb meta={meta} homePath={homePath} />
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="mr-1 hidden items-center gap-2 md:flex">
              <AdminAvatar admin={admin} />
              <span
                className="max-w-[120px] truncate text-sm font-medium text-ink-700"
                title={displayName}
              >
                {displayName}
              </span>
            </div>

            <Button
              variant="ghost"
              size="sm"
              aria-label="修改密码"
              leftIcon={<Icon name="shield" size={16} />}
              onClick={() => setPasswordOpen(true)}
            >
              <span className="hidden sm:inline">修改密码</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              aria-label="退出登录"
              leftIcon={<Icon name="logout" size={16} />}
              loading={loggingOut}
              onClick={() => void handleLogout()}
            >
              <span className="hidden sm:inline">退出登录</span>
            </Button>
          </div>
        </header>

        <main id="admin-main" tabIndex={-1} className="flex-1 focus:outline-none">
          <div className="mx-auto w-full max-w-admin p-5 sm:p-6">
            <Outlet />
          </div>
        </main>
      </div>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}

export default AdminLayout;
