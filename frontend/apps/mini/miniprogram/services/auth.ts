import type {
  LoginResponse,
  MemberProfileDto,
  SmsCodeResponse,
} from '../types/api';
import { getErrorMessage, request, showToast } from './request';
import {
  applyLoginResponse,
  clearSession,
  getCachedMember,
  getRefreshToken,
  isLoggedIn,
  updateMember,
} from './session';
import { mergeGuestCartIfNeeded, syncCartBadge } from './cart';

export type SmsScene = 'login' | 'register' | 'bind' | 'reset';

export async function sendSmsCode(mobile: string, scene: SmsScene): Promise<SmsCodeResponse> {
  return request<SmsCodeResponse>('/api/portal/auth/sms-code', {
    method: 'POST',
    auth: false,
    data: { mobile, scene },
  });
}

interface LoginSuccess {
  member: MemberProfileDto | null;
  mergedCount: number;
  skippedCount: number;
}

async function finishLogin(result: LoginResponse): Promise<LoginSuccess> {
  applyLoginResponse(result);
  let mergedCount = 0;
  let skippedCount = 0;
  try {
    const merged = await mergeGuestCartIfNeeded();
    mergedCount = merged?.mergedCount ?? 0;
    skippedCount = merged?.skipped?.length ?? 0;
  } catch (error) {
    showToast(`购物车合并失败：${getErrorMessage(error)}`);
  }
  await syncCartBadge();
  return { member: result.member ?? null, mergedCount, skippedCount };
}

export async function loginBySms(mobile: string, code: string): Promise<LoginSuccess> {
  const result = await request<LoginResponse>('/api/portal/auth/login', {
    method: 'POST',
    auth: false,
    data: { mobile, code, scene: 'login' },
  });
  return finishLogin(result);
}

export async function loginByPassword(mobile: string, password: string): Promise<LoginSuccess> {
  const result = await request<LoginResponse>('/api/portal/auth/login', {
    method: 'POST',
    auth: false,
    data: { mobile, password },
  });
  return finishLogin(result);
}

export async function registerMember(payload: {
  mobile: string;
  code: string;
  password?: string;
  nickname?: string;
}): Promise<LoginSuccess> {
  const result = await request<LoginResponse>('/api/portal/auth/register', {
    method: 'POST',
    auth: false,
    data: payload,
  });
  return finishLogin(result);
}

export async function logout(): Promise<void> {
  const refreshToken = getRefreshToken();
  try {
    if (refreshToken) {
      await request<null>('/api/portal/auth/logout', {
        method: 'POST',
        data: { refreshToken },
      });
    }
  } catch {
    // 退出登录即使服务端失败也清理本地会话
  } finally {
    clearSession();
    await syncCartBadge();
  }
}

export async function fetchProfile(): Promise<MemberProfileDto> {
  const profile = await request<MemberProfileDto>('/api/portal/member/profile');
  updateMember(profile);
  return profile;
}

/** 需要登录时跳转登录页，返回当前是否已登录。 */
export function ensureLogin(): boolean {
  if (isLoggedIn()) return true;
  const pages = getCurrentPages();
  const current = pages[pages.length - 1];
  const route = current?.route ?? '';
  if (route.startsWith('pkg-member/pages/login/')) return false;
  wx.navigateTo({ url: '/pkg-member/pages/login/index' });
  return false;
}

export function cachedMember(): MemberProfileDto | null {
  return getCachedMember();
}

export function currentMemberId(): number | null {
  return getCachedMember()?.id ?? null;
}
