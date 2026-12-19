import { formatDateTime, type StatusMeta } from '@sylvie/shared';

function meta(label: string, tone: StatusMeta['tone'], color: string): StatusMeta {
  return { label, tone, color };
}

/**
 * 库存流水变动类型（与 openapi StockLogDto.changeType / changeTypeText 一致）：
 * 0 入库；1 出库；2 下单锁定；3 释放锁定；4 支付扣减；5 退款回补；6 盘点调整；7 初始入库。
 */
export const STOCK_CHANGE_TYPE_MAP: Record<number, StatusMeta> = {
  0: meta('入库', 'success', '#059669'),
  1: meta('出库', 'warning', '#d97706'),
  2: meta('下单锁定', 'info', '#2563eb'),
  3: meta('释放锁定', 'neutral', '#78716c'),
  4: meta('支付扣减', 'danger', '#dc2626'),
  5: meta('退款回补', 'success', '#059669'),
  6: meta('盘点调整', 'brand', '#ea4a12'),
  7: meta('初始入库', 'info', '#2563eb'),
};

export const STOCK_CHANGE_TYPE_OPTIONS = [
  { value: '', label: '全部变动类型' },
  { value: '0', label: '入库' },
  { value: '1', label: '出库' },
  { value: '2', label: '下单锁定' },
  { value: '3', label: '释放锁定' },
  { value: '4', label: '支付扣减' },
  { value: '5', label: '退款回补' },
  { value: '6', label: '盘点调整' },
  { value: '7', label: '初始入库' },
];

export const STOCK_ADJUST_TYPE_OPTIONS = [
  { value: '0', label: '入库（增加在库总量）' },
  { value: '1', label: '出库（减少在库总量）' },
  { value: '6', label: '盘点调整（有符号增量）' },
];

/** 盘点单状态：0 盘点中；1 已完成；2 已取消 */
export const STOCKTAKE_STATUS_MAP: Record<0 | 1 | 2, StatusMeta> = {
  0: meta('盘点中', 'info', '#2563eb'),
  1: meta('已完成', 'success', '#059669'),
  2: meta('已取消', 'neutral', '#78716c'),
};

export const STOCKTAKE_STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '盘点中' },
  { value: '1', label: '已完成' },
  { value: '2', label: '已取消' },
];

/** 低库存状态（StockItemDto.lowStock） */
export const LOW_STOCK_MAP: Record<string, StatusMeta> = {
  true: meta('低库存', 'warning', '#d97706'),
  false: meta('正常', 'success', '#059669'),
};

export function formatInventoryTime(value: string | null | undefined): string {
  if (!value) return '—';
  return formatDateTime(value) || '—';
}

export function formatSignedQty(value: number): string {
  if (value > 0) return `+${value.toLocaleString('zh-CN')}`;
  return value.toLocaleString('zh-CN');
}
