import { ensureLogin, fetchProfile } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn, updateMember } from '../../../services/session';
import { chooseImages, uploadPortalImage } from '../../../services/upload';
import type { MemberProfileDto } from '../../../types/api';
import { maskMobile } from '../../../utils/format';
import { navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface ProfileView {
  id: number;
  nickname: string;
  avatarUrl: string;
  avatarDisplay: string;
  initial: string;
  gender: number;
  maskedMobile: string;
}

const GENDER_OPTIONS = [
  { value: 0, label: '保密' },
  { value: 1, label: '男' },
  { value: 2, label: '女' },
];

let loginPrompted = false;

function buildView(profile: MemberProfileDto): ProfileView {
  const nickname = profile.nickname?.trim() || profile.maskedMobile || '会员';
  return {
    id: profile.id,
    nickname,
    avatarUrl: profile.avatarUrl || '',
    avatarDisplay: resolveMediaUrl(profile.avatarUrl),
    initial: Array.from(nickname)[0]?.toUpperCase() ?? '会',
    gender: profile.gender ?? 0,
    maskedMobile: profile.maskedMobile || maskMobile(profile.mobile),
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    saving: false,
    uploadingAvatar: false,
    view: null as ProfileView | null,
    nickname: '',
    gender: 0,
    avatarUrl: '',
    avatarPreview: '',
    genderOptions: GENDER_OPTIONS,
    dirty: false,
    nicknameError: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    loginPrompted = false;
    if (isLoggedIn()) {
      void this.loadProfile(true);
    } else if (options?.from !== 'login') {
      this.setData({ needLogin: true, loading: false });
    }
  },

  onShow() {
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (this.data.needLogin) {
      this.setData({ needLogin: false, loading: true });
      void this.loadProfile(true);
    }
  },

  async loadProfile(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const profile = await fetchProfile();
      const view = buildView(profile);
      this.setData({
        view,
        nickname: view.nickname,
        gender: view.gender,
        avatarUrl: view.avatarUrl,
        avatarPreview: view.avatarDisplay,
        dirty: false,
        nicknameError: '',
        loading: false,
        error: '',
      });
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  onRetry() {
    void this.loadProfile(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  markDirty(next: { nickname?: string; gender?: number; avatarUrl?: string }) {
    const nickname = next.nickname ?? String(this.data.nickname ?? '');
    const gender = next.gender ?? Number(this.data.gender);
    const avatarUrl = next.avatarUrl ?? String(this.data.avatarUrl ?? '');
    const view = this.data.view as ProfileView | null;
    const dirty = Boolean(
      view &&
        (nickname.trim() !== view.nickname.trim() ||
          gender !== view.gender ||
          avatarUrl !== view.avatarUrl),
    );
    this.setData({ nickname, gender, avatarUrl, avatarPreview: resolveMediaUrl(avatarUrl), dirty });
  },

  onNicknameInput(e: WechatMiniprogram.Input) {
    const nickname = e.detail.value ?? '';
    this.markDirty({ nickname });
    if (this.data.nicknameError) this.setData({ nicknameError: '' });
  },

  onGenderTap(e: WechatMiniprogram.TouchEvent) {
    const gender = Number(e.currentTarget.dataset.value ?? 0);
    this.markDirty({ gender });
  },

  async onAvatarTap() {
    if (this.data.uploadingAvatar || this.data.saving) return;
    let paths: string[];
    try {
      paths = await chooseImages(1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '选择图片失败');
      return;
    }
    if (!paths.length) return;
    this.setData({ uploadingAvatar: true });
    try {
      const url = await uploadPortalImage(paths[0] as string, 'avatar');
      this.markDirty({ avatarUrl: url });
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ uploadingAvatar: false });
    }
  },

  onReset() {
    const view = this.data.view as ProfileView | null;
    if (!view) return;
    this.setData({
      nickname: view.nickname,
      gender: view.gender,
      avatarUrl: view.avatarUrl,
      avatarPreview: view.avatarDisplay,
      dirty: false,
      nicknameError: '',
    });
  },

  async onSave() {
    if (this.data.saving) return;
    const nickname = String(this.data.nickname ?? '').trim();
    if (nickname.length < 2 || nickname.length > 20) {
      this.setData({ nicknameError: '昵称长度需为 2-20 个字符' });
      return;
    }
    const avatarUrl = String(this.data.avatarUrl ?? '').trim();
    if (avatarUrl.length > 512) {
      showToast('头像地址过长');
      return;
    }
    this.setData({ saving: true, nicknameError: '' });
    try {
      const updated = await request<MemberProfileDto>('/api/portal/member/profile', {
        method: 'PUT',
        data: { nickname, gender: Number(this.data.gender), avatarUrl },
      });
      updateMember(updated);
      const view = buildView(updated);
      this.setData({
        view,
        nickname: view.nickname,
        gender: view.gender,
        avatarUrl: view.avatarUrl,
        avatarPreview: view.avatarDisplay,
        dirty: false,
        saving: false,
      });
      showSuccess('保存成功');
    } catch (error) {
      this.setData({ saving: false });
      showError(error);
    }
  },

  onGoSecurity() {
    navigateTo(ROUTES.security);
  },
});
