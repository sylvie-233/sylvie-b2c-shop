import { ensureLogin, fetchProfile, sendSmsCode } from '../../../services/auth';
import {
  ApiError,
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import {
  clearSession,
  isLoggedIn,
  updateMember,
} from '../../../services/session';
import type { MemberProfileDto } from '../../../types/api';
import { maskMobile } from '../../../utils/format';
import { ROUTES } from '../../../utils/navigate';

const MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const CODE_PATTERN = /^\d{6}$/;

let loginPrompted = false;
let oldTimer: ReturnType<typeof setInterval> | null = null;
let newTimer: ReturnType<typeof setInterval> | null = null;

function clearTimers(): void {
  if (oldTimer) {
    clearInterval(oldTimer);
    oldTimer = null;
  }
  if (newTimer) {
    clearInterval(newTimer);
    newTimer = null;
  }
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    mobile: '',
    maskedMobile: '',
    nickname: '',
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    pwdError: '',
    pwdSubmitting: false,
    newMobile: '',
    oldCode: '',
    newCode: '',
    oldCountdown: 0,
    newCountdown: 0,
    sendingOld: false,
    sendingNew: false,
    mobileError: '',
    mobileSubmitting: false,
    cancelSubmitting: false,
  },

  onLoad() {
    loginPrompted = false;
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
    if (this.data.needLogin) this.setData({ needLogin: false });
    void this.loadProfile();
  },

  onHide() {
    clearTimers();
    this.setData({ oldCountdown: 0, newCountdown: 0 });
  },

  onUnload() {
    clearTimers();
  },

  async loadProfile() {
    if (!this.data.mobile) this.setData({ loading: true, error: '' });
    try {
      const profile = await fetchProfile();
      this.setData({
        mobile: profile.mobile || '',
        maskedMobile: profile.maskedMobile || maskMobile(profile.mobile),
        nickname: profile.nickname || '',
        loading: false,
        error: '',
      });
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  onRetry() {
    void this.loadProfile();
  },

  onGoLogin() {
    ensureLogin();
  },

  // ---------- 修改密码 ----------
  onOldPasswordInput(e: WechatMiniprogram.Input) {
    this.setData({ oldPassword: e.detail.value ?? '', pwdError: '' });
  },

  onNewPasswordInput(e: WechatMiniprogram.Input) {
    this.setData({ newPassword: e.detail.value ?? '', pwdError: '' });
  },

  onConfirmPasswordInput(e: WechatMiniprogram.Input) {
    this.setData({ confirmPassword: e.detail.value ?? '', pwdError: '' });
  },

  async onChangePassword() {
    if (this.data.pwdSubmitting) return;
    const oldPassword = String(this.data.oldPassword ?? '');
    const newPassword = String(this.data.newPassword ?? '');
    const confirmPassword = String(this.data.confirmPassword ?? '');
    if (newPassword.length < 6 || newPassword.length > 32) {
      this.setData({ pwdError: '新密码长度需为 6-32 位' });
      return;
    }
    if (newPassword !== confirmPassword) {
      this.setData({ pwdError: '两次输入的新密码不一致' });
      return;
    }
    if (oldPassword && oldPassword === newPassword) {
      this.setData({ pwdError: '新密码不能与原密码相同' });
      return;
    }
    this.setData({ pwdSubmitting: true, pwdError: '' });
    try {
      const payload: { oldPassword?: string; newPassword: string } = { newPassword };
      if (oldPassword) payload.oldPassword = oldPassword;
      await request<null>('/api/portal/member/password', { method: 'PUT', data: payload });
      this.setData({
        pwdSubmitting: false,
        oldPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      clearSession();
      showSuccess('密码已修改，请重新登录');
      setTimeout(() => {
        wx.redirectTo({ url: ROUTES.login });
      }, 600);
    } catch (error) {
      this.setData({ pwdSubmitting: false, pwdError: getErrorMessage(error) });
      showError(error);
    }
  },

  // ---------- 换绑手机 ----------
  onNewMobileInput(e: WechatMiniprogram.Input) {
    this.setData({
      newMobile: (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 11),
      mobileError: '',
    });
  },

  onOldCodeInput(e: WechatMiniprogram.Input) {
    this.setData({
      oldCode: (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 6),
      mobileError: '',
    });
  },

  onNewCodeInput(e: WechatMiniprogram.Input) {
    this.setData({
      newCode: (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 6),
      mobileError: '',
    });
  },

  startOldCountdown(seconds: number) {
    if (oldTimer) clearInterval(oldTimer);
    let remaining = seconds;
    this.setData({ oldCountdown: remaining });
    oldTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (oldTimer) clearInterval(oldTimer);
        oldTimer = null;
        this.setData({ oldCountdown: 0 });
      } else {
        this.setData({ oldCountdown: remaining });
      }
    }, 1000);
  },

  startNewCountdown(seconds: number) {
    if (newTimer) clearInterval(newTimer);
    let remaining = seconds;
    this.setData({ newCountdown: remaining });
    newTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (newTimer) clearInterval(newTimer);
        newTimer = null;
        this.setData({ newCountdown: 0 });
      } else {
        this.setData({ newCountdown: remaining });
      }
    }, 1000);
  },

  async onSendOldCode() {
    if (this.data.sendingOld || this.data.oldCountdown > 0) return;
    if (!this.data.mobile) {
      this.setData({ mobileError: '当前手机号不可用' });
      return;
    }
    this.setData({ sendingOld: true, mobileError: '' });
    try {
      await sendSmsCode(this.data.mobile, 'bind');
      this.startOldCountdown(60);
      showToast('验证码已发送');
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ mobileError: message });
      showError(error);
      if (error instanceof ApiError && /60\s*秒|频繁/.test(error.message)) {
        this.startOldCountdown(60);
      }
    } finally {
      this.setData({ sendingOld: false });
    }
  },

  async onSendNewCode() {
    if (this.data.sendingNew || this.data.newCountdown > 0) return;
    const newMobile = String(this.data.newMobile ?? '').trim();
    if (!MOBILE_PATTERN.test(newMobile)) {
      this.setData({ mobileError: '请输入正确的新手机号' });
      return;
    }
    if (newMobile === this.data.mobile) {
      this.setData({ mobileError: '新手机号不能与当前手机号相同' });
      return;
    }
    this.setData({ sendingNew: true, mobileError: '' });
    try {
      await sendSmsCode(newMobile, 'bind');
      this.startNewCountdown(60);
      showToast('验证码已发送');
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ mobileError: message });
      showError(error);
      if (error instanceof ApiError && /60\s*秒|频繁/.test(error.message)) {
        this.startNewCountdown(60);
      }
    } finally {
      this.setData({ sendingNew: false });
    }
  },

  async onChangeMobile() {
    if (this.data.mobileSubmitting) return;
    const newMobile = String(this.data.newMobile ?? '').trim();
    const oldCode = String(this.data.oldCode ?? '').trim();
    const newCode = String(this.data.newCode ?? '').trim();
    if (!MOBILE_PATTERN.test(newMobile)) {
      this.setData({ mobileError: '请输入正确的新手机号' });
      return;
    }
    if (newMobile === this.data.mobile) {
      this.setData({ mobileError: '新手机号不能与当前手机号相同' });
      return;
    }
    if (!CODE_PATTERN.test(oldCode)) {
      this.setData({ mobileError: '请输入当前手机号的 6 位验证码' });
      return;
    }
    if (!CODE_PATTERN.test(newCode)) {
      this.setData({ mobileError: '请输入新手机号的 6 位验证码' });
      return;
    }
    this.setData({ mobileSubmitting: true, mobileError: '' });
    try {
      const profile = await request<MemberProfileDto>('/api/portal/member/mobile/change', {
        method: 'POST',
        data: { oldCode, newMobile, newCode },
      });
      updateMember(profile);
      clearTimers();
      this.setData({
        mobileSubmitting: false,
        mobile: profile.mobile || newMobile,
        maskedMobile: profile.maskedMobile || maskMobile(newMobile),
        newMobile: '',
        oldCode: '',
        newCode: '',
        oldCountdown: 0,
        newCountdown: 0,
      });
      showSuccess('手机号已更换');
    } catch (error) {
      this.setData({ mobileSubmitting: false, mobileError: getErrorMessage(error) });
      showError(error);
    }
  },

  // ---------- 注销账号 ----------
  async onCancelAccount() {
    if (this.data.cancelSubmitting) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '申请注销账号',
        content: '注销申请提交后进入 7 天冷静期，到期后账号将被匿名化，订单与财务数据依法保留。',
        confirmText: '申请注销',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ cancelSubmitting: true });
    try {
      await request<null>('/api/portal/member/cancel', { method: 'POST' });
      this.setData({ cancelSubmitting: false });
      clearSession();
      showSuccess('注销申请已提交');
      setTimeout(() => {
        wx.switchTab({ url: ROUTES.home });
      }, 600);
    } catch (error) {
      this.setData({ cancelSubmitting: false });
      showError(error);
    }
  },
});
