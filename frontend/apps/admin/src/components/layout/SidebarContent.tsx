import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Icon, IconButton, cn } from '@sylvie/ui';
import { useAuthStore, type MenuNode } from '@/lib/auth';
import {
  findFirstAccessiblePath,
  hasMenuChildren,
  isGroupActive,
  isMenuActive,
  resolveMenuIcon,
  sortMenuTree,
} from '@/lib/menu';

export interface SidebarContentProps {
  /** 后端下发的菜单树 */
  menus: MenuNode[];
  /** 点击导航项后回调（移动端用于关闭抽屉） */
  onNavigate?: () => void;
  onLogout: () => void;
  logoutLoading?: boolean;
  /** 移动端抽屉展示关闭按钮 */
  showCloseButton?: boolean;
  onClose?: () => void;
}

const ITEM_BASE =
  'group relative flex w-full items-center gap-3 rounded-xl font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/70';
const ITEM_ACTIVE =
  'bg-gradient-to-r from-brand-500/25 via-brand-500/10 to-transparent text-white';
const ITEM_IDLE = 'text-ink-400 hover:bg-white/[0.06] hover:text-ink-100';

function ActiveBar() {
  return (
    <span
      aria-hidden="true"
      className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-500"
    />
  );
}

/**
 * 深色侧边栏内容：品牌区 + 后端菜单树 + 底部管理员信息与退出。
 * 桌面端固定展示，移动端复用于左侧抽屉。
 */
