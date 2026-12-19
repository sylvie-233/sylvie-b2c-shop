'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { apiCall } from '@sylvie/api-client';
import { formatDateTime, maskMobile } from '@sylvie/shared';
import {
  Button,
  FormField,
  Icon,
  ImageUpload,
  Input,
  Radio,
  Skeleton,
  useToast,
} from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { MemberProfileDto } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import {
  PORTAL_IMAGE_ACCEPT,
  PORTAL_IMAGE_MAX_SIZE_MB,
  uploadPortalImage,
} from '@/lib/upload';
import { useAuthStore } from '@/stores/auth';
import { FormErrorBanner, MemberPageHeader, MemberQueryError } from './ui';

const GENDER_OPTIONS = [
  { value: 0, label: '保密' },
  { value: 1, label: '男' },
  { value: 2, label: '女' },
] as const;

interface ProfileFormErrors {
  nickname?: string;
  avatarUrl?: string;
}

function ProfileSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6">
        <div className="space-y-6">
          <div className="flex flex-wrap items-start gap-4">
            <Skeleton className="h-24 w-24" radius="xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-56" />
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-11 w-full" radius="xl" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-5 w-48" />
          </div>
          <Skeleton className="h-11 w-32" radius="xl" />
        </div>
      </div>
    </div>
  );
}

