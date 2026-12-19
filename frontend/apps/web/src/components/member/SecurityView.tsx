'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { apiCall, ApiError } from '@sylvie/api-client';
import { maskMobile } from '@sylvie/shared';
import {
  Button,
  Checkbox,
  ConfirmDialog,
  FormField,
  Icon,
  Input,
  Skeleton,
  useToast,
  type IconName,
} from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import {
  DevCodeHint,
  FormErrorBanner,
  MemberPageHeader,
  MemberQueryError,
} from './ui';
import { useSmsCountdown, type SmsCountdown } from './use-countdown';

const MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const CODE_PATTERN = /^\d{6}$/;

interface PasswordErrors {
  oldPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

interface MobileErrors {
  oldCode?: string;
  newMobile?: string;
  newCode?: string;
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  autoComplete,
  invalid,
  disabled,
  maxLength = 32,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  invalid?: boolean;
  disabled?: boolean;
  maxLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      id={id}
      size="lg"
      type={visible ? 'text' : 'password'}
      autoComplete={autoComplete}
      maxLength={maxLength}
      placeholder={placeholder}
      value={value}
      invalid={invalid}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      rightSlot={
        <button
          type="button"
          aria-label={visible ? '隐藏密码' : '显示密码'}
          onClick={() => setVisible((prev) => !prev)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          <Icon name={visible ? 'eye-off' : 'eye'} size={16} />
        </button>
      }
    />
  );
}

function SectionCard({
  icon,
  iconClass,
  iconBgClass,
  title,
  description,
  children,
  tone = 'default',
}: {
  icon: IconName;
  iconClass: string;
  iconBgClass: string;
  title: string;
  description: string;
  children: ReactNode;
  tone?: 'default' | 'danger';
}) {
  return (
    <section
      className={
        tone === 'danger'
          ? 'rounded-2xl border border-danger-200/80 bg-danger-50/30 p-5 shadow-xs sm:p-6'
          : 'rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6'
      }
    >
      <div className="flex items-start gap-3 border-b border-ink-100 pb-4">
        <span
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBgClass} ${iconClass}`}
        >
          <Icon name={icon} size={19} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-ink-500">{description}</p>
        </div>
      </div>
      <div className="pt-5">{children}</div>
    </section>
  );
}

function SecuritySkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10" radius="xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
          <div className="mt-5 space-y-3">
            <Skeleton className="h-12 w-full" radius="xl" />
            <Skeleton className="h-12 w-full" radius="xl" />
            <Skeleton className="h-12 w-full" radius="xl" />
            <Skeleton className="h-11 w-32" radius="xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SecurityView() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const authMember = useAuthStore((state) => state.member);

  const profileQuery = useQuery({
    queryKey: queryKeys.memberProfile,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/profile')),
  });

  const profile = profileQuery.data ?? authMember;
  const currentMobile = (profile?.mobile ?? '').trim();
  const maskedMobile = profile?.maskedMobile || maskMobile(currentMobile);

  /* ------------------------------ 修改密码 ------------------------------ */
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  const validatePassword = (): PasswordErrors => {
    const next: PasswordErrors = {};
    if (!newPassword) {
      next.newPassword = '请输入新密码';
    } else if (newPassword.length < 6 || newPassword.length > 32) {
      next.newPassword = '新密码长度需为 6-32 位';
    } else if (oldPassword && oldPassword === newPassword) {
      next.newPassword = '新密码不能与原密码相同';
    }
    if (!confirmPassword) {
      next.confirmPassword = '请再次输入新密码';
    } else if (confirmPassword !== newPassword) {
      next.confirmPassword = '两次输入的新密码不一致';
    }
    return next;
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (changingPassword) return;
    const nextErrors = validatePassword();
    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors);
      return;
    }
    setPasswordErrors({});
    setPasswordError(null);
    setChangingPassword(true);
    try {
      await apiCall(
        portalClient.PUT('/api/portal/member/password', {
          body: {
            ...(oldPassword ? { oldPassword } : {}),
            newPassword,
          },
        }),
      );
      // 后端已吊销全部令牌：清理本地登录态与缓存后跳转登录页
      useAuthStore.getState().logout();
      queryClient.clear();
      if (typeof window !== 'undefined') {
        window.location.replace('/login');
      }
    } catch (error) {
      const message = getErrorMessage(error);
      setPasswordError(message);
      toast.error(message);
      setChangingPassword(false);
    }
  };

  /* ------------------------------ 换绑手机 ------------------------------ */
  const [oldCode, setOldCode] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newCode, setNewCode] = useState('');
  const [mobileErrors, setMobileErrors] = useState<MobileErrors>({});
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [sendingOldCode, setSendingOldCode] = useState(false);
  const [sendingNewCode, setSendingNewCode] = useState(false);
  const [changingMobile, setChangingMobile] = useState(false);
  const [oldDevCode, setOldDevCode] = useState<string | null>(null);
  const [newDevCode, setNewDevCode] = useState<string | null>(null);
  const oldCountdown = useSmsCountdown(60);
  const newCountdown = useSmsCountdown(60);

  const clearMobileError = (field: keyof MobileErrors) => {
    setMobileErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setMobileError(null);
  };

  const startTooFrequentCountdown = (error: unknown, countdown: SmsCountdown) => {
    if (error instanceof ApiError && /60\s*秒|频繁/.test(error.message)) {
      countdown.start(60);
    }
  };

  const handleSendOldCode = async () => {
    if (sendingOldCode || oldCountdown.active || changingMobile) return;
    if (!currentMobile || !MOBILE_PATTERN.test(currentMobile)) {
      const message = '当前手机号信息缺失，请刷新后重试';
      setMobileError(message);
      toast.error(message);
      return;
    }
    setSendingOldCode(true);
    setMobileError(null);
    try {
      const result = await apiCall(
        portalClient.POST('/api/portal/auth/sms-code', {
          body: { mobile: currentMobile, scene: 'bind' },
        }),
      );
      setOldDevCode(result.devCode || null);
      setOldCode('');
      clearMobileError('oldCode');
      oldCountdown.start(60);
      toast.success(`验证码已发送至当前手机号 ${maskedMobile}`);
    } catch (error) {
      const message = getErrorMessage(error);
      setMobileError(message);
      toast.error(message);
      startTooFrequentCountdown(error, oldCountdown);
    } finally {
      setSendingOldCode(false);
    }
  };

  const handleSendNewCode = async () => {
    if (sendingNewCode || newCountdown.active || changingMobile) return;
    const target = newMobile.trim();
    if (!target) {
      setMobileErrors((prev) => ({ ...prev, newMobile: '请输入新手机号' }));
      return;
    }
    if (!MOBILE_PATTERN.test(target)) {
      setMobileErrors((prev) => ({ ...prev, newMobile: '请输入正确的 11 位手机号' }));
      return;
    }
    if (currentMobile && target === currentMobile) {
      setMobileErrors((prev) => ({ ...prev, newMobile: '新手机号不能与当前手机号相同' }));
      return;
    }
    setSendingNewCode(true);
    setMobileError(null);
    try {
      const result = await apiCall(
        portalClient.POST('/api/portal/auth/sms-code', {
          body: { mobile: target, scene: 'bind' },
        }),
      );
      setNewDevCode(result.devCode || null);
      setNewCode('');
      clearMobileError('newCode');
      newCountdown.start(60);
      toast.success('验证码已发送至新手机号');
    } catch (error) {
      const message = getErrorMessage(error);
      setMobileError(message);
      toast.error(message);
      startTooFrequentCountdown(error, newCountdown);
    } finally {
      setSendingNewCode(false);
    }
  };

  const validateMobileForm = (): MobileErrors => {
    const next: MobileErrors = {};
    const old = oldCode.trim();
    if (!old) next.oldCode = '请输入当前手机号收到的验证码';
    else if (!CODE_PATTERN.test(old)) next.oldCode = '验证码为 6 位数字';

    const target = newMobile.trim();
    if (!target) next.newMobile = '请输入新手机号';
    else if (!MOBILE_PATTERN.test(target)) next.newMobile = '请输入正确的 11 位手机号';
    else if (currentMobile && target === currentMobile) {
      next.newMobile = '新手机号不能与当前手机号相同';
    }

    const code = newCode.trim();
    if (!code) next.newCode = '请输入新手机号收到的验证码';
    else if (!CODE_PATTERN.test(code)) next.newCode = '验证码为 6 位数字';

    return next;
  };

  const handleMobileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (changingMobile) return;
    const nextErrors = validateMobileForm();
    if (Object.keys(nextErrors).length > 0) {
      setMobileErrors(nextErrors);
      return;
    }
    setMobileErrors({});
    setMobileError(null);
    setChangingMobile(true);
    try {
      const updated = await apiCall(
        portalClient.POST('/api/portal/member/mobile/change', {
          body: {
            oldCode: oldCode.trim(),
            newMobile: newMobile.trim(),
            newCode: newCode.trim(),
          },
        }),
      );
      useAuthStore.getState().setMember(updated);
      queryClient.setQueryData(queryKeys.memberProfile, updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.memberProfile });
      setOldCode('');
      setNewCode('');
      setNewMobile('');
      setOldDevCode(null);
      setNewDevCode(null);
      oldCountdown.reset();
      newCountdown.reset();
      setMobileErrors({});
      toast.success('手机号换绑成功');
    } catch (error) {
      const message = getErrorMessage(error);
      setMobileError(message);
      toast.error(message);
    } finally {
      setChangingMobile(false);
    }
  };

  /* ------------------------------ 注销账户 ------------------------------ */
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelAck, setCancelAck] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!cancelOpen) setCancelAck(false);
  }, [cancelOpen]);

  const handleCancelAccount = async () => {
    if (cancelling) return;
    setCancelling(true);
    try {
      await apiCall(portalClient.POST('/api/portal/member/cancel'));
      useAuthStore.getState().logout();
      queryClient.clear();
      if (typeof window !== 'undefined') {
        window.location.replace('/');
      }
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(message);
      setCancelling(false);
      throw error;
    }
  };

  if (profileQuery.isLoading && !profile) {
    return <SecuritySkeleton />;
  }

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="账户安全"
        description="管理登录密码、绑定手机与账户注销，保障您的账号安全"
      />

      {/* 修改密码 */}
      <SectionCard
        icon="shield"
        iconClass="text-brand-600"
        iconBgClass="bg-brand-50"
        title="修改登录密码"
        description="定期更换密码可提升账户安全性；修改成功后需要使用新密码重新登录"
      >
        <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
          <FormErrorBanner message={passwordError} />

          <FormField
            label="原密码"
            error={passwordErrors.oldPassword}
            hint="如您是通过验证码自动注册、尚未设置过密码，可留空直接设置新密码"
            htmlFor="security-old-password"
          >
            <PasswordInput
              id="security-old-password"
              value={oldPassword}
              onChange={(value) => {
                setOldPassword(value);
                setPasswordErrors((prev) => ({ ...prev, oldPassword: undefined }));
                setPasswordError(null);
              }}
              placeholder="请输入当前登录密码"
              autoComplete="current-password"
              invalid={Boolean(passwordErrors.oldPassword)}
              disabled={changingPassword}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="新密码"
              required
              error={passwordErrors.newPassword}
              hint="6-32 位字符"
              htmlFor="security-new-password"
            >
              <PasswordInput
                id="security-new-password"
                value={newPassword}
                onChange={(value) => {
                  setNewPassword(value);
                  setPasswordErrors((prev) => ({
                    ...prev,
                    newPassword: undefined,
                    confirmPassword: confirmPassword && confirmPassword !== value
                      ? '两次输入的新密码不一致'
                      : undefined,
                  }));
                  setPasswordError(null);
                }}
                placeholder="请输入 6-32 位新密码"
                autoComplete="new-password"
                invalid={Boolean(passwordErrors.newPassword)}
                disabled={changingPassword}
              />
            </FormField>

            <FormField
              label="确认新密码"
              required
              error={passwordErrors.confirmPassword}
              hint="请再次输入新密码"
              htmlFor="security-confirm-password"
            >
              <PasswordInput
                id="security-confirm-password"
                value={confirmPassword}
                onChange={(value) => {
                  setConfirmPassword(value);
                  setPasswordErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  setPasswordError(null);
                }}
                placeholder="请再次输入新密码"
                autoComplete="new-password"
                invalid={Boolean(passwordErrors.confirmPassword)}
                disabled={changingPassword}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="submit"
              size="lg"
              loading={changingPassword}
              leftIcon={!changingPassword ? <Icon name="shield" size={16} /> : undefined}
            >
              确认修改密码
            </Button>
            <p className="text-xs text-ink-500">修改成功后将退出当前登录，需重新登录。</p>
          </div>
        </form>
      </SectionCard>

      {/* 换绑手机 */}
      <SectionCard
        icon="map-pin"
        iconClass="text-info-600"
        iconBgClass="bg-info-50"
        title="更换绑定手机号"
        description="需同时验证当前手机号与新手机号，换绑后新手机号将用于登录与接收通知"
      >
        {profileQuery.isError && !profile ? (
          <MemberQueryError
            title="手机号信息加载失败"
            message={getErrorMessage(profileQuery.error)}
            onRetry={() => void profileQuery.refetch()}
            retrying={profileQuery.isFetching}
            className="py-6"
          />
        ) : (
          <form onSubmit={handleMobileSubmit} noValidate className="space-y-4">
            <FormErrorBanner message={mobileError} />

            <div className="rounded-xl border border-ink-200/80 bg-ink-50/70 px-3.5 py-3">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-600">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink-800">
                  <Icon name="map-pin" size={14} className="text-ink-400" />
                  当前绑定手机号
                </span>
                <span className="font-mono text-sm font-semibold tracking-wide text-ink-900 tabular-nums">
                  {maskedMobile || '—'}
                </span>
                {profileQuery.isFetching ? (
                  <span className="text-[11px] text-ink-400">同步中…</span>
                ) : null}
              </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-ink-200/70 bg-surface p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-800">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[11px] font-bold text-white">
                    1
                  </span>
                  验证当前手机号
                </p>
                <FormField
                  label="当前手机号验证码"
                  required
                  error={mobileErrors.oldCode}
                  htmlFor="security-old-code"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      id="security-old-code"
                      size="lg"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="6 位验证码"
                      value={oldCode}
                      invalid={Boolean(mobileErrors.oldCode)}
                      disabled={changingMobile}
                      onChange={(event) => {
                        setOldCode(event.target.value.replace(/[^\d]/g, '').slice(0, 6));
                        clearMobileError('oldCode');
                      }}
                    />
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-24 shrink-0 px-1.5 text-xs sm:w-28"
                      loading={sendingOldCode}
                      disabled={
                        sendingOldCode ||
                        oldCountdown.active ||
                        changingMobile ||
                        !currentMobile ||
                        profileQuery.isFetching
                      }
                      onClick={() => void handleSendOldCode()}
                    >
                      {oldCountdown.active
                        ? `${oldCountdown.remaining}s`
                        : sendingOldCode
                          ? '发送中'
                          : '获取验证码'}
                    </Button>
                  </div>
                </FormField>
                <DevCodeHint
                  code={oldDevCode}
                  onFill={() => {
                    if (oldDevCode) {
                      setOldCode(oldDevCode);
                      clearMobileError('oldCode');
                    }
                  }}
                  label="旧号验证码"
                />
              </div>

              <div className="space-y-3 rounded-xl border border-ink-200/70 bg-surface p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-800">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[11px] font-bold text-white">
                    2
                  </span>
                  绑定新手机号
                </p>
                <FormField
                  label="新手机号"
                  required
                  error={mobileErrors.newMobile}
                  htmlFor="security-new-mobile"
                >
                  <Input
                    id="security-new-mobile"
                    size="lg"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={11}
                    placeholder="请输入新手机号"
                    value={newMobile}
                    invalid={Boolean(mobileErrors.newMobile)}
                    disabled={changingMobile}
                    onChange={(event) => {
                      setNewMobile(event.target.value.replace(/[^\d]/g, '').slice(0, 11));
                      setNewDevCode(null);
                      clearMobileError('newMobile');
                    }}
                  />
                </FormField>
                <FormField
                  label="新手机号验证码"
                  required
                  error={mobileErrors.newCode}
                  htmlFor="security-new-code"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      id="security-new-code"
                      size="lg"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="6 位验证码"
                      value={newCode}
                      invalid={Boolean(mobileErrors.newCode)}
                      disabled={changingMobile}
                      onChange={(event) => {
                        setNewCode(event.target.value.replace(/[^\d]/g, '').slice(0, 6));
                        clearMobileError('newCode');
                      }}
                    />
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-24 shrink-0 px-1.5 text-xs sm:w-28"
                      loading={sendingNewCode}
                      disabled={
                        sendingNewCode || newCountdown.active || changingMobile || !newMobile.trim()
                      }
                      onClick={() => void handleSendNewCode()}
                    >
                      {newCountdown.active
                        ? `${newCountdown.remaining}s`
                        : sendingNewCode
                          ? '发送中'
                          : '获取验证码'}
                    </Button>
                  </div>
                </FormField>
                <DevCodeHint
                  code={newDevCode}
                  onFill={() => {
                    if (newDevCode) {
                      setNewCode(newDevCode);
                      clearMobileError('newCode');
                    }
                  }}
                  label="新号验证码"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="submit"
                size="lg"
                loading={changingMobile}
                disabled={!currentMobile || profileQuery.isFetching}
                leftIcon={!changingMobile ? <Icon name="check" size={16} /> : undefined}
              >
                确认换绑手机号
              </Button>
              <p className="text-xs text-ink-500">
                换绑后请使用新手机号 + 验证码或密码登录，原手机号将无法登录。
              </p>
            </div>
          </form>
        )}
      </SectionCard>

      {/* 注销账户 */}
      <SectionCard
        icon="alert-circle"
        iconClass="text-danger-600"
        iconBgClass="bg-danger-50"
        title="注销账户"
        description="注销申请提交后进入 7 天冷静期，冷静期结束后账号将被匿名化且无法恢复"
        tone="danger"
      >
        <div className="space-y-4">
          <ul className="space-y-2 text-xs leading-5 text-ink-600 sm:text-sm">
            <li className="flex items-start gap-2">
              <Icon name="circle" size={7} className="mt-2 shrink-0 text-danger-500" />
              <span>提交注销申请后，账号将立即退出登录且无法再次登录，进入 7 天冷静期。</span>
            </li>
            <li className="flex items-start gap-2">
              <Icon name="circle" size={7} className="mt-2 shrink-0 text-danger-500" />
              <span>
                冷静期结束后系统将匿名化您的手机号并完成注销，届时账号、积分、优惠券与收藏等数据将不可恢复。
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Icon name="circle" size={7} className="mt-2 shrink-0 text-danger-500" />
              <span>为遵守法律法规，您的历史订单、售后与财务相关记录仍会依法留存。</span>
            </li>
            <li className="flex items-start gap-2">
              <Icon name="circle" size={7} className="mt-2 shrink-0 text-danger-500" />
              <span>申请前请确认已完成所有未完成订单、售后与退款处理。</span>
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-3 border-t border-danger-200/70 pt-4">
            <Button
              variant="danger"
              size="lg"
              onClick={() => setCancelOpen(true)}
              leftIcon={<Icon name="alert-circle" size={16} />}
            >
              申请注销账户
            </Button>
            <p className="text-xs text-ink-500">此操作不可撤销，请谨慎确认。</p>
          </div>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => {
          if (!cancelling) setCancelOpen(false);
        }}
        onConfirm={handleCancelAccount}
        title="确认申请注销账户？"
        description="提交后账号将立即退出并进入 7 天冷静期，冷静期结束后完成匿名化注销。"
        confirmText="确认申请注销"
        tone="danger"
        loading={cancelling}
        confirmDisabled={!cancelAck}
        cancelDisabled={cancelling}
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700">
            <p className="font-semibold">注销后将产生以下影响：</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>账号立即退出登录，冷静期内无法再次登录；</li>
              <li>7 天冷静期结束后手机号被匿名化，账号无法恢复；</li>
              <li>积分、优惠券、收藏与足迹等权益将失效；</li>
              <li>历史订单与财务数据按法律法规留存。</li>
            </ul>
          </div>
          <Checkbox
            checked={cancelAck}
            disabled={cancelling}
            onChange={(event) => setCancelAck(event.target.checked)}
            label="我已阅读并理解上述注销影响，确认申请注销账号"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}

export default SecurityView;
