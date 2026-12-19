import { useLocation, useNavigate } from 'react-router';
import { Button, Icon } from '@sylvie/ui';
import { useAuthStore } from '@/lib/auth';
import { findFirstAccessiblePath } from '@/lib/menu';

export interface NoPermissionPageProps {
  /** 当前路由要求的权限码（用于提示联系管理员开通） */
  permission?: string;
}

/** 403 无权限页面（在 AdminLayout 内容区内渲染）。 */
export function NoPermissionPage({ permission }: NoPermissionPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = useAuthStore((state) => state.admin);
  const clearAuth = useAuthStore((state) => state.logout);

  const homePath = findFirstAccessiblePath(admin?.menus ?? []);
  const canGoHome = Boolean(homePath && homePath !== location.pathname);

  const handleLogout = () => {
    clearAuth();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-[68vh] items-center justify-center py-8">
      <div className="w-full max-w-lg rounded-2xl border border-ink-200/80 bg-surface p-8 text-center shadow-card sm:p-10">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-warning-50 text-warning-600">
          <Icon name="shield" size={30} strokeWidth={1.7} />
        </div>
        <p className="mt-5 text-xs font-semibold tracking-[0.22em] text-warning-600">
          403 FORBIDDEN
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-900">无访问权限</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-500">
          当前账号没有访问该页面的权限。如需开通，请联系超级管理员为您的角色分配对应权限。
        </p>
        {permission ? (
          <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-ink-100 px-2.5 py-1 font-mono text-xs text-ink-600">
            <span className="text-ink-400">所需权限</span>
            {permission}
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {canGoHome ? (
            <Button
              leftIcon={<Icon name="home" size={16} />}
              onClick={() => navigate(homePath, { replace: true })}
            >
              返回首页
            </Button>
          ) : null}
          <Button
            variant={canGoHome ? 'outline' : 'primary'}
            leftIcon={<Icon name="logout" size={16} />}
            onClick={handleLogout}
          >
            退出登录
          </Button>
        </div>
      </div>
    </div>
  );
}

export default NoPermissionPage;
