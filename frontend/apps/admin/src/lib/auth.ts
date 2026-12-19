import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { components } from '@sylvie/api-client';

export type AdminProfile = components['schemas']['AdminProfileDto'];
export type MenuNode = components['schemas']['MenuNodeDto'];

/** 后台会话中保留的最小管理员信息（菜单 + 权限码 + 基础资料）。 */
export type AdminInfo = Pick<
  AdminProfile,
  'id' | 'username' | 'nickname' | 'avatarUrl' | 'isSuper' | 'permissions' | 'menus'
>;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface SetAuthPayload extends AuthTokens {
  admin: AdminInfo;
}

export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  admin: AdminInfo | null;
  setAuth: (payload: SetAuthPayload) => void;
  setTokens: (tokens: AuthTokens) => void;
  setAdmin: (admin: AdminInfo | null) => void;
  logout: () => void;
  hasPerm: (code: string) => boolean;
  hasAnyPerm: (codes: readonly string[]) => boolean;
}

export const AUTH_STORAGE_KEY = 'sylvie-admin-auth';

function toAdminInfo(admin: AdminInfo): AdminInfo {
  return {
    id: admin.id,
    username: admin.username,
    nickname: admin.nickname,
    avatarUrl: admin.avatarUrl,
    isSuper: admin.isSuper,
    permissions: [...admin.permissions],
    menus: admin.menus,
  };
}

/**
 * 后台登录态（独立于前台会员会话，localStorage key 固定为 `sylvie-admin-auth`）。
 * 令牌刷新由 `lib/api.ts` 中的 adminClient 自动完成。
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      admin: null,
      setAuth: ({ accessToken, refreshToken, admin }) =>
        set({ accessToken, refreshToken, admin: toAdminInfo(admin) }),
      setTokens: ({ accessToken, refreshToken }) => set({ accessToken, refreshToken }),
      setAdmin: (admin) => set({ admin: admin ? toAdminInfo(admin) : null }),
      logout: () => set({ accessToken: null, refreshToken: null, admin: null }),
      hasPerm: (code) => {
        const admin = get().admin;
        if (!admin) return false;
        return admin.isSuper || admin.permissions.includes(code);
      },
      hasAnyPerm: (codes) => {
        const admin = get().admin;
        if (!admin) return false;
        if (admin.isSuper) return true;
        return codes.some((code) => admin.permissions.includes(code));
      },
    }),
    {
      name: AUTH_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        admin: state.admin,
      }),
    },
  ),
);

export function selectIsAuthenticated(state: AuthState): boolean {
  return Boolean(state.accessToken && state.admin);
}
