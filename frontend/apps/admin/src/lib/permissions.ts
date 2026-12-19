import { useMemo } from 'react';
import { useAuthStore, type AdminInfo } from './auth';

const EMPTY_PERMISSIONS: string[] = [];

/** 纯函数版权限判断（用于工具函数 / 非组件逻辑）。 */
export function hasAdminPermission(admin: AdminInfo | null | undefined, code: string): boolean {
  if (!admin) return false;
  return admin.isSuper || admin.permissions.includes(code);
}

export function hasAnyAdminPermission(
  admin: AdminInfo | null | undefined,
  codes: readonly string[],
): boolean {
  if (!admin) return false;
  if (admin.isSuper) return true;
  return codes.some((code) => admin.permissions.includes(code));
}

/** 从 store 读取当前管理员是否拥有指定权限。 */
export function canAccess(code: string): boolean {
  return useAuthStore.getState().hasPerm(code);
}

export interface AdminPermissionApi {
  /** 是否超级管理员（拥有全部权限） */
  isSuper: boolean;
  /** 当前管理员权限码列表 */
  permissions: string[];
  hasPerm: (code: string) => boolean;
  hasAnyPerm: (codes: readonly string[]) => boolean;
  hasAllPerm: (codes: readonly string[]) => boolean;
}

/**
 * 组件内权限 Hook：
 *   const { hasPerm, hasAnyPerm } = useAdminPerm();
 *   hasPerm('order:deliver') // 按钮级显隐 / 操作开关
 */
export function useAdminPerm(): AdminPermissionApi {
  const admin = useAuthStore((state) => state.admin);

  return useMemo<AdminPermissionApi>(() => {
    const isSuper = Boolean(admin?.isSuper);
    const permissions = admin?.permissions ?? EMPTY_PERMISSIONS;
    return {
      isSuper,
      permissions,
      hasPerm: (code) => isSuper || permissions.includes(code),
      hasAnyPerm: (codes) => isSuper || codes.some((code) => permissions.includes(code)),
      hasAllPerm: (codes) => isSuper || codes.every((code) => permissions.includes(code)),
    };
  }, [admin]);
}
