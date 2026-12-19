/**
 * 前台流量埋点：访客标识、来源识别与事件上报。
 * 只做匿名统计，不采集个人身份信息；失败静默忽略，不影响主流程。
 */
const VISITOR_KEY = 'sylvie_visitor_id';
const SOURCE_KEY = 'sylvie_traffic_source';

export interface TrafficTrackEvent {
  source?: number;
  path?: string;
  productId?: number;
  eventType?: number;
  orderNo?: string;
}

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 隐私模式等场景忽略
  }
}

export function getVisitorId(): string {
  if (typeof window === 'undefined') return '';
  const existing = safeStorageGet(VISITOR_KEY);
  if (existing) return existing;
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const id = random.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 48);
  safeStorageSet(VISITOR_KEY, id);
  return id;
}

/** 解析当前流量来源：0直接访问 1搜索 2分享 3广告；带渠道参数时覆盖并记忆。 */
export function resolveTrafficSource(pathname: string, search: string): number {
  const params = new URLSearchParams(search);
  let detected: number | null = null;
  if (params.has('utm_source') || params.has('utm_medium') || params.has('ad') || params.has('gclid')) {
    detected = 3;
  } else if (params.get('from') === 'share' || params.get('share') === '1') {
    detected = 2;
  } else if (pathname.startsWith('/search') || params.has('keyword')) {
    detected = 1;
  }
  if (detected !== null) {
    if (detected !== 0) safeStorageSet(SOURCE_KEY, String(detected));
    return detected;
  }
  const remembered = safeStorageGet(SOURCE_KEY);
  if (remembered === '1' || remembered === '2' || remembered === '3') return Number(remembered);
  return 0;
}

export function sendTrackEvents(events: TrafficTrackEvent[]): void {
  if (typeof window === 'undefined' || events.length === 0) return;
  const payload = JSON.stringify({ visitorId: getVisitorId(), events });
  try {
    void fetch('/api/portal/track/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: payload,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => undefined);
  } catch {
    // 忽略埋点异常
  }
}

export function trackPageView(pathname: string, search: string): void {
  const productMatch = /^\/product\/(\d+)/.exec(pathname);
  const source = resolveTrafficSource(pathname, search);
  sendTrackEvents([
    {
      source,
      path: pathname + search,
      productId: productMatch ? Number(productMatch[1]) : 0,
      eventType: productMatch ? 1 : 0,
    },
  ]);
}

/** 订单相关埋点：eventType 2 提交订单 / 3 支付成功（同订单只上报一次）。 */
export function trackOrderEvent(eventType: 2 | 3, orderNo: string): void {
  if (!orderNo) return;
  const guardKey = `sylvie_track_${eventType}_${orderNo}`;
  if (safeStorageGet(guardKey)) return;
  safeStorageSet(guardKey, '1');
  const source = Number(safeStorageGet(SOURCE_KEY) ?? '0');
  sendTrackEvents([
    {
      source: Number.isInteger(source) && source >= 0 && source <= 3 ? source : 0,
      path: eventType === 2 ? '/checkout' : '/pay',
      eventType,
      orderNo,
    },
  ]);
}
