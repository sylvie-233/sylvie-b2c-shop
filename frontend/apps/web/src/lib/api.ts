import { ApiError, createApiClient } from '@sylvie/api-client';
import { useAuthStore } from '@/stores/auth';
import type { TokenRefreshResponse } from './api-types';

/**
 * 服务端（RSC / 构建期）直连后端地址；浏览器端统一走当前 origin（Next rewrites 代理 /api、/media）。
 */
const SERVER_API_BASE = (process.env.API_BASE_URL || 'http://127.0.0.1:8081').replace(/\/+$/, '');

function currentOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return SERVER_API_BASE;
}

interface ApiEnvelope<T> {
  code?: number;
  message?: string;
  data?: T | null;
  traceId?: string;
}

/**
 * 使用原生 fetch 调用刷新接口（不走 portalClient，避免刷新失败时递归触发 401 处理）。
 * 成功写回 auth store 并返回新 accessToken；任何失败返回 null。
 */
async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) return null;

  try {
    const response = await fetch(`${currentOrigin()}/api/portal/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      credentials: 'same-origin',
      cache: 'no-store',
    });

    const text = await response.text();
    if (!text) return null;

    let payload: ApiEnvelope<TokenRefreshResponse>;
    try {
      payload = JSON.parse(text) as ApiEnvelope<TokenRefreshResponse>;
    } catch {
      return null;
    }

    if (
      !response.ok ||
      payload.code !== 0 ||
      !payload.data?.accessToken ||
      !payload.data.refreshToken
    ) {
      return null;
    }

    useAuthStore.getState().setTokens({
      accessToken: payload.data.accessToken,
      refreshToken: payload.data.refreshToken,
    });
    return payload.data.accessToken;
  } catch {
    return null;
  }
}

let authRedirecting = false;

function handleAuthExpired(): void {
  useAuthStore.getState().logout();
  if (typeof window === 'undefined' || authRedirecting) return;

  const { pathname, search } = window.location;
  if (pathname.startsWith('/login')) return;

  authRedirecting = true;
  window.setTimeout(() => {
    authRedirecting = false;
  }, 1500);

  const redirect = encodeURIComponent(`${pathname}${search}`);
  window.location.assign(`/login?redirect=${redirect}`);
}

/**
 * 浏览器端前台 API 客户端：
 * - baseUrl 使用当前 origin（经 Next rewrites 转发到后端）；
 * - 自动附带 auth store 中的 accessToken；
 * - 401 时自动刷新并重试一次，失败清理登录态并跳转登录页。
 */
export const portalClient = createApiClient({
  baseUrl: currentOrigin(),
  getAccessToken: () => useAuthStore.getState().accessToken,
  refreshAccessToken,
  onAuthExpired: handleAuthExpired,
});

/**
 * 服务端（RSC）客户端：直连后端，不携带登录态。
 * 每次调用返回新实例，避免跨请求共享可变状态。
 */
export function createServerClient() {
  return createApiClient({ baseUrl: SERVER_API_BASE });
}

const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|network request failed|load failed|fetch failed|econnrefused|etimedout/i;

/** 把 ApiError / 原生异常 / 字符串统一转换为面向用户的错误文案。 */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (!err.status && NETWORK_ERROR_PATTERN.test(err.message)) {
      return '网络连接异常，请检查网络后重试';
    }
    return err.message || '请求失败，请稍后重试';
  }
  if (err instanceof Error) {
    if (NETWORK_ERROR_PATTERN.test(err.message)) {
      return '网络连接异常，请检查网络后重试';
    }
    return err.message || '请求失败，请稍后重试';
  }
  if (typeof err === 'string' && err.trim()) {
    return err.trim();
  }
  return '请求失败，请稍后重试';
}
