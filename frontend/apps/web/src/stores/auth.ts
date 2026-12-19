import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MemberProfileDto } from '@/lib/api-types';

export interface AuthSessionPayload {
  accessToken: string;
  refreshToken: string;
  member?: MemberProfileDto | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  member: MemberProfileDto | null;
  /** 是否已完成 localStorage 恢复；SSR 与首帧均为 false，避免水合不一致 */
  hydrated: boolean;
  setAuth: (payload: AuthSessionPayload) => void;
  setTokens: (tokens: AuthTokens) => void;
  setMember: (member: MemberProfileDto | null) => void;
  setHydrated: (hydrated: boolean) => void;
  logout: () => void;
}

interface PersistedAuthState {
  accessToken: string | null;
  refreshToken: string | null;
  member: MemberProfileDto | null;
}

/**
 * 前台会员登录态（localStorage 持久化，key: sylvie-web-auth）。
 *
 * 采用 skipHydration + Providers 的 useEffect 手动恢复：
 * - 服务端与客户端首帧状态一致（hydrated=false），避免水合不匹配；
 * - 恢复完成后 hydrated=true，受保护页面 / 头部用户区再据此渲染。
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      member: null,
      hydrated: false,

      setAuth: (payload) =>
        set((state) => ({
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          member: payload.member ?? state.member ?? null,
          hydrated: true,
        })),

      setTokens: (tokens) =>
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        }),

      setMember: (member) => set({ member }),

      setHydrated: (hydrated) => set({ hydrated }),

      logout: () =>
        set({
          accessToken: null,
          refreshToken: null,
          member: null,
        }),
    }),
    {
      name: 'sylvie-web-auth',
      skipHydration: true,
      partialize: (state): PersistedAuthState => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        member: state.member,
      }),
      merge: (persistedState, currentState) => {
        const saved = (persistedState ?? {}) as Partial<PersistedAuthState>;
        return {
          ...currentState,
          accessToken: saved.accessToken ?? null,
          refreshToken: saved.refreshToken ?? null,
          member: saved.member ?? null,
        };
      },
    },
  ),
);