export function SidebarContent({
  menus,
  onNavigate,
  onLogout,
  logoutLoading = false,
  showCloseButton = false,
  onClose,
}: SidebarContentProps) {
  const location = useLocation();
  const admin = useAuthStore((state) => state.admin);

  const sortedMenus = useMemo(() => sortMenuTree(menus), [menus]);
  const homePath = useMemo(
    () => findFirstAccessiblePath(sortedMenus) || '/dashboard',
    [sortedMenus],
  );

  const activeParentIds = useMemo(
    () =>
      sortedMenus
        .filter((menu) => hasMenuChildren(menu) && isGroupActive(location.pathname, menu))
        .map((menu) => menu.id),
    [sortedMenus, location.pathname],
  );

  // 默认展开当前分组；路由进入其它分组时自动展开
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set(activeParentIds));
  useEffect(() => {
    setExpandedIds((prev) => {
      if (activeParentIds.every((id) => prev.has(id))) return prev;
      const next = new Set(prev);
      for (const id of activeParentIds) next.add(id);
      return next;
    });
  }, [activeParentIds]);

  const toggleGroup = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const displayName = admin?.nickname || admin?.username || '管理员';
  const roleLabel = admin?.isSuper ? '超级管理员' : '管理员';
  const accountLine = admin?.username ? `@${admin.username}` : roleLabel;
  const initial = displayName.trim().charAt(0).toUpperCase() || 'A';

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-ink-950 text-ink-300">
      {/* 背景装饰：顶部品牌橙光晕 + 底部微光 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{
          background:
            'radial-gradient(120% 80% at 18% 0%, rgba(255, 90, 31, 0.22) 0%, rgba(255, 90, 31, 0) 62%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-48"
        style={{
          background:
            'radial-gradient(100% 100% at 50% 100%, rgba(255, 134, 84, 0.08) 0%, rgba(255, 134, 84, 0) 70%)',
        }}
      />

      {/* 品牌区 */}
      <div className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-2 px-4">
        <Link
          to={homePath}
          onClick={onNavigate}
          aria-label="Sylvie 管理后台首页"
          className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/70"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 font-display text-[17px] font-bold text-white shadow-brand ring-1 ring-white/20">
            S
          </span>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              Sylvie
            </span>
            <span className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-ink-300 uppercase">
              Admin
            </span>
          </span>
        </Link>
        {showCloseButton ? (
          <IconButton
            icon="x"
            label="关闭导航菜单"
            size="sm"
            variant="ghost"
            onClick={onClose}
            className="text-ink-400 hover:bg-white/10 hover:text-white"
          />
        ) : null}
      </div>

      {/* 菜单区 */}
      <nav
        aria-label="主导航"
        className="sidebar-scroll relative z-10 flex-1 overflow-y-auto px-3 py-3"
      >
        {sortedMenus.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs leading-5 text-ink-500">
            当前账号暂无可访问的菜单
          </p>
        ) : (
          <ul className="space-y-1">
            {sortedMenus.map((menu) => {
              if (hasMenuChildren(menu)) {
                const active = isGroupActive(location.pathname, menu);
                const expanded = expandedIds.has(menu.id);
                const panelId = `admin-menu-group-${menu.id}`;
                const icon = resolveMenuIcon(menu.icon);

                return (
                  <li key={menu.id}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      onClick={() => toggleGroup(menu.id)}
                      className={cn(ITEM_BASE, 'px-3 py-2.5 text-sm', active ? 'text-white' : ITEM_IDLE)}
                    >
                      {active ? <ActiveBar /> : null}
                      <Icon
                        name={icon}
                        size={18}
                        className={cn(
                          'shrink-0 transition-colors',
                          active ? 'text-brand-400' : 'text-ink-500 group-hover:text-ink-300',
                        )}
                      />
                      <span className="flex-1 truncate text-left">{menu.name}</span>
                      <Icon
                        name="chevron-down"
                        size={15}
                        className={cn(
                          'shrink-0 text-ink-500 transition-transform duration-200',
                          expanded && 'rotate-180',
                        )}
                      />
                    </button>

                    <ul
                      id={panelId}
                      hidden={!expanded}
                      className="mt-1 ml-[17px] space-y-0.5 border-l border-white/[0.08] pl-2.5"
                    >
                      {menu.children.map((child) => {
                        const childActive = isMenuActive(location.pathname, child.path);
                        return (
                          <li
                            key={child.id}
                            aria-current={childActive ? 'page' : undefined}
                          >
                            <NavLink
                              to={child.path}
                              onClick={onNavigate}
                              className={cn(
                                ITEM_BASE,
                                'gap-2.5 px-3 py-2 text-[13px]',
                                childActive ? ITEM_ACTIVE : ITEM_IDLE,
                              )}
                            >
                              {childActive ? <ActiveBar /> : null}
                              <Icon
                                name={resolveMenuIcon(child.icon)}
                                size={16}
                                className={cn(
                                  'shrink-0 transition-colors',
                                  childActive
                                    ? 'text-brand-400'
                                    : 'text-ink-500 group-hover:text-ink-300',
                                )}
                              />
                              <span className="truncate">{child.name}</span>
                            </NavLink>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              }

              const active = isMenuActive(location.pathname, menu.path);
              return (
                <li key={menu.id} aria-current={active ? 'page' : undefined}>
                  <NavLink
                    to={menu.path}
                    onClick={onNavigate}
                    className={cn(ITEM_BASE, 'px-3 py-2.5 text-sm', active ? ITEM_ACTIVE : ITEM_IDLE)}
                  >
                    {active ? <ActiveBar /> : null}
                    <Icon
                      name={resolveMenuIcon(menu.icon)}
                      size={18}
                      className={cn(
                        'shrink-0 transition-colors',
                        active ? 'text-brand-400' : 'text-ink-500 group-hover:text-ink-300',
                      )}
                    />
                    <span className="truncate">{menu.name}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* 底部管理员信息与退出 */}
      <div className="relative z-10 shrink-0 border-t border-white/[0.08] p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-2">
          {admin?.avatarUrl ? (
            <img
              src={admin.avatarUrl}
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-semibold text-white ring-1 ring-white/10"
            >
              {initial}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white" title={displayName}>
              {displayName}
            </p>
            <p
              className="truncate text-[11px] text-ink-400"
              title={`${roleLabel} · ${displayName}`}
            >
              {accountLine}
            </p>
          </div>
          <IconButton
            icon="logout"
            label="退出登录"
            size="sm"
            variant="ghost"
            loading={logoutLoading}
            onClick={onLogout}
            className="text-ink-400 hover:bg-white/10 hover:text-white"
          />
        </div>
      </div>
    </div>
  );
}

export default SidebarContent;
