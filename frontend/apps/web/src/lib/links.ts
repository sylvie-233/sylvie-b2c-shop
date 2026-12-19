/**
 * 统一解析后台配置的跳转目标。
 * linkType：0 不跳转；1 商品；2 类目；3 专题；4 外链 / H5 链接。
 */
export function resolveLinkTarget(
  linkType: number | null | undefined,
  linkValue: string | null | undefined,
): string | null {
  const value = (linkValue ?? '').trim();
  switch (linkType) {
    case 1:
      return value ? `/product/${encodeURIComponent(value)}` : null;
    case 2:
      return value ? `/category/${encodeURIComponent(value)}` : null;
    case 3:
      return value ? `/topics/${encodeURIComponent(value)}` : null;
    case 4:
      return value || null;
    default:
      return null;
  }
}

export function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href) || href.startsWith('//');
}
