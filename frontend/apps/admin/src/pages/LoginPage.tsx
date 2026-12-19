import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  FormField,
  Icon,
  IconButton,
  Input,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

type AdminLoginResponse = components['schemas']['AdminLoginResponse'];

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入用户名').max(50, '用户名长度不能超过 50 个字符'),
  password: z.string().min(1, '请输入密码').max(64, '密码长度不能超过 64 个字符'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

/** 仅允许站内路径回跳，防止开放重定向。 */
function resolveRedirect(raw: string | null): string {
  if (!raw) return '/dashboard';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('://')) return '/dashboard';
  if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login#')) return '/dashboard';
  return raw;
}

function BrandLockup() {
  return (
    <div className="flex items-center justify-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-base font-semibold text-white shadow-sm">
        S
      </span>
      <span className="flex items-baseline gap-2">
        <span className="font-display text-xl font-semibold tracking-tight text-ink-900">Sylvie</span>
        <span className="text-[10px] font-medium tracking-[0.18em] text-ink-500 uppercase">
          Admin
        </span>
      </span>
    </div>
  );
}

/** 后台登录页：左侧品牌视觉区 + 右侧登录表单卡片。 */
export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const accessToken = useAuthStore((state) => state.accessToken);
  const admin = useAuthStore((state) => state.admin);
  const setAuth = useAuthStore((state) => state.setAuth);
  // 仅在进入登录页时就已登录才强制跳看板；登录成功后的 redirect 回跳不应被覆盖
  const enteredAuthenticated = useRef(Boolean(accessToken && admin));

  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    defaultValues: { username: '', password: '' },
  });

  useEffect(() => {
    document.title = '登录 · Sylvie 商城管理后台';
  }, []);

  // 已登录访问 /login 直接进入看板
  if (enteredAuthenticated.current && accessToken && admin) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    clearErrors();

    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      const firstErrorByField = new Map<string, string>();
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          typeof field === 'string' &&
          (field === 'username' || field === 'password') &&
          !firstErrorByField.has(field)
        ) {
          firstErrorByField.set(field, issue.message);
        }
      }
      for (const [field, message] of firstErrorByField) {
        if (field === 'username' || field === 'password') {
          setError(field, { type: 'validation', message });
        }
      }
      return;
    }

    try {
      const data = await apiCall<AdminLoginResponse>(
        adminClient.POST('/api/admin/auth/login', {
          body: {
            username: parsed.data.username,
            password: parsed.data.password,
          },
        }),
      );
      setAuth({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        admin: data.admin,
      });
      toast.success(`欢迎回来，${data.admin.nickname || data.admin.username}`);
      navigate(resolveRedirect(searchParams.get('redirect')), { replace: true });
    } catch (error) {
      setFormError(getErrorMessage(error, '登录失败，请检查用户名和密码'));
    }
  });

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-surface-muted px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(rgba(28, 25, 23, 0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(28, 25, 23, 0.035) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 25%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 70% 60% at 50% 45%, #000 25%, transparent 100%)',
        }}
      />

      <main className="relative w-full max-w-[400px]">
        <div className="mb-6 flex justify-center">
          <BrandLockup />
        </div>

        <Card className="p-6 shadow-sm sm:p-7">
          <h1 className="mb-6 text-lg font-semibold tracking-tight text-ink-900">管理员登录</h1>

          <form
            noValidate
            onSubmit={onSubmit}
            onChange={() => {
              if (formError) setFormError(null);
              if (errors.username) clearErrors('username');
              if (errors.password) clearErrors('password');
            }}
            className="space-y-4"
          >
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm leading-5 text-danger-700"
              >
                <Icon name="alert-circle" size={17} className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">{formError}</span>
              </div>
            ) : null}

            <FormField label="用户名" htmlFor="login-username" error={errors.username?.message} required>
              <Input
                id="login-username"
                size="lg"
                leftIcon="user"
                placeholder="请输入管理员用户名"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                invalid={Boolean(errors.username)}
                {...register('username')}
              />
            </FormField>

            <FormField label="密码" htmlFor="login-password" error={errors.password?.message} required>
              <Input
                id="login-password"
                size="lg"
                leftIcon="shield"
                type={showPassword ? 'text' : 'password'}
                placeholder="请输入登录密码"
                autoComplete="current-password"
                invalid={Boolean(errors.password)}
                rightSlot={
                  <IconButton
                    type="button"
                    icon={showPassword ? 'eye-off' : 'eye'}
                    label={showPassword ? '隐藏密码' : '显示密码'}
                    aria-pressed={showPassword}
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowPassword((value) => !value)}
                  />
                }
                {...register('password')}
              />
            </FormField>

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={isSubmitting}
              leftIcon={<Icon name="arrow-right" size={17} />}
            >
              登录
            </Button>
          </form>
        </Card>

        <p className="mt-6 text-center text-[11px] text-ink-400">© 2026 Sylvie</p>
      </main>
    </div>
  );
}
