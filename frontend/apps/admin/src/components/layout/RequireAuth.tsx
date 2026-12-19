import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuthStore } from '@/lib/auth';

/**
 * 认证守卫：未登录或会话资料缺失时跳转登录页，并携带原路径用于登录后回跳。
 */
export function RequireAuth() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const admin = useAuthStore((state) => state.admin);
  const location = useLocation();

  if (!accessToken || !admin) {
    const current = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(current)}`} replace />;
  }

  return <Outlet />;
}

export default RequireAuth;
