import type { IconName } from '@sylvie/ui';
import type { StatusMeta } from '@sylvie/shared';
import { formatDateTime } from '@sylvie/shared';

/** StatusBadge 的映射表类型（与 @sylvie/ui StatusBadge 的 map 属性保持一致）。 */
export type StatusMap = Partial<Record<string | number, StatusMeta>>;

/** 管理员状态：0 启用；1 禁用 */
export const ADMIN_STATUS_MAP: StatusMap = {
  0: { label: '启用', tone: 'success', color: '#059669' },
  1: { label: '禁用', tone: 'danger', color: '#dc2626' },
};

/** 角色 / 字典 / 消息模板状态：0 启用；1 停用 */
export const ENABLE_STATUS_MAP: StatusMap = {
  0: { label: '启用', tone: 'success', color: '#059669' },
  1: { label: '停用', tone: 'neutral', color: '#78716c' },
};

/** 角色数据范围：0 全部；1 仅本人创建；2 无 */
export const DATA_SCOPE_MAP: StatusMap = {
  0: { label: '全部数据', tone: 'success', color: '#059669' },
  1: { label: '仅本人创建', tone: 'warning', color: '#d97706' },
  2: { label: '无数据权限', tone: 'neutral', color: '#78716c' },
};

export const DATA_SCOPE_OPTIONS = [
  { value: 0, label: '全部数据' },
  { value: 1, label: '仅本人创建' },
  { value: 2, label: '无数据权限' },
] as const;

export const DATA_SCOPE_HINTS: Record<number, string> = {
  0: '可查看与操作该模块下的全部业务数据',
  1: '仅可查看与操作由当前管理员创建的数据',
  2: '不授予该模块的数据范围（仅保留菜单/按钮入口）',
};

/** 权限类型：0 菜单；1 按钮；2 接口 */
export const PERMISSION_TYPE_MAP: StatusMap = {
  0: { label: '菜单', tone: 'info', color: '#2563eb' },
  1: { label: '按钮', tone: 'warning', color: '#d97706' },
  2: { label: '接口', tone: 'neutral', color: '#78716c' },
};

/** 操作日志结果：0 成功；1 失败 */
export const LOG_RESULT_MAP: StatusMap = {
  0: { label: '成功', tone: 'success', color: '#059669' },
  1: { label: '失败', tone: 'danger', color: '#dc2626' },
};

/** 消息模板渠道：0 站内信；1 短信；2 订阅消息 */
export const MESSAGE_CHANNEL_MAP: StatusMap = {
  0: { label: '站内信', tone: 'info', color: '#2563eb' },
  1: { label: '短信', tone: 'warning', color: '#d97706' },
  2: { label: '订阅消息', tone: 'brand', color: '#ea4a12' },
};

export const MESSAGE_CHANNEL_OPTIONS = [
  { value: 0, label: '站内信' },
  { value: 1, label: '短信' },
  { value: 2, label: '订阅消息' },
] as const;

export const STATUS_FILTER_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '启用' },
  { value: '1', label: '停用' },
] as const;

/** 操作日志中后端写入的业务模块（与各模块路由的 module 参数保持一致）。 */
export const LOG_MODULE_OPTIONS = [
  { value: '', label: '全部模块' },
  { value: '认证', label: '认证' },
  { value: '系统管理', label: '系统管理' },
  { value: '商品管理', label: '商品管理' },
  { value: '类目管理', label: '类目管理' },
  { value: '品牌管理', label: '品牌管理' },
  { value: '属性管理', label: '属性管理' },
  { value: '规格模板', label: '规格模板' },
  { value: '评价管理', label: '评价管理' },
  { value: '库存管理', label: '库存管理' },
  { value: '订单管理', label: '订单管理' },
  { value: '售后管理', label: '售后管理' },
  { value: '营销管理', label: '营销管理' },
  { value: '会员管理', label: '会员管理' },
  { value: '内容管理', label: '内容管理' },
  { value: '财务对账', label: '财务对账' },
  { value: '数据报表', label: '数据报表' },
  { value: '数据看板', label: '数据看板' },
  { value: '文件', label: '文件' },
] as const;

export const LOG_RESULT_OPTIONS = [
  { value: '', label: '全部结果' },
  { value: '0', label: '成功' },
  { value: '1', label: '失败' },
] as const;

export interface SettingGroupMeta {
  label: string;
  description: string;
  icon: IconName;
}

/** 系统参数分组顺序（与 docs/需求口径保持一致）。 */
export const SETTING_GROUP_ORDER = [
  'freight',
  'order',
  'member',
  'after_sale',
  'inventory',
  'review',
  'risk',
  'security',
  'cart',
  'common',
] as const;

export const SETTING_GROUP_META: Record<string, SettingGroupMeta> = {
  freight: {
    label: '运费规则',
    description: '包邮门槛、首重续重计费与偏远地区加价',
    icon: 'truck',
  },
  order: {
    label: '订单',
    description: '未支付关单时长、自动确认收货与改价风控',
    icon: 'file-text',
  },
  member: {
    label: '会员积分',
    description: '积分发放、抵扣换算与会员价开关',
    icon: 'users',
  },
  after_sale: {
    label: '售后',
    description: '售后审核时限、寄回期限与可申请天数',
    icon: 'rotate-ccw',
  },
  inventory: {
    label: '库存',
    description: '低库存预警阈值',
    icon: 'warehouse',
  },
  review: {
    label: '评价',
    description: '订单完成后可评价的时间窗口',
    icon: 'message-square',
  },
  risk: {
    label: '风控',
    description: '单用户单日限购与下单频次限制',
    icon: 'alert-circle',
  },
  security: {
    label: '安全',
    description: '短信验证码有效期与发送频次限制',
    icon: 'shield',
  },
  cart: {
    label: '购物车',
    description: '单用户购物车容量上限',
    icon: 'shopping-cart',
  },
  common: {
    label: '其他',
    description: '其他通用业务参数',
    icon: 'settings',
  },
};

export function getSettingGroupMeta(groupName: string): SettingGroupMeta {
  const meta = SETTING_GROUP_META[groupName];
  if (meta) return meta;
  return {
    label: groupName || '其他',
    description: '系统参数',
    icon: 'settings',
  };
}

export const CODE_PATTERN = /^[a-z0-9_]+$/;
export const ACCOUNT_PATTERN = /^[a-zA-Z0-9_]+$/;
export const MOBILE_PATTERN = /^1[3-9]\d{9}$/;
export const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
export const INTEGER_PATTERN = /^\d+$/;
export const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/;

/** 宽表格在窄屏横向滚动时，把操作列固定在右侧，避免操作按钮被裁切。 */
export const STICKY_ACTIONS_COLUMN = {
  className: 'sticky right-0 z-10 border-l border-ink-100 bg-surface',
  headerClassName: 'sticky right-0 z-10 border-l border-ink-100 bg-ink-50',
} as const;

/** 格式化 ISO 时间；空值或非法值回退为占位符。 */
export function formatDateTimeOrDash(value: string | null | undefined, withSeconds = false): string {
  if (!value) return '—';
  return formatDateTime(value, { withSeconds }) || '—';
}

/** 空字符串展示为占位符。 */
export function textOrDash(value: string | null | undefined): string {
  return value && value.trim() ? value : '—';
}

/** 截断长文本（用于表格摘要，完整内容通过 title 提示）。 */
export function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}…`;
}

/** 解析逗号（中英文）分隔的变量/列表，去重并去除空白。 */
export function splitCsv(value: string): string[] {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}
