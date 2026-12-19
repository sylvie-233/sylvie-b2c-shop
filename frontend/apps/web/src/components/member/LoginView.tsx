'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { apiCall, ApiError } from '@sylvie/api-client';
import { Button, FormField, Icon, Input, Spinner, Tabs, useToast } from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { mergeGuestCart } from '@/stores/guest-cart';
import { DevCodeHint, FormErrorBanner } from './ui';
import { useSmsCountdown } from './use-countdown';

type AuthMode = 'login' | 'register';
type LoginMethod = 'sms' | 'password';
type FieldName = 'mobile' | 'code' | 'loginPassword' | 'registerPassword' | 'registerNickname';
type FieldErrors = Partial<Record<FieldName, string>>;

const MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const CODE_PATTERN = /^\d{6}$/;

function onlySitePath(raw: string | null | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  if (value.startsWith('/login')) return '/';
  return value;
}

function validateMobile(value: string): string | undefined {
  const mobile = value.trim();
  if (!mobile) return '请输入手机号';
  if (!MOBILE_PATTERN.test(mobile)) return '请输入正确的 11 位手机号';
  return undefined;
}

function validateCode(value: string): string | undefined {
  const code = value.trim();
  if (!code) return '请输入短信验证码';
  if (!CODE_PATTERN.test(code)) return '验证码为 6 位数字';
  return undefined;
}

function LoginLoading({ text }: { text: string }) {
  return (
    <div className="shop-container py-10 pb-24 md:py-16 md:pb-12">
      <div className="mx-auto flex min-h-[420px] max-w-md flex-col items-center justify-center rounded-3xl border border-ink-200/70 bg-surface px-6 py-12 text-center shadow-card">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-500">
          <Spinner size="lg" />
        </span>
        <p className="mt-5 text-sm font-medium text-ink-700">{text}</p>
      </div>
    </div>
  );
}

function BrandPanel() {
  const perks = [
    { icon: 'shield' as const, title: '正品保障', desc: '官方直供，假一赔十' },
    { icon: 'truck' as const, title: '极速发货', desc: '现货 48 小时内发出' },
    { icon: 'ticket' as const, title: '专属优惠', desc: '会员券、积分与限时活动' },
    { icon: 'rotate-ccw' as const, title: '无忧售后', desc: '7 天无理由退换' },
  ];

  return (
    <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-500 via-brand-600 to-brand-700 p-8 text-white lg:p-10">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-white/10 blur-2xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-warning-200/30 blur-3xl"
      />

      <div className="relative">
        <Link
          href="/"
          className="inline-flex items-center gap-1 rounded-lg focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
        >
          <span className="text-2xl font-black tracking-[-0.045em]">Sylvie</span>
          <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-white/90" />
        </Link>
        <h2 className="mt-8 text-2xl leading-snug font-bold tracking-tight lg:text-3xl">
          登录会员，
          <br />
          开启品质科技生活
        </h2>
        <p className="mt-3 max-w-sm text-sm leading-6 text-white/80">
          同步购物车、查看订单进度、领取会员专属优惠券，享受更省心的购物体验。
        </p>
      </div>

      <ul className="relative mt-8 grid grid-cols-2 gap-3 lg:mt-10">
        {perks.map((perk) => (
          <li key={perk.title} className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-sm">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
              <Icon name={perk.icon} size={16} />
            </span>
            <p className="mt-2 text-sm font-semibold">{perk.title}</p>
            <p className="mt-0.5 text-[11px] leading-4 text-white/70">{perk.desc}</p>
          </li>
        ))}
      </ul>

      <p className="relative mt-8 text-[11px] text-white/60">
        © Sylvie 商城 · 正品保障 · 极速发货 · 7 天无理由退换
      </p>
    </div>
  );
}

/**
 * 登录 / 注册页：
 * - 登录支持「验证码登录 / 密码登录」，可切换至注册模式；
 * - 短信验证码 60 秒倒计时，mock 渠道返回 devCode 时展示并支持一键填入；
 * - 登录/注册成功后合并游客购物车、清理旧会话缓存并安全跳转 redirect（仅站内路径）。
 */
