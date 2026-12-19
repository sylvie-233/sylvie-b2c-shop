export interface PageMeta {
  title: string;
  /** 侧边栏一级分组名（用于面包屑） */
  group?: string;
}

const PAGE_META: Record<string, PageMeta> = {
  '/dashboard': { title: '数据看板' },

  '/products/list': { title: '商品列表', group: '商品管理' },
  '/products/hot-keywords': { title: '搜索热词', group: '商品管理' },
  '/products/edit': { title: '新增商品', group: '商品管理' },
  '/products/categories': { title: '类目管理', group: '商品管理' },
  '/products/brands': { title: '品牌管理', group: '商品管理' },
  '/products/attributes': { title: '属性管理', group: '商品管理' },
  '/products/specs': { title: '规格模板', group: '商品管理' },
  '/products/reviews': { title: '评价管理', group: '商品管理' },

  '/csc/tickets': { title: '工单列表', group: '客服工单' },
  '/csc/canned': { title: '话术库', group: '客服工单' },

  '/inventory/stocks': { title: '库存查询', group: '库存管理' },
  '/inventory/logs': { title: '库存流水', group: '库存管理' },
  '/inventory/stocktakes': { title: '盘点管理', group: '库存管理' },
  '/inventory/orders': { title: '入出库单', group: '库存管理' },

  '/orders/list': { title: '订单列表', group: '订单管理' },

  '/after-sales/list': { title: '售后列表', group: '售后管理' },

  '/marketing/coupons': { title: '优惠券', group: '营销管理' },
  '/marketing/activities': { title: '活动管理', group: '营销管理' },
  '/marketing/stats': { title: '活动效果', group: '营销管理' },

  '/members': { title: '会员管理' },
  '/members/tags': { title: '会员标签', group: '会员管理' },

  '/content/floors': { title: '首页楼层', group: '内容管理' },
  '/content/banners': { title: 'Banner 管理', group: '内容管理' },
  '/content/topics': { title: '专题页', group: '内容管理' },
  '/content/announcements': { title: '公告管理', group: '内容管理' },
  '/content/help': { title: '帮助中心', group: '内容管理' },

  '/finance/payments': { title: '收款流水', group: '财务对账' },
  '/finance/refunds': { title: '退款流水', group: '财务对账' },
  '/finance/reconciliation': { title: '对账单', group: '财务对账' },
  '/finance/invoices': { title: '发票管理', group: '财务对账' },
  '/finance/summary': { title: '日/月汇总', group: '财务对账' },

  '/reports/products': { title: '商品排行', group: '数据报表' },
  '/reports/inventory': { title: '库存报表', group: '数据报表' },
  '/reports/traffic': { title: '流量来源', group: '数据报表' },

  '/system/admins': { title: '管理员', group: '系统管理' },
  '/system/roles': { title: '角色权限', group: '系统管理' },
  '/system/logs': { title: '操作日志', group: '系统管理' },
  '/system/settings': { title: '参数配置', group: '系统管理' },
  '/system/dicts': { title: '字典管理', group: '系统管理' },
  '/system/templates': { title: '消息模板', group: '系统管理' },
};

const DYNAMIC_META: Array<{ pattern: RegExp; meta: PageMeta }> = [
  { pattern: /^\/products\/edit\/[^/]+$/, meta: { title: '编辑商品', group: '商品管理' } },
  { pattern: /^\/orders\/[^/]+$/, meta: { title: '订单详情', group: '订单管理' } },
  { pattern: /^\/after-sales\/[^/]+$/, meta: { title: '售后详情', group: '售后管理' } },
  { pattern: /^\/members\/[^/]+$/, meta: { title: '会员详情', group: '会员管理' } },
  { pattern: /^\/csc\/tickets\/[^/]+$/, meta: { title: '工单详情', group: '客服工单' } },
];

/** 根据当前 pathname 解析顶栏面包屑所需的标题与分组。 */
export function resolvePageMeta(pathname: string): PageMeta {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname || '/';
  const exact = PAGE_META[normalized];
  if (exact) return exact;
  const dynamic = DYNAMIC_META.find((item) => item.pattern.test(normalized));
  if (dynamic) return dynamic.meta;
  return { title: '页面不存在' };
}
