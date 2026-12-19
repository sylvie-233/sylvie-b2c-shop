import { getApiBaseUrl } from '../config';

/**
 * 后端媒体地址可能是相对路径（/media/...），小程序需要补全到 API 源。
 * 已是绝对地址（对象存储公网地址、临时文件）时原样返回。
 */
export function resolveMediaUrl(raw: string | null | undefined): string {
  const url = (raw ?? '').trim();
  if (!url) return '';
  if (/^(https?:|data:|wxfile:|file:)/i.test(url)) return url;
  const base = getApiBaseUrl();
  return url.startsWith('/') ? `${base}${url}` : `${base}/${url}`;
}

export function resolveMediaUrls(list: Array<string | null | undefined> | null | undefined): string[] {
  if (!Array.isArray(list)) return [];
  return list.map((item) => resolveMediaUrl(item)).filter(Boolean);
}

/** 拼接查询字符串，忽略 undefined/null/空字符串。 */
export function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}
