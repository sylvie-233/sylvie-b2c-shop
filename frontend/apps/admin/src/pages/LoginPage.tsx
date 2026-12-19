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
  type IconName,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

type AdminLoginResponse = components['schemas']['AdminLoginResponse'];

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入用户名').max(50, '用户名长度不能超过 50 个字符'),
  password: z.string().min(1, '请输入密码').max(64, '密码长度不能超过 64 个字符'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const FEATURE_HIGHLIGHTS: Array<{ icon: IconName; label: string }> = [
  { icon: 'box', label: '商品与库存' },
  { icon: 'truck', label: '订单与履约' },
  { icon: 'megaphone', label: '营销与会员' },
  { icon: 'bar-chart', label: '数据看板' },
];

/** 仅允许站内路径回跳，防止开放重定向。 */
function resolveRedirect(raw: string | null): string {
  if (!raw) return '/dashboard';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('://')) return '/dashboard';
  if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login#')) return '/dashboard';
  return raw;
}

function BrandLockup() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 font-display text-lg font-bold text-white shadow-brand ring-1 ring-white/20">
        S
      </span>
      <span className="flex items-baseline gap-2">
        <span className="font-display text-xl font-semibold tracking-tight text-white">Sylvie</span>
        <span className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-ink-300 uppercase">
          Admin
        </span>
      </span>
    </div>
  );
}

function LoginArtwork() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-24 -left-24 h-[420px] w-[420px] rounded-full bg-brand-500/25 blur-3xl" />
      <div className="absolute top-1/3 -right-24 h-[380px] w-[380px] rounded-full bg-brand-600/20 blur-3xl" />
      <div className="absolute -bottom-36 left-1/4 h-[360px] w-[360px] rounded-full bg-brand-300/10 blur-3xl" />
      <svg
        className="absolute inset-0 h-full w-full opacity-40"
        viewBox="0 0 800 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id="admin-login-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M48 0H0V48" stroke="white" strokeOpacity="0.06" />
          </pattern>
        </defs>
        <rect width="800" height="900" fill="url(#admin-login-grid)" />
        <circle cx="650" cy="160" r="150" stroke="white" strokeOpacity="0.1" />
        <circle cx="650" cy="160" r="235" stroke="white" strokeOpacity="0.06" strokeDasharray="4 10" />
        <circle cx="120" cy="700" r="190" stroke="#ff8654" strokeOpacity="0.2" />
        <circle cx="120" cy="700" r="275" stroke="white" strokeOpacity="0.06" strokeDasharray="2 9" />
        <path d="M420 780 L630 560 L780 660" stroke="#ff8654" strokeOpacity="0.28" strokeWidth="1.5" />
        <rect
          x="560"
          y="360"
          width="120"
          height="120"
          rx="28"
          stroke="white"
          strokeOpacity="0.1"
          transform="rotate(18 620 420)"
        />
        <circle cx="620" cy="420" r="6" fill="#ff8654" fillOpacity="0.75" />
        <circle cx="230" cy="210" r="4" fill="white" fillOpacity="0.28" />
        <circle cx="310" cy="120" r="3" fill="#ff8654" fillOpacity="0.55" />
        <circle cx="710" cy="560" r="4" fill="white" fillOpacity="0.22" />
      </svg>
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
    setValue,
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

  const handleFillDemo = () => {
    setValue('username', 'admin');
    setValue('password', 'Admin@123456');
    clearErrors();
    setFormError(null);
  };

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
    <div className="flex min-h-dvh bg-surface-muted">
      {/* 左侧品牌区（lg 及以上展示） */}
      <aside className="relative hidden w-[48%] max-w-[760px] shrink-0 overflow-hidden bg-ink-950 text-white lg:flex lg:flex-col">
        <LoginArtwork />
        <div className="relative z-10 flex h-full flex-col justify-between p-10 xl:p-14">
          <BrandLockup />

          <div className="max-w-lg">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-ink-200 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-400 shadow-[0_0_0_3px_rgba(255,134,84,0.25)]" />
              单商户自营 B2C 商城 · 运营管理后台
            </p>
            <h1 className="mt-6 font-display text-4xl leading-[1.22] font-semibold tracking-tight text-white xl:text-[44px]">
              让经营更简单，
              <br />
              让增长看得见。
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-ink-300">
              从商品上架、库存履约到营销增长与财务对账，一个后台掌握商城全链路经营数据。
            </p>

            <ul className="mt-8 grid max-w-md grid-cols-2 gap-3">
              {FEATURE_HIGHLIGHTS.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-sm text-ink-200 backdrop-blur-sm"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-400">
                    <Icon name={item.icon} size={17} />
                  </span>
                  <span className="truncate font-medium">{item.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center gap-2 text-xs text-ink-500">
            <span>© 2026 Sylvie Commerce</span>
            <span aria-hidden="true">·</span>
            <span>Admin Console v1.0</span>
          </div>
        </div>
      </aside>

      {/* 右侧登录表单 */}
      <main className="relative flex min-w-0 flex-1 flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-32 -right-32 h-80 w-80 rounded-full bg-brand-100/60 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-ink-200/60 blur-3xl" />
        </div>

        <div className="relative z-10 w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 font-display text-lg font-bold text-white shadow-brand">
              S
            </span>
            <div>
              <p className="font-display text-lg leading-6 font-semibold tracking-tight text-ink-900">
                Sylvie{' '}
                <span className="ml-0.5 rounded-md bg-ink-100 px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-[0.12em] text-ink-500 uppercase">
                  Admin
                </span>
              </p>
              <p className="text-xs text-ink-500">商城运营管理后台</p>
            </div>
          </div>

          <Card className="p-6 sm:p-8">
            <div className="mb-6">
              <p className="text-xs font-semibold tracking-[0.18em] text-brand-600 uppercase">
                Admin Console
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink-900">欢迎回来</h2>
              <p className="mt-1.5 text-sm text-ink-500">登录您的管理员账号，继续管理 Sylvie 商城。</p>
            </div>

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
                登录后台
              </Button>
            </form>

            <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-dashed border-ink-200 bg-surface-subtle px-4 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-medium text-ink-700">
                  <Icon name="info" size={14} className="text-ink-400" />
                  演示账号
                </p>
                <p className="mt-1 truncate font-mono text-xs text-ink-500">admin / Admin@123456</p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleFillDemo}
                disabled={isSubmitting}
              >
                一键填入
              </Button>
            </div>
          </Card>

          <p className="mt-6 text-center text-xs leading-5 text-ink-400">
            登录即表示您已获授权并同意遵守平台运营规范与保密要求
          </p>
        </div>
      </main>
    </div>
  );
}
