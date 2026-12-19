import { request } from './request';

const VISITOR_KEY = 'sylvie_mini_visitor_id';
const SOURCE_KEY = 'sylvie_mini_traffic_source';

export interface TrackEvent {
  source?: number;
  path?: string;
  productId?: number;
  eventType?: number;
  orderNo?: string;
}

function safeGet(key: string): string {
  try {
    const value = wx.getStorageSync(key);
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}

function safeSet(key: string, value: string): void {
  try {
    wx.setStorageSync(key, value);
  } catch {
    // 忽略本地存储异常
  }
}

export function getVisitorId(): string {
  const existing = safeGet(VISITOR_KEY);
  if (existing) return existing;
  const random = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const id = random.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 48);
  safeSet(VISITOR_KEY, id);
  return id;
}

/** 来源：0直接访问 1搜索 2分享 3广告。 */
export function resolveTrafficSource(route: string, options?: Record<string, string | undefined>): number {
  const opts = options ?? {};
  let detected: number | null = null;
  if (opts.utm_source || opts.utm_medium || opts.ad || opts.gclid) detected = 3;
  else if (opts.from === 'share' || opts.share === '1' || opts.scene === '1007' || opts.scene === '1008') detected = 2;
  else if (route.includes('search') || opts.keyword) detected = 1;

  if (detected !== null) {
    if (detected !== 0) safeSet(SOURCE_KEY, String(detected));
    return detected;
  }
  const remembered = safeGet(SOURCE_KEY);
  if (remembered === '1' || remembered === '2' || remembered === '3') return Number(remembered);
  return 0;
}

export function sendTrackEvents(events: TrackEvent[]): void {
  if (!events.length) return;
  void request<unknown>('/api/portal/track/events', {
    method: 'POST',
    auth: false,
    data: { visitorId: getVisitorId(), events },
  }).catch(() => undefined);
}

export interface PageViewContext {
  route: string;
  options?: Record<string, string | undefined>;
  productId?: number;
}

export function trackPageView(ctx: PageViewContext): void {
  const source = resolveTrafficSource(ctx.route, ctx.options);
  const productId = ctx.productId ?? 0;
  const queryPairs = Object.entries(ctx.options ?? {})
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${value}`);
  const path = `/${ctx.route.replace(/^\/+/, '')}${queryPairs.length ? `?${queryPairs.join('&')}` : ''}`;
  sendTrackEvents([
    {
      source,
      path,
      productId,
      eventType: productId > 0 ? 1 : 0,
    },
  ]);
}

/** 订单埋点：eventType 2 提交订单 / 3 支付成功（同订单只上报一次）。 */
export function trackOrderEvent(eventType: 2 | 3, orderNo: string): void {
  if (!orderNo) return;
  const guardKey = `sylvie_track_${eventType}_${orderNo}`;
  if (safeGet(guardKey)) return;
  safeSet(guardKey, '1');
  const source = Number(safeGet(SOURCE_KEY) || '0');
  sendTrackEvents([
    {
      source: Number.isInteger(source) && source >= 0 && source <= 3 ? source : 0,
      path: eventType === 2 ? '/checkout' : '/pay',
      eventType,
      orderNo,
    },
  ]);
}
