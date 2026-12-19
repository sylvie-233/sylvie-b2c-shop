import type { IconName } from '@sylvie/ui';
import type { MenuNode } from './auth';

/**
 * 后端菜单 icon 字符串 → @sylvie/ui IconName 映射。
 * 未收录的图标统一降级为 circle，保证自研图标库不依赖任何第三方图标包。
 */
const MENU_ICON_MAP: Record<string, IconName> = {
  dashboard: 'dashboard',
  box: 'box',
  list: 'list',
  folder: 'folder',
  tag: 'tag',
  sliders: 'sliders',
  layers: 'layers',
  'message-square': 'message-square',
  warehouse: 'warehouse',
  boxes: 'boxes',
  history: 'history',
  'clipboard-check': 'clipboard-check',
  'file-text': 'file-text',
  'rotate-ccw': 'rotate-ccw',
  megaphone: 'megaphone',
  ticket: 'ticket',
  zap: 'zap',
  'trending-up': 'trending-up',
  users: 'users',
  layout: 'layout',
  'layout-grid': 'layout-grid',
  image: 'image',
  sparkles: 'sparkles',
  bell: 'bell',
  'book-open': 'book-open',
  wallet: 'wallet',
  receipt: 'receipt',
  undo: 'undo',
  'file-check': 'file-check',
  calculator: 'calculator',
  'bar-chart': 'bar-chart',
  settings: 'settings',
  'user-cog': 'user-cog',
  shield: 'shield',
  'scroll-text': 'scroll-text',
  book: 'book',
  mail: 'mail',
  headset: 'headset',
  search: 'search',
};

export function resolveMenuIcon(icon?: string | null): IconName {
  if (!icon) return 'circle';
  return MENU_ICON_MAP[icon] ?? 'circle';
}

export function hasMenuChildren(node: MenuNode): boolean {
  return Array.isArray(node.children) && node.children.length > 0;
}

function normalizePath(path: string): string {
  if (!path) return '/';
  const trimmed = path.trim();
  if (!trimmed) return '/';
  return trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed;
}

/** 将详情/编辑等子路由映射回侧边栏对应的叶子菜单。 */
const DETAIL_PATH_ALIASES: Array<{ pattern: RegExp; menuPath: string }> = [
  { pattern: /^\/products\/edit(?:\/[^/]+)?$/, menuPath: '/products/list' },
  { pattern: /^\/orders\/(?!list$)[^/]+$/, menuPath: '/orders/list' },
  { pattern: /^\/after-sales\/(?!list$)[^/]+$/, menuPath: '/after-sales/list' },
  { pattern: /^\/csc\/tickets\/(?!list$)[^/]+$/, menuPath: '/csc/tickets' },
];

export function isMenuActive(pathname: string, menuPath: string): boolean {
  const current = normalizePath(pathname);
  const target = normalizePath(menuPath);
  if (!target || target === '/') return current === '/';
  if (current === target || current.startsWith(`${target}/`)) return true;
  return DETAIL_PATH_ALIASES.some(
    (alias) => alias.menuPath === target && alias.pattern.test(current),
  );
}

export function isGroupActive(pathname: string, node: MenuNode): boolean {
  return node.children.some((child) =>
    hasMenuChildren(child) ? isGroupActive(pathname, child) : isMenuActive(pathname, child.path),
  );
}

/** 菜单按 sort 升序排序（不修改入参，递归处理 children）。 */
export function sortMenuTree(menus: MenuNode[]): MenuNode[] {
  return [...menus]
    .sort((a, b) => a.sort - b.sort || a.id - b.id)
    .map((menu) => ({
      ...menu,
      children: sortMenuTree(menu.children ?? []),
    }));
}

/** 找到当前管理员可见菜单中的第一个可访问叶子路径，用作“返回首页”兜底。 */
export function findFirstAccessiblePath(menus: MenuNode[]): string {
  const sorted = sortMenuTree(menus);
  for (const menu of sorted) {
    if (hasMenuChildren(menu)) {
      const nested = findFirstAccessiblePath(menu.children);
      if (nested) return nested;
    } else if (menu.path) {
      return menu.path;
    }
  }
  return '';
}
