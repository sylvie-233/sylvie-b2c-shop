import { APP_CONFIG } from '../config';
import { buildQuery } from '../utils/url';
import {
  clearSession,
  getAccessToken,
  notifyAuthExpired,
  refreshTokens,
} from './session';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface ApiErrorDetail {
  field?: string;
  message?: string;
}

export class ApiError extends Error {
  readonly code: number;
  readonly status: number;
  readonly traceId: string;
  readonly details: ApiErrorDetail[];

  constructor(
    payload: { code?: number; message?: string; traceId?: string; details?: ApiErrorDetail[] },
    status = 0,
  ) {
    super(payload.message || '请求失败，请稍后重试');
    this.name = 'ApiError';
    this.code = payload.code ?? -1;
    this.status = status;
    this.traceId = payload.traceId ?? '';
    this.details = Array.isArray(payload.details) ? payload.details : [];
  }
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: HttpMethod;
  data?: unknown;
  params?: QueryParams;
  header?: Record<string, string>;
  /** 默认 true：自动附带 access token，401 时刷新并重试 */
  auth?: boolean;
}

interface Envelope<T> {
  code: number;
  message: string;
  data: T;
  traceId?: string;
  details?: ApiErrorDetail[];
}

const NETWORK_ERROR_PATTERN =
  /request:fail|network|timeout|timed out|err_connection|refused|abort/i;

function parseBody(raw: unknown): unknown {
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return raw;
    }
  }
  return raw;
}

function isEnvelope(value: unknown): value is Envelope<unknown> {
  return Boolean(value && typeof value === 'object' && typeof (value as { code?: unknown }).code === 'number');
}

function buildUrl(path: string, params?: QueryParams): string {
  const base = APP_CONFIG.apiBaseUrl;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}${params ? buildQuery(params) : ''}`;
}

function rawRequest(
  path: string,
  options: RequestOptions,
  token: string,
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const header: Record<string, string> = {
      'content-type': 'application/json',
      ...(options.header ?? {}),
    };
    if (token) header.Authorization = `Bearer ${token}`;

    wx.request({
      url: buildUrl(path, options.params),
      method: options.method ?? 'GET',
      data: options.method === 'GET' || !options.method ? undefined : options.data ?? {},
      header,
      timeout: APP_CONFIG.requestTimeoutMs,
      success: (res) => resolve({ status: res.statusCode, body: parseBody(res.data) }),
      fail: (err) => {
        const message = err?.errMsg ?? '';
        reject(
          new ApiError({
            code: -1,
            message: NETWORK_ERROR_PATTERN.test(message)
              ? '网络连接异常，请检查网络后重试'
              : '请求失败，请稍后重试',
          }),
        );
      },
    });
  });
}

function toApiError(status: number, body: unknown): ApiError {
  if (isEnvelope(body)) {
    return new ApiError(
      {
        code: body.code,
        message: body.message || '请求失败，请稍后重试',
        traceId: body.traceId,
        details: body.details,
      },
      status,
    );
  }
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    return new ApiError(
      {
        code: typeof record.code === 'number' ? record.code : -1,
        message: typeof record.message === 'string' ? record.message : '',
      },
      status,
    );
  }
  return new ApiError({ code: -1, message: status >= 500 ? '服务暂时不可用，请稍后重试' : '请求失败' }, status);
}

/**
 * 统一请求封装：
 * - 自动附带 Bearer token；
 * - 401 时用 refreshToken 刷新并重试一次，失败则清理登录态并触发全局登录失效处理；
 * - 按后端统一响应信封 `{ code, message, data, traceId }` 解包，非 0 业务码抛 ApiError。
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false;
  const token = useAuth ? getAccessToken() : '';

  let response = await rawRequest(path, options, token);

  if (response.status === 401 && useAuth && token) {
    const nextToken = await refreshTokens();
    if (nextToken) {
      response = await rawRequest(path, options, nextToken);
    } else {
      clearSession();
      notifyAuthExpired();
      throw toApiError(401, response.body);
    }
  }

  if (response.status < 200 || response.status >= 300) {
    throw toApiError(response.status, response.body);
  }

  if (isEnvelope(response.body)) {
    if (response.body.code === 0) {
      return response.body.data as T;
    }
    throw new ApiError(
      {
        code: response.body.code,
        message: response.body.message || '请求失败',
        traceId: response.body.traceId,
        details: response.body.details,
      },
      response.status,
    );
  }

  return response.body as T;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return '网络连接异常，请检查网络后重试';
    if (error.status === 401 && !error.message) return '登录已失效，请重新登录';
    return error.message || '请求失败，请稍后重试';
  }
  if (error instanceof Error) {
    if (/timeout|network/i.test(error.message)) return '网络连接异常，请检查网络后重试';
    return error.message || '请求失败，请稍后重试';
  }
  if (typeof error === 'string' && error.trim()) return error.trim();
  return '请求失败，请稍后重试';
}

export function showError(error: unknown): void {
  wx.showToast({ title: getErrorMessage(error), icon: 'none', duration: 2400 });
}

export function showSuccess(title: string): void {
  wx.showToast({ title, icon: 'success', duration: 1600 });
}

export function showToast(title: string): void {
  wx.showToast({ title, icon: 'none', duration: 2200 });
}
