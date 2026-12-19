/** 记录加购时的单价（分），用于购物车展示加购后降价提示。 */
const KEY = 'sylvie_cart_price_snapshot';

function readMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // 忽略存储异常
  }
}

export function recordCartPrice(skuId: number, priceCents: number): void {
  if (!Number.isFinite(priceCents) || priceCents <= 0) return;
  const map = readMap();
  if (map[String(skuId)] === priceCents) return;
  map[String(skuId)] = priceCents;
  writeMap(map);
}

export function getCartRecordedPrice(skuId: number): number | null {
  const value = readMap()[String(skuId)];
  return typeof value === 'number' && value > 0 ? value : null;
}
