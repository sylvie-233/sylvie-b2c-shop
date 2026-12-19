import { APP_CONFIG } from './config';
import { syncCartBadge } from './services/cart';
import {
  clearSession,
  hydrateSession,
  setAuthExpiredHandler,
} from './services/session';
import { ROUTES } from './utils/navigate';

let handlingAuthExpired = false;

App<IAppOption>({
  globalData: {
    pendingCategoryId: null,
    cartCount: 0,
    pendingCheckout: false,
    pendingRedirect: null,
  },

  onLaunch() {
    hydrateSession();
    void syncCartBadge();

    setAuthExpiredHandler(() => {
      if (handlingAuthExpired) return;
      const pages = getCurrentPages();
      const current = pages[pages.length - 1];
      const route = current?.route ?? '';
      if (route.startsWith('pkg-member/pages/login/')) return;

      handlingAuthExpired = true;
      clearSession();
      wx.showToast({ title: '登录已失效，请重新登录', icon: 'none', duration: 1800 });
      setTimeout(() => {
        handlingAuthExpired = false;
        wx.navigateTo({
          url: ROUTES.login,
          fail: () => {
            wx.switchTab({ url: ROUTES.mine });
          },
        });
      }, 320);
    });

    try {
      wx.setInnerAudioOption?.({ obeyMuteSwitch: false });
    } catch {
      // 忽略低版本基础库差异
    }

    if (typeof wx.getUpdateManager === 'function') {
      const manager = wx.getUpdateManager();
      manager.onUpdateReady(() => {
        wx.showModal({
          title: '发现新版本',
          content: '新版本已准备好，是否立即重启更新？',
          confirmText: '立即更新',
          success: (res) => {
            if (res.confirm) manager.applyUpdate();
          },
        });
      });
    }
  },

  onError(error) {
    console.error(`[${APP_CONFIG.appName}] 运行异常:`, error);
  },
});
