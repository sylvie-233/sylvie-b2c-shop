import { getApiBaseUrl } from '../config';
import type { LoginResponse, MemberProfileDto, TokenRefreshResponse } from '../types/api';
import { EVENTS, events } from '../utils/events';

const AUTH_STORAGE_KEY = 'sylvie_mini_auth_v1';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  member: MemberProfileDto | null;
}

let session: AuthSession | null = null;
let hydrated = false;
let authExpiredHandler: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

function persist(): void {
  try {
    if (session) {
      wx.setStorageSync(AUTH_STORAGE_KEY, session);
    } else {
      wx.removeStorageSync(AUTH_STORAGE_KEY);
    }
  } catch {
    // 存储失败不阻塞登录态流转
  }
}

export function hydrateSession(): AuthSession | null {
  if (hydrated) return session;
  hydrated = true;
  try {
    const raw = wx.getStorageSync(AUTH_STORAGE_KEY) as Partial<AuthSession> | string | null;
    if (raw && typeof raw === 'object' && typeof raw.accessToken === 'string' && raw.accessToken) {
      session = {
        accessToken: raw.accessToken,
        refreshToken: typeof raw.refreshToken === 'string' ? raw.refreshToken : '',
        member: raw.member ?? null,
      };
    }
  } catch {
    session = null;
  }
  return session;
}

export function getSession(): AuthSession | null {
  return hydrated ? session : hydrateSession();
}

export function getAccessToken(): string {
  return getSession()?.accessToken ?? '';
}

export function getRefreshToken(): string {
  return getSession()?.refreshToken ?? '';
}

export function getCachedMember(): MemberProfileDto | null {
  return getSession()?.member ?? null;
}

export function isLoggedIn(): boolean {
  return Boolean(getAccessToken());
}

export function setSession(payload: {
  accessToken: string;
  refreshToken: string;
  member?: MemberProfileDto | null;
}): AuthSession {
  const next: AuthSession = {
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    member: payload.member ?? session?.member ?? null,
  };
  session = next;
  hydrated = true;
  persist();
  events.emit(EVENTS.AUTH_CHANGED, next);
  return next;
}

export function applyLoginResponse(result: LoginResponse): AuthSession {
  return setSession({
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    member: result.member ?? null,
  });
}

export function updateMember(member: MemberProfileDto): void {
  if (!session) return;
  session = { ...session, member };
  persist();
  events.emit(EVENTS.AUTH_CHANGED, session);
}

export function clearSession(): void {
  const had = Boolean(session);
  session = null;
  persist();
  if (had) events.emit(EVENTS.AUTH_CHANGED, null);
}

export function setAuthExpiredHandler(handler: (() => void) | null): void {
  authExpiredHandler = handler;
}

export function notifyAuthExpired(): void {
  if (authExpiredHandler) {
    try {
      authExpiredHandler();
    } catch {
      // 忽略跳转异常
    }
  }
}

function parseEnvelope<T>(payload: unknown): { code: number; message: string; data: T | null } | null {
  let value = payload;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.code !== 'number') return null;
  return {
    code: record.code,
    message: typeof record.message === 'string' ? record.message : '',
    data: (record.data ?? null) as T | null,
  };
}

/** 使用 refreshToken 换取新令牌；并发调用共享同一次刷新请求。 */
export function refreshTokens(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const current = getSession();
  const refreshToken = current?.refreshToken;
  if (!refreshToken) return Promise.resolve(null);

  refreshPromise = new Promise<string | null>((resolve) => {
    wx.request({
      url: `${getApiBaseUrl()}/api/portal/auth/refresh`,
      method: 'POST',
      header: { 'content-type': 'application/json' },
      data: { refreshToken },
      timeout: 12000,
      success: (res) => {
        const envelope = parseEnvelope<TokenRefreshResponse>(res.data);
        if (
          res.statusCode >= 200 &&
          res.statusCode < 300 &&
          envelope &&
          envelope.code === 0 &&
          envelope.data?.accessToken &&
          envelope.data.refreshToken
        ) {
          setSession({
            accessToken: envelope.data.accessToken,
            refreshToken: envelope.data.refreshToken,
            member: current?.member ?? null,
          });
          resolve(envelope.data.accessToken);
        } else {
          resolve(null);
        }
      },
      fail: () => resolve(null),
      complete: () => {
        refreshPromise = null;
      },
    });
  });
  return refreshPromise;
}
