/**
 * 会员中心页面使用的补充 query key（不修改 foundation 的 lib/query-keys.ts）。
 * 已存在的资源统一复用 queryKeys 工厂，这里仅补充未覆盖的聚合/计数类 key。
 */
export const memberKeys = {
  /** 订单各状态数量：GET /api/portal/orders/counts */
  orderCounts: ['orders', 'counts'] as const,
  /** 未读消息数：GET /api/portal/member/messages/unread-count */
  unreadCount: ['member', 'messages', 'unread-count'] as const,
  /** 消息列表前缀（用于同时失效列表与未读数） */
  messagesRoot: ['member', 'messages'] as const,
} as const;

/** 从 /orders/counts 的 status 映射中安全读取指定状态数量 */
export function getOrderStatusCount(
  statusMap: Record<string, number> | null | undefined,
  status: number,
): number {
  if (!statusMap) return 0;
  const value = statusMap[String(status)];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
