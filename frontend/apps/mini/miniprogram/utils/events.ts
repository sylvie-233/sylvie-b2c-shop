type Handler = (payload?: unknown) => void;

const listeners = new Map<string, Set<Handler>>();

/** 轻量事件总线：用于登录态变化、购物车变化、地址选择回传等跨页通知。 */
export const events = {
  on(event: string, handler: Handler): () => void {
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    set.add(handler);
    return () => events.off(event, handler);
  },
  off(event: string, handler: Handler): void {
    listeners.get(event)?.delete(handler);
  },
  emit(event: string, payload?: unknown): void {
    const set = listeners.get(event);
    if (!set) return;
    set.forEach((handler) => {
      try {
        handler(payload);
      } catch {
        // 单个监听失败不影响其他订阅者
      }
    });
  },
};

export const EVENTS = {
  AUTH_CHANGED: 'auth:changed',
  CART_CHANGED: 'cart:changed',
  ADDRESS_SELECTED: 'address:selected',
} as const;
