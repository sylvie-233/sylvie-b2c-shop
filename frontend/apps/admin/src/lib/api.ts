import { ApiError, apiCall, createApiClient } from '@sylvie/api-client';
import type { components } from '@sylvie/api-client';
import { useAuthStore } from './auth';

type TokenRefreshResponse = components['schemas']['TokenRefreshResponse'];

interface Envelope<T> {
  code?: number;
  message?: string;
  data?: T | null;
}

const REFRESH_ENDPOINT = '/api/admin/auth/refresh';

/** 供 openapi-fetch 客户端与 rawFetch 共用的访问令牌读取器。 */
export function getAccessToken(): string | null {
  return useAuthStore.getState().accessToken;
}

/**
 * 使用原生 fetch 换取新令牌并写回 store。
 * 与 createApiClient 解耦，避免 refresh 请求自身再触发 401 刷新循环。
 */
export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) return null;

  try {
    const response = await fetch(REFRESH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      credentials: 'same-origin',
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as Envelope<TokenRefreshResponse>;
    if (payload.code !== 0 || !payload.data?.accessToken || !payload.data.refreshToken) {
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

function handleAuthExpired(): void {
  useAuthStore.getState().logout();
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
}

/** 后台统一 API 客户端：自动附带 Bearer Token、401 刷新重试一次、解包统一响应信封。 */
export const adminClient = createApiClient({
  getAccessToken,
  refreshAccessToken,
  onAuthExpired: handleAuthExpired,
});

export { ApiError, apiCall };

/** 将任意异常转为可展示的中文错误文案（兼容网络不可达场景）。 */
export function getErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  if (
    error instanceof TypeError &&
    /failed to fetch|fetch failed|network|load failed/i.test(error.message)
  ) {
    return '无法连接服务器，请检查网络或确认后端服务已启动';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  return fallback;
}

/** 提取后端业务错误码；非 ApiError 返回 undefined。 */
export function getApiErrorCode(error: unknown): number | undefined {
  return error instanceof ApiError ? error.code : undefined;
}
