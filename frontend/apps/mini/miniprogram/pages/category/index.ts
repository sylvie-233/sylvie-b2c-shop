import { syncCartBadge } from '../../services/cart';
import { getErrorMessage, request } from '../../services/request';
import type { CategoryNodeDto } from '../../types/api';
import { goProductList, goSearch } from '../../utils/navigate';
import { resolveMediaUrl } from '../../utils/url';

interface CategoryTile {
  id: number;
  name: string;
  initial: string;
}

interface CategorySection {
  id: number;
  name: string;
  tiles: CategoryTile[];
}

interface CategoryView {
  id: number;
  name: string;
  iconUrl: string;
  sections: CategorySection[];
}

function makeTile(node: CategoryNodeDto): CategoryTile {
  return {
    id: node.id,
    name: node.name,
    initial: Array.from(node.name || '类')[0] ?? '类',
  };
}

function buildCategoryView(node: CategoryNodeDto): CategoryView {
  const sections: CategorySection[] = [];
  for (const second of node.children ?? []) {
    const children = second.children ?? [];
    const tiles = children.length > 0 ? children.map(makeTile) : [makeTile(second)];
    sections.push({
      id: second.id,
      name: second.name,
      tiles,
    });
  }
  if (sections.length === 0) {
    sections.push({
      id: node.id,
      name: node.name,
      tiles: [makeTile(node)],
    });
  }
  return {
    id: node.id,
    name: node.name,
    iconUrl: resolveMediaUrl(node.iconUrl),
    sections,
  };
}

/** 查找 categoryId 所属的一级类目下标。 */
function findTopIndex(tree: CategoryNodeDto[], targetId: number): number {
  if (!targetId) return -1;
  for (let i = 0; i < tree.length; i += 1) {
    const top = tree[i];
    if (!top) continue;
    if (top.id === targetId) return i;
    for (const second of top.children ?? []) {
      if (second.id === targetId) return i;
      if ((second.children ?? []).some((third) => third.id === targetId)) return i;
    }
  }
  return -1;
}

Page({
  data: {
    loading: true,
    error: '',
    tree: [] as CategoryNodeDto[],
    tabs: [] as Array<{ id: number; name: string }>,
    activeIndex: 0,
    activeView: null as CategoryView | null,
    rightScrollTop: 0,
  },

  onLoad() {
    void this.loadTree();
  },

  onShow() {
    void syncCartBadge();
    this.applyPendingCategory();
  },

  onPullDownRefresh() {
    void this.loadTree(false).finally(() => wx.stopPullDownRefresh());
  },

  async loadTree(showSkeleton = true) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const tree = await request<CategoryNodeDto[]>('/api/portal/categories/tree', { auth: false });
      const tabs = tree.map((item) => ({ id: item.id, name: item.name }));
      const index = Math.min(this.data.activeIndex, Math.max(0, tree.length - 1));
      const active = tree[index];
      this.setData({
        tree,
        tabs,
        loading: false,
        error: '',
        activeIndex: index,
        activeView: active ? buildCategoryView(active) : null,
      });
      this.applyPendingCategory();
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  applyPendingCategory() {
    const app = getApp<IAppOption>();
    const pending = app?.globalData?.pendingCategoryId;
    if (!pending) return;
    app.globalData.pendingCategoryId = null;
    const tree = this.data.tree as CategoryNodeDto[];
    if (!tree.length) return;
    const index = findTopIndex(tree, pending);
    if (index < 0) return;
    this.selectTab(index);
  },

  selectTab(index: number) {
    const tree = this.data.tree as CategoryNodeDto[];
    const active = tree[index];
    if (!active) return;
    this.setData({
      activeIndex: index,
      activeView: buildCategoryView(active),
      rightScrollTop: 0,
    });
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index ?? -1);
    if (index < 0) return;
    if (index === this.data.activeIndex) return;
    this.selectTab(index);
  },

  onSearchTap() {
    goSearch();
  },

  onRetry() {
    void this.loadTree(true);
  },

  onViewAll() {
    const view = this.data.activeView as CategoryView | null;
    if (!view) return;
    goProductList({ categoryId: view.id, title: view.name });
  },

  onSectionTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    const name = String(e.currentTarget.dataset.name ?? '');
    if (!id) return;
    goProductList({ categoryId: id, title: name || '商品列表' });
  },

  onTileTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    const name = String(e.currentTarget.dataset.name ?? '');
    if (!id) return;
    goProductList({ categoryId: id, title: name || '商品列表' });
  },

  onEmptyAll() {
    goProductList({ title: '全部商品' });
  },
});