function ProfileForm({ profile }: { profile: MemberProfileDto }) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [nickname, setNickname] = useState(profile.nickname ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? '');
  const [gender, setGender] = useState<number>(profile.gender ?? 0);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: (payload: { nickname: string; avatarUrl: string; gender: number }) =>
      apiCall(
        portalClient.PUT('/api/portal/member/profile', {
          body: payload,
        }),
      ),
    onSuccess: (updated) => {
      useAuthStore.getState().setMember(updated);
      queryClient.setQueryData(queryKeys.memberProfile, updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.memberProfile });
      setNickname(updated.nickname ?? '');
      setAvatarUrl(updated.avatarUrl ?? '');
      setGender(updated.gender ?? 0);
      setErrors({});
      setFormError(null);
      toast.success('个人资料已保存');
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
    },
  });

  const baseline = useMemo(
    () => ({
      nickname: profile.nickname ?? '',
      avatarUrl: profile.avatarUrl ?? '',
      gender: profile.gender ?? 0,
    }),
    [profile],
  );

  const dirty =
    nickname.trim() !== baseline.nickname.trim() ||
    avatarUrl.trim() !== baseline.avatarUrl.trim() ||
    gender !== baseline.gender;

  const validate = (): ProfileFormErrors => {
    const next: ProfileFormErrors = {};
    const text = nickname.trim();
    if (!text) {
      next.nickname = '请输入昵称';
    } else if (text.length < 2 || text.length > 20) {
      next.nickname = '昵称长度需为 2-20 个字符';
    }
    if (avatarUrl.trim().length > 512) {
      next.avatarUrl = '头像地址长度不能超过 512 个字符';
    }
    return next;
  };

  const handleReset = () => {
    setNickname(baseline.nickname);
    setAvatarUrl(baseline.avatarUrl);
    setGender(baseline.gender);
    setErrors({});
    setFormError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (updateMutation.isPending) return;
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setFormError(null);
    updateMutation.mutate({
      nickname: nickname.trim(),
      avatarUrl: avatarUrl.trim(),
      gender,
    });
  };

  const maskedMobile = profile.maskedMobile || maskMobile(profile.mobile);

  return (
    <>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="space-y-5">
          <FormErrorBanner message={formError} />

          <FormField label="头像" error={errors.avatarUrl}>
            <ImageUpload
              value={avatarUrl ? [avatarUrl] : []}
              onChange={(urls) => {
                setAvatarUrl(urls[0] ?? '');
                setErrors((prev) => ({ ...prev, avatarUrl: undefined }));
                setFormError(null);
              }}
              upload={(file) => uploadPortalImage(file, 'avatar')}
              max={1}
              multiple={false}
              accept={PORTAL_IMAGE_ACCEPT}
              maxSizeMB={PORTAL_IMAGE_MAX_SIZE_MB}
              disabled={updateMutation.isPending}
              uploadText="上传头像"
              onError={(error) => toast.error(getErrorMessage(error))}
              tip="支持 JPG / PNG / WebP / GIF，单张不超过 5MB，建议使用 1:1 正方形图片；更换头像时请先点击头像右上角删除旧图，再上传新图，最后点击「保存修改」生效。"
            />
          </FormField>

          <FormField
            label="昵称"
            required
            error={errors.nickname}
            hint="2-20 个字符，将展示在评价、订单与会员中心"
            htmlFor="profile-nickname"
          >
            <Input
              id="profile-nickname"
              size="lg"
              type="text"
              autoComplete="nickname"
              maxLength={20}
              placeholder="请输入昵称"
              value={nickname}
              invalid={Boolean(errors.nickname)}
              disabled={updateMutation.isPending}
              onChange={(event) => {
                setNickname(event.target.value);
                setErrors((prev) => ({ ...prev, nickname: undefined }));
                setFormError(null);
              }}
            />
          </FormField>

          <FormField label="性别">
            <div className="flex flex-wrap items-center gap-x-7 gap-y-2.5 pt-1">
              {GENDER_OPTIONS.map((option) => (
                <Radio
                  key={option.value}
                  name="profile-gender"
                  value={option.value}
                  label={option.label}
                  checked={gender === option.value}
                  disabled={updateMutation.isPending}
                  onChange={() => {
                    setGender(option.value);
                    setFormError(null);
                  }}
                />
              ))}
            </div>
          </FormField>

          <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 pt-5">
            <Button
              type="submit"
              size="lg"
              loading={updateMutation.isPending}
              disabled={!dirty}
              leftIcon={!updateMutation.isPending ? <Icon name="check" size={16} /> : undefined}
            >
              保存修改
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={!dirty || updateMutation.isPending}
              onClick={handleReset}
            >
              重置
            </Button>
            {dirty ? (
              <span className="text-xs text-warning-600">有尚未保存的修改</span>
            ) : null}
          </div>
        </div>
      </form>

      {/* 账户信息（只读） */}
      <section className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-ink-900">账户信息</h2>
        <p className="mt-1 text-xs text-ink-500">以下信息用于登录与安全校验</p>

        <dl className="mt-4 divide-y divide-ink-100 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-ink-500">绑定手机</dt>
            <dd className="flex items-center gap-3">
              <span className="font-medium tracking-wide text-ink-900 tabular-nums">
                {maskedMobile || '—'}
              </span>
              <Link
                href="/member/security"
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                更换绑定
                <Icon name="chevron-right" size={13} />
              </Link>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-ink-500">会员等级</dt>
            <dd className="font-medium text-ink-900">Lv.{profile.level ?? 1} 会员</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-ink-500">当前积分</dt>
            <dd>
              <Link
                href="/member/points"
                className="font-medium text-brand-600 hover:text-brand-700"
              >
                {(profile.pointsBalance ?? 0).toLocaleString('zh-CN')} 积分
              </Link>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-ink-500">注册时间</dt>
            <dd className="font-medium text-ink-900">
              {profile.createdAt ? formatDateTime(profile.createdAt) : '—'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-ink-500">账户安全</dt>
            <dd>
              <Link
                href="/member/security"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                修改密码 / 注销账户
                <Icon name="arrow-right" size={13} />
              </Link>
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}

export function ProfileView() {
  const profileQuery = useQuery({
    queryKey: queryKeys.memberProfile,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/profile')),
  });

  if (profileQuery.isLoading && !profileQuery.data) {
    return <ProfileSkeleton />;
  }

  if (profileQuery.isError && !profileQuery.data) {
    return (
      <div className="space-y-5">
        <MemberPageHeader title="个人资料" description="修改昵称、头像与性别等基础信息" />
        <MemberQueryError
          title="个人资料加载失败"
          message={getErrorMessage(profileQuery.error)}
          onRetry={() => void profileQuery.refetch()}
          retrying={profileQuery.isFetching}
        />
      </div>
    );
  }

  const profile = profileQuery.data;

  if (!profile) {
    return (
      <div className="space-y-5">
        <MemberPageHeader title="个人资料" description="修改昵称、头像与性别等基础信息" />
        <MemberQueryError
          title="个人资料加载失败"
          message="暂时无法获取您的会员资料，请稍后重试。"
          onRetry={() => void profileQuery.refetch()}
          retrying={profileQuery.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="个人资料"
        description="完善头像、昵称与性别信息，让账户更有个性"
      />
      <ProfileForm profile={profile} />
    </div>
  );
}

export default ProfileView;
