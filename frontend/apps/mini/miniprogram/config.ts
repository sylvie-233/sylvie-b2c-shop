/**
 * 小程序运行配置。
 *
 * - develop / trial 默认直连本机后端（需在微信开发者工具中勾选“不校验合法域名”）；
 * - release 使用已备案且配置在小程序后台 request 合法域名中的 HTTPS 地址；
 * - 支持通过本地存储 `sylvie_api_base` 临时覆盖，便于真机预览指向测试环境。
 */
export type MiniEnvVersion = 'develop' | 'trial' | 'release';

const API_BASE_BY_ENV: Record<MiniEnvVersion, string> = {
  develop: 'http://127.0.0.1:8081',
  trial: 'http://127.0.0.1:8081',
  release: 'https://api.sylvie.shop',
};

function resolveEnvVersion(): MiniEnvVersion {
  try {
    const info = wx.getAccountInfoSync();
    const version = info?.miniProgram?.envVersion;
    if (version === 'release' || version === 'trial' || version === 'develop') {
      return version;
    }
  } catch {
    // 开发者工具或旧基础库异常时回退到开发环境
  }
  return 'develop';
}

function normalizeBase(raw: string): string {
  return (raw || '').trim().replace(/\/+$/, '');
}

function resolveApiBase(): string {
  try {
    const override = wx.getStorageSync('sylvie_api_base');
    if (typeof override === 'string' && /^https?:\/\//i.test(override.trim())) {
      return normalizeBase(override);
    }
  } catch {
    // 忽略存储读取异常
  }
  return normalizeBase(API_BASE_BY_ENV[resolveEnvVersion()]);
}

export const APP_CONFIG = {
  appName: 'Sylvie 商城',
  apiBaseUrl: resolveApiBase(),
  requestTimeoutMs: 15000,
  /** 游客购物车本地最多保存条目数 */
  guestCartMaxItems: 50,
  guestCartMaxQuantity: 99,
  /** 包邮门槛兜底值（服务端会返回实际配置） */
  defaultFreeShippingThreshold: '99.00',
};

export function getApiBaseUrl(): string {
  return APP_CONFIG.apiBaseUrl;
}
