import type { ReactNode } from 'react';
import { useAuthStore } from '@/lib/auth';
import { NoPermissionPage } from '@/pages/NoPermissionPage';

export interface RequirePermissionProps {
  /** 路由所需权限码（如 report:dashboard） */
  permission: string;
  children: ReactNode;
}

/**
 * 路由级权限守卫：已登录但缺少权限码时展示 403 页面。
 * 前端守卫只是体验层兜底，接口鉴权仍由后端强制校验。
 */
export function RequirePermission({ permission, children }: RequirePermissionProps) {
  const admin = useAuthStore((state) => state.admin);
  const allowed = Boolean(admin && (admin.isSuper || admin.permissions.includes(permission)));

  if (!allowed) {
    return <NoPermissionPage permission={permission} />;
  }

  return <>{children}</>;
}

export default RequirePermission;
