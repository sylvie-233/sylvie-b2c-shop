import {
  loginByPassword,
  loginBySms,
  registerMember,
  sendSmsCode,
} from '../../../services/auth';
import {
  ApiError,
  getErrorMessage,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import { ROUTES } from '../../../utils/navigate';

type AuthMode = 'login' | 'register';
type LoginMethod = 'sms' | 'password';

const MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const CODE_PATTERN = /^\d{6}$/;

let countdownTimer: ReturnType<typeof setInterval> | null = null;
let justLoggedIn = false;

function clearCountdown(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function validateMobile(value: string): string {
  const mobile = value.trim();
  if (!mobile) return '请输入手机号';
  if (!MOBILE_PATTERN.test(mobile)) return '请输入正确的 11 位手机号';
  return '';
}

Page({
  data: {
    mode: 'login' as AuthMode,
    method: 'sms' as LoginMethod,
    mobile: '',
    code: '',
    loginPassword: '',
    registerPassword: '',
    registerNickname: '',
    showPassword: false,
    errors: {} as Record<string, string>,
    formError: '',
    sendingCode: false,
    submitting: false,
    codeCountdown: 0,
  },

  onLoad() {
    justLoggedIn = false;
  },

  onShow() {
    if (isLoggedIn() && !justLoggedIn) {
      const pages = getCurrentPages();
      if (pages.length > 1) wx.navigateBack();
      else wx.switchTab({ url: ROUTES.mine });
    }
  },

  onUnload() {
    clearCountdown();
  },

  clearError(field: string) {
    const errors = { ...(this.data.errors as Record<string, string>) };
    if (errors[field]) {
      delete errors[field];
      this.setData({ errors });
    }
    if (this.data.formError) this.setData({ formError: '' });
  },

  onModeTap(e: WechatMiniprogram.TouchEvent) {
    if (this.data.submitting) return;
    const mode = String(e.currentTarget.dataset.mode ?? 'login') as AuthMode;
    if (mode === this.data.mode) return;
    this.setData({ mode, code: '', errors: {}, formError: '' });
  },

  onMethodTap(e: WechatMiniprogram.TouchEvent) {
    if (this.data.submitting) return;
    const method = String(e.currentTarget.dataset.method ?? 'sms') as LoginMethod;
    if (method === this.data.method) return;
    this.setData({ method, errors: {}, formError: '' });
  },

  onMobileInput(e: WechatMiniprogram.Input) {
    const mobile = (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 11);
    this.setData({ mobile });
    this.clearError('mobile');
  },

  onCodeInput(e: WechatMiniprogram.Input) {
    const code = (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 6);
    this.setData({ code });
    this.clearError('code');
  },

  onLoginPasswordInput(e: WechatMiniprogram.Input) {
    this.setData({ loginPassword: e.detail.value ?? '' });
    this.clearError('loginPassword');
  },

  onRegisterPasswordInput(e: WechatMiniprogram.Input) {
    this.setData({ registerPassword: e.detail.value ?? '' });
    this.clearError('registerPassword');
  },

  onRegisterNicknameInput(e: WechatMiniprogram.Input) {
    this.setData({ registerNickname: e.detail.value ?? '' });
    this.clearError('registerNickname');
  },

  onTogglePassword() {
    this.setData({ showPassword: !this.data.showPassword });
  },

  startCountdown(seconds: number) {
    clearCountdown();
    let remaining = seconds;
    this.setData({ codeCountdown: remaining });
    countdownTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdown();
        this.setData({ codeCountdown: 0 });
      } else {
        this.setData({ codeCountdown: remaining });
      }
    }, 1000);
  },

  async onSendCode() {
    if (this.data.sendingCode || this.data.codeCountdown > 0 || this.data.submitting) return;
    const mobileError = validateMobile(this.data.mobile);
    if (mobileError) {
      this.setData({ errors: { ...(this.data.errors as Record<string, string>), mobile: mobileError } });
      return;
    }
    this.setData({ sendingCode: true, formError: '' });
    try {
      await sendSmsCode(this.data.mobile.trim(), this.data.mode === 'register' ? 'register' : 'login');
      this.startCountdown(60);
      this.setData({ code: '' });
      this.clearError('code');
      showToast('验证码已发送');
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ formError: message });
      showError(error);
      if (error instanceof ApiError && /60\s*秒|频繁/.test(error.message)) {
        this.startCountdown(60);
      }
    } finally {
      this.setData({ sendingCode: false });
    }
  },

  validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    const mobileError = validateMobile(this.data.mobile);
    if (mobileError) errors.mobile = mobileError;

    if (this.data.mode === 'register') {
      const code = String(this.data.code ?? '').trim();
      if (!code) errors.code = '请输入短信验证码';
      else if (!CODE_PATTERN.test(code)) errors.code = '验证码为 6 位数字';
      const pwd = String(this.data.registerPassword ?? '');
      if (pwd && (pwd.length < 6 || pwd.length > 32)) {
        errors.registerPassword = '密码长度需为 6-32 位';
      }
      const nickname = String(this.data.registerNickname ?? '').trim();
      if (nickname && (nickname.length < 2 || nickname.length > 20)) {
        errors.registerNickname = '昵称长度需为 2-20 个字符';
      }
    } else if (this.data.method === 'sms') {
      const code = String(this.data.code ?? '').trim();
      if (!code) errors.code = '请输入短信验证码';
      else if (!CODE_PATTERN.test(code)) errors.code = '验证码为 6 位数字';
    } else if (!this.data.loginPassword) {
      errors.loginPassword = '请输入登录密码';
    }
    return errors;
  },

  navigateAfterLogin() {
    const app = getApp<IAppOption>();
    const redirect = app?.globalData?.pendingRedirect;
    if (redirect) {
      app.globalData.pendingRedirect = null;
      wx.redirectTo({
        url: redirect,
        fail: () => wx.switchTab({ url: ROUTES.mine }),
      });
      return;
    }
    if (app?.globalData?.pendingCheckout) {
      if (getCurrentPages().length > 1) wx.navigateBack();
      else wx.switchTab({ url: ROUTES.cart });
      return;
    }
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: ROUTES.mine });
  },

  async onSubmit() {
    if (this.data.submitting || this.data.sendingCode) return;
    const errors = this.validate();
    if (Object.keys(errors).length > 0) {
      this.setData({ errors });
      return;
    }

    this.setData({ errors: {}, formError: '', submitting: true });
    const mobile = this.data.mobile.trim();
    const code = String(this.data.code ?? '').trim();

    try {
      let result;
      if (this.data.mode === 'register') {
        const password = String(this.data.registerPassword ?? '');
        const nickname = String(this.data.registerNickname ?? '').trim();
        result = await registerMember({
          mobile,
          code,
          ...(password ? { password } : {}),
          ...(nickname ? { nickname } : {}),
        });
      } else if (this.data.method === 'sms') {
        result = await loginBySms(mobile, code);
      } else {
        result = await loginByPassword(mobile, String(this.data.loginPassword ?? ''));
      }

      justLoggedIn = true;
      this.setData({ submitting: false });
      if (result.mergedCount > 0) {
        showToast(`已合并 ${result.mergedCount} 件购物车商品`);
      } else {
        showSuccess(this.data.mode === 'register' ? '注册成功' : '登录成功');
      }
      setTimeout(() => this.navigateAfterLogin(), result.mergedCount > 0 ? 500 : 350);
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ submitting: false, formError: message });
      showError(error);
    }
  },

  onBrowse() {
    wx.switchTab({ url: ROUTES.home });
  },
});