export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const hydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);

  const redirectTarget = useMemo(
    () => onlySitePath(searchParams.get('redirect')),
    [searchParams],
  );

  const [mode, setMode] = useState<AuthMode>('login');
  const [method, setMethod] = useState<LoginMethod>('sms');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerNickname, setRegisterNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const countdown = useSmsCountdown(60);
  const submittingRef = useRef(false);

  const isRegister = mode === 'register';
  const smsScene: 'login' | 'register' = isRegister ? 'register' : 'login';

  // 已登录用户直接安全跳转，避免停留在登录页
  useEffect(() => {
    if (!hydrated) return;
    if (!accessToken) return;
    if (submittingRef.current) return;
    router.replace(redirectTarget);
  }, [hydrated, accessToken, redirectTarget, router]);

  const clearError = (field: FieldName) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const switchMode = (nextMode: AuthMode) => {
    if (submitting || nextMode === mode) return;
    setMode(nextMode);
    setCode('');
    setDevCode(null);
    setErrors({});
    setFormError(null);
  };

  const switchMethod = (nextMethod: LoginMethod) => {
    if (submitting) return;
    setMethod(nextMethod);
    setErrors({});
    setFormError(null);
  };

  const handleMobileChange = (value: string) => {
    setMobile(value.replace(/[^\d]/g, '').slice(0, 11));
    setDevCode(null);
    clearError('mobile');
    setFormError(null);
  };

  const handleSendCode = async () => {
    if (sendingCode || countdown.active || submitting) return;
    const mobileError = validateMobile(mobile);
    if (mobileError) {
      setErrors((prev) => ({ ...prev, mobile: mobileError }));
      return;
    }

    setSendingCode(true);
    setFormError(null);
    try {
      const result = await apiCall(
        portalClient.POST('/api/portal/auth/sms-code', {
          body: { mobile: mobile.trim(), scene: smsScene },
        }),
      );
      setDevCode(result.devCode || null);
      countdown.start(60);
      setCode('');
      clearError('code');
      toast.success('验证码已发送，请注意查收');
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
      if (error instanceof ApiError && /60\s*秒|频繁/.test(error.message)) {
        countdown.start(60);
      }
    } finally {
      setSendingCode(false);
    }
  };

  const fillDevCode = () => {
    if (!devCode) return;
    setCode(devCode);
    clearError('code');
  };

  const fillDemoAccount = () => {
    if (submitting) return;
    setMode('login');
    setMethod('password');
    setMobile('13800138000');
    setLoginPassword('123456');
    setCode('');
    setDevCode(null);
    setErrors({});
    setFormError(null);
    toast.info('已填入演示会员账号，点击「立即登录」即可');
  };

  const validateForm = (): FieldErrors => {
    const next: FieldErrors = {};
    const mobileError = validateMobile(mobile);
    if (mobileError) next.mobile = mobileError;

    if (isRegister) {
      const codeError = validateCode(code);
      if (codeError) next.code = codeError;
      const pwd = registerPassword;
      if (pwd && (pwd.length < 6 || pwd.length > 32)) {
        next.registerPassword = '密码长度需为 6-32 位';
      }
      const nickname = registerNickname.trim();
      if (nickname && (nickname.length < 2 || nickname.length > 20)) {
        next.registerNickname = '昵称长度需为 2-20 个字符';
      }
    } else if (method === 'sms') {
      const codeError = validateCode(code);
      if (codeError) next.code = codeError;
    } else if (!loginPassword) {
      next.loginPassword = '请输入登录密码';
    }

    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || sendingCode) return;

    const nextErrors = validateForm();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    submittingRef.current = true;

    const trimmedMobile = mobile.trim();
    let successMessage = '登录成功';

    try {
      let result;
      if (isRegister) {
        const password = registerPassword;
        const nickname = registerNickname.trim();
        result = await apiCall(
          portalClient.POST('/api/portal/auth/register', {
            body: {
              mobile: trimmedMobile,
              code: code.trim(),
              ...(password ? { password } : {}),
              ...(nickname ? { nickname } : {}),
            },
          }),
        );
        successMessage = '注册成功，已自动登录';
      } else if (method === 'sms') {
        result = await apiCall(
          portalClient.POST('/api/portal/auth/login', {
            body: { mobile: trimmedMobile, code: code.trim(), scene: 'login' },
          }),
        );
      } else {
        result = await apiCall(
          portalClient.POST('/api/portal/auth/login', {
            body: { mobile: trimmedMobile, password: loginPassword },
          }),
        );
      }

      useAuthStore.getState().setAuth({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        member: result.member,
      });

      let mergedCount = 0;
      try {
        const merged = await mergeGuestCart(portalClient, queryClient);
        mergedCount = merged?.mergedCount ?? 0;
      } catch (mergeError) {
        toast.error(`游客购物车合并失败：${getErrorMessage(mergeError)}`);
      }

      // 清理可能残留的其他账号缓存，并刷新购物车角标
      queryClient.removeQueries({ queryKey: ['member'] });
      queryClient.removeQueries({ queryKey: ['orders'] });
      queryClient.removeQueries({ queryKey: queryKeys.couponsAvailable });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cartCount }),
      ]);

      toast.success(
        mergedCount > 0 ? `${successMessage}，已合并 ${mergedCount} 件购物车商品` : successMessage,
      );
      router.replace(redirectTarget);
    } catch (error) {
      submittingRef.current = false;
      setSubmitting(false);
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
    }
  };

  // 本地登录态恢复中 / 已登录即将跳转：不渲染表单，避免闪现
  if (!hydrated) {
    return <LoginLoading text="正在检查登录状态…" />;
  }
  if (accessToken) {
    return <LoginLoading text="您已登录，正在跳转…" />;
  }

  const countdownLabel = countdown.active
    ? `${countdown.remaining}s 后重发`
    : sendingCode
      ? '发送中…'
      : '获取验证码';

  const submitLabel = isRegister ? '注册并登录' : method === 'sms' ? '立即登录' : '立即登录';

  return (
    <div className="shop-container py-6 pb-24 sm:py-8 md:py-12 md:pb-12">
      <div className="mx-auto max-w-5xl">
        <div className="grid overflow-hidden rounded-3xl border border-ink-200/70 bg-surface shadow-card md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:grid-cols-[1.05fr_minmax(0,1fr)]">
          <div className="hidden md:block">
            <BrandPanel />
          </div>

          <div className="p-5 sm:p-8 lg:p-10">
            {/* 移动端品牌头 */}
            <div className="mb-6 flex items-center justify-between md:hidden">
              <Link href="/" className="inline-flex items-center gap-1">
                <span className="text-xl font-black tracking-[-0.045em] text-brand-500">Sylvie</span>
                <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-brand-500" />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-brand-600"
              >
                <Icon name="arrow-left" size={13} />
                返回首页
              </Link>
            </div>

            <div className="mb-5">
              <h1 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
                {isRegister ? '创建 Sylvie 会员账号' : '欢迎回来'}
              </h1>
              <p className="mt-1.5 text-xs leading-5 text-ink-500 sm:text-sm">
                {isRegister
                  ? '使用手机号验证码快速注册，注册后可同步购物车与订单。'
                  : '使用手机号验证码或密码登录，享受会员专属权益。'}
              </p>
            </div>

            {!isRegister ? (
              <Tabs
                items={[
                  { value: 'sms', label: '验证码登录' },
                  { value: 'password', label: '密码登录' },
                ]}
                value={method}
                onValueChange={(value) => switchMethod(value as LoginMethod)}
                variant="line"
                className="mb-5"
              />
            ) : null}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <FormErrorBanner message={formError} />

              <FormField label="手机号" required error={errors.mobile} htmlFor="login-mobile">
                <Input
                  id="login-mobile"
                  size="lg"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={11}
                  placeholder="请输入 11 位手机号"
                  value={mobile}
                  invalid={Boolean(errors.mobile)}
                  onChange={(event) => handleMobileChange(event.target.value)}
                />
              </FormField>

              {isRegister ? (
                <>
                  <FormField
                    label="短信验证码"
                    required
                    error={errors.code}
                    htmlFor="register-code"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        id="register-code"
                        size="lg"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="请输入 6 位验证码"
                        value={code}
                        invalid={Boolean(errors.code)}
                        onChange={(event) => {
                          setCode(event.target.value.replace(/[^\d]/g, '').slice(0, 6));
                          clearError('code');
                        }}
                      />
                      <Button
                        variant="outline"
                        size="lg"
                        className="w-[116px] shrink-0 px-2 text-xs sm:w-[128px] sm:text-sm"
                        loading={sendingCode}
                        disabled={sendingCode || countdown.active || submitting}
                        onClick={handleSendCode}
                      >
                        {countdownLabel}
                      </Button>
                    </div>
                  </FormField>

                  <DevCodeHint code={devCode} onFill={fillDevCode} label="注册验证码" />

                  <FormField
                    label="设置密码（可选）"
                    error={errors.registerPassword}
                    hint="6-32 位；不设置则后续可通过短信验证码登录"
                    htmlFor="register-password"
                  >
                    <Input
                      id="register-password"
                      size="lg"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={32}
                      placeholder="设置登录密码（可选）"
                      value={registerPassword}
                      invalid={Boolean(errors.registerPassword)}
                      onChange={(event) => {
                        setRegisterPassword(event.target.value);
                        clearError('registerPassword');
                      }}
                      rightSlot={
                        <button
                          type="button"
                          aria-label={showPassword ? '隐藏密码' : '显示密码'}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                        >
                          <Icon name={showPassword ? 'eye-off' : 'eye'} size={16} />
                        </button>
                      }
                    />
                  </FormField>

                  <FormField
                    label="昵称（可选）"
                    error={errors.registerNickname}
                    hint="2-20 个字符；不填则默认「用户 + 手机后 4 位」"
                    htmlFor="register-nickname"
                  >
                    <Input
                      id="register-nickname"
                      size="lg"
                      type="text"
                      autoComplete="nickname"
                      maxLength={20}
                      placeholder="给自己起个昵称（可选）"
                      value={registerNickname}
                      invalid={Boolean(errors.registerNickname)}
                      onChange={(event) => {
                        setRegisterNickname(event.target.value);
                        clearError('registerNickname');
                      }}
                    />
                  </FormField>
                </>
              ) : method === 'sms' ? (
                <>
                  <FormField label="短信验证码" required error={errors.code} htmlFor="login-code">
                    <div className="flex items-center gap-2">
                      <Input
                        id="login-code"
                        size="lg"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="请输入 6 位验证码"
                        value={code}
                        invalid={Boolean(errors.code)}
                        onChange={(event) => {
                          setCode(event.target.value.replace(/[^\d]/g, '').slice(0, 6));
                          clearError('code');
                        }}
                      />
                      <Button
                        variant="outline"
                        size="lg"
                        className="w-[116px] shrink-0 px-2 text-xs sm:w-[128px] sm:text-sm"
                        loading={sendingCode}
                        disabled={sendingCode || countdown.active || submitting}
                        onClick={handleSendCode}
                      >
                        {countdownLabel}
                      </Button>
                    </div>
                  </FormField>

                  <DevCodeHint code={devCode} onFill={fillDevCode} />

                  <p className="text-xs leading-5 text-ink-500">
                    未注册的手机号验证成功后将自动创建会员账号。
                  </p>
                </>
              ) : (
                <FormField label="登录密码" required error={errors.loginPassword} htmlFor="login-password">
                  <Input
                    id="login-password"
                    size="lg"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={32}
                    placeholder="请输入登录密码"
                    value={loginPassword}
                    invalid={Boolean(errors.loginPassword)}
                    onChange={(event) => {
                      setLoginPassword(event.target.value);
                      clearError('loginPassword');
                      setFormError(null);
                    }}
                    rightSlot={
                      <button
                        type="button"
                        aria-label={showPassword ? '隐藏密码' : '显示密码'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        <Icon name={showPassword ? 'eye-off' : 'eye'} size={16} />
                      </button>
                    }
                  />
                </FormField>
              )}

              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={sendingCode}
                className="mt-2"
              >
                {submitLabel}
              </Button>

              <div className="pt-1 text-center text-xs text-ink-500 sm:text-sm">
                {isRegister ? (
                  <>
                    已有账号？
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="ml-1 rounded font-semibold text-brand-600 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      去登录
                    </button>
                  </>
                ) : (
                  <>
                    还没有账号？
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="ml-1 rounded font-semibold text-brand-600 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      立即注册
                    </button>
                  </>
                )}
              </div>
            </form>

            {!isRegister ? (
              <div className="mt-6 rounded-2xl border border-ink-200/80 bg-ink-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-800">
                      <Icon name="info" size={14} className="text-brand-500" />
                      演示会员账号
                    </p>
                    <p className="mt-1 font-mono text-xs text-ink-600">
                      13800138000 / 123456
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fillDemoAccount}
                    className="shrink-0 rounded-lg border border-ink-200 bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-700 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    一键填入
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-4 text-ink-500">
                  也可使用任意手机号 + 验证码登录（mock 短信会直接展示验证码，支持一键填入）。
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginView;
