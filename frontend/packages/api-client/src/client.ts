import createClient from 'openapi-fetch';
import type { paths } from './schema';

/** 后端统一错误结构（HTTP 状态码 + 业务码）。 */
export interface ApiErrorPayload {
  code: number;
  message: string;
  traceId?: string;
  details?: Array<{ field: string; message: string }>;
}

export class ApiError extends Error {
  readonly code: number;
  readonly status: number;
  readonly traceId?: string;
  readonly details?: Array<{ field: string; message: string }>;

  constructor(payload: Partial<ApiErrorPayload>, status = 0) {
    super(payload.message || '请求失败，请稍后重试');
    this.name = 'ApiError';
    this.code = payload.code ?? -1;
    this.status = status;
    this.traceId = payload.traceId;
    this.details = payload.details;
  }
}

export interface ApiClientOptions {
  /**
   * 接口基础地址。浏览器端默认使用当前 origin（由 Next rewrites / Vite proxy 转发到后端）；
   * 服务端渲染请传入 http://127.0.0.1:8081。
   */
  baseUrl?: string;
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** 401 时调用，返回新的 access token（并负责更新本地存储）；失败返回 null。 */
  refreshAccessToken?: () => Promise<string | null>;
  onAuthExpired?: () => void;
}

const JSON_HEADERS = { 'content-type': 'application/json' };

function defaultBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return process.env.API_BASE_URL || 'http://127.0.0.1:8081';
}

function resolveBase(baseUrl?: string): string {
  const raw = (baseUrl ?? defaultBaseUrl()).replace(/\/$/, '');
  return raw;
}

function toAbsoluteUrl(input: Request, base: string): string {
  const url = input.url;
  if (/^https?:\/\//i.test(url)) {
    // openapi-fetch 在没有 baseUrl 时可能生成相对 URL 或占位 origin；这里统一按 path 处理
    return url;
  }
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

/**
 * 创建带鉴权 / 自动刷新 / 统一响应解包的 openapi-fetch 客户端。
 *
 * 契约（contracts/openapi.yaml）描述的是响应中的 `data` 逻辑载荷；
 * 后端实际线格式为 `{ code, message, data, traceId }`，由本客户端透明解包；
 * 非 0 业务码与非 2xx 状态统一转换为 ApiError（openapi-fetch 的 error 分支）。
 */
export function createApiClient(options: ApiClientOptions = {}) {
  const base = resolveBase(options.baseUrl);
  let refreshPromise: Promise<string | null> | null = null;

  async function tryRefresh(): Promise<string | null> {
    if (!options.refreshAccessToken) return null;
    if (!refreshPromise) {
      refreshPromise = options.refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
    }
    return refreshPromise;
  }

  async function buildRequest(input: Request, token?: string | null): Promise<Request> {
    const url = toAbsoluteUrl(input, base);
    const headers = new Headers(input.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const init: RequestInit = {
      method: input.method,
      headers,
      body: input.method === 'GET' || input.method === 'HEAD' ? undefined : await input.clone().text(),
      credentials: 'same-origin',
    };
    return new Request(url, init);
  }

  async function normalize(response: Response): Promise<Response> {
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return response;
    const text = await response.text();
    if (!text) {
      return new Response(null, { status: response.status, headers: response.headers });
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return new Response(text, { status: response.status, headers: response.headers });
    }
    if (parsed && typeof parsed === 'object' && 'code' in (parsed as Record<string, unknown>)) {
      const envelope = parsed as { code: number; message?: string; data?: unknown; traceId?: string; details?: ApiErrorPayload['details'] };
      if (response.ok && envelope.code === 0) {
        return new Response(JSON.stringify(envelope.data ?? null), {
          status: response.status,
          headers: JSON_HEADERS,
        });
      }
      const payload: ApiErrorPayload = {
        code: envelope.code,
        message: envelope.message || '请求失败',
        traceId: envelope.traceId,
        details: envelope.details,
      };
      return new Response(JSON.stringify(payload), {
        status: response.ok ? 400 : response.status,
        headers: JSON_HEADERS,
      });
    }
    return new Response(text, { status: response.status, headers: response.headers });
  }

  const customFetch = async (input: Request): Promise<Response> => {
    const token = await options.getAccessToken?.();
    let request = await buildRequest(input, token);
    let response = await fetch(request);

    if (response.status === 401 && options.refreshAccessToken) {
      const newToken = await tryRefresh();
      if (newToken) {
        request = await buildRequest(input, newToken);
        response = await fetch(request);
      } else {
        options.onAuthExpired?.();
      }
    }
    return normalize(response);
  };

  return createClient<paths>({
    baseUrl: base,
    fetch: customFetch,
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * 统一解包辅助：openapi-fetch 返回 `{ data, error, response }`。
 * 成功返回 data；失败抛出 ApiError；用于简化调用方代码。
 */
export function unwrapResult<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.error) {
    const err = result.error as Partial<ApiErrorPayload>;
    throw new ApiError(err, result.response?.status ?? 0);
  }
  return result.data as T;
}

/** 便捷方法：直接返回 data，失败抛出 ApiError。 */
export async function apiCall<T>(resultPromise: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const result = await resultPromise;
  return unwrapResult<T>(result);
}

/**
 * 原始 fetch（用于 CSV 导出等非 JSON 响应）：自动附加 token 并处理后端统一错误。
 */
export async function rawFetch(
  options: ApiClientOptions,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const base = resolveBase(options.baseUrl);
  const token = await options.getAccessToken?.();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  return fetch(url, { ...init, headers, credentials: 'same-origin' });
}
