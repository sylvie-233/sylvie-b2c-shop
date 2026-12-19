import { useLocation, useNavigate } from 'react-router';
import { Button, Icon } from '@sylvie/ui';
import { useAuthStore } from '@/lib/auth';
import { findFirstAccessiblePath } from '@/lib/menu';

/** 404 页面（登录后位于 AdminLayout 内容区内）。 */
export default function NotFoundPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = useAuthStore((state) => state.admin);

  const homePath = findFirstAccessiblePath(admin?.menus ?? []) || '/dashboard';
  const canGoBack = location.key !== 'default';

  return (
    <div className="flex min-h-[68vh] items-center justify-center py-8">
      <div className="w-full max-w-lg rounded-2xl border border-ink-200/80 bg-surface p-8 text-center shadow-card sm:p-10">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Icon name="search" size={30} strokeWidth={1.7} />
        </div>
        <p className="mt-5 text-xs font-semibold tracking-[0.22em] text-brand-600">404 NOT FOUND</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-900">页面不存在</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-500">
          您访问的页面可能已被移动、删除，或链接地址有误。请检查地址后重试。
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button
            leftIcon={<Icon name="home" size={16} />}
            onClick={() => navigate(homePath, { replace: true })}
          >
            返回首页
          </Button>
          {canGoBack ? (
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={16} />}
              onClick={() => navigate(-1)}
            >
              返回上一页
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
