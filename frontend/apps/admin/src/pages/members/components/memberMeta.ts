import type { StatusMeta, Tone } from '@sylvie/shared';

/** 会员状态：0 正常；1 禁用/黑名单 */
export const MEMBER_STATUS: Record<number, StatusMeta> = {
  0: { label: '正常', tone: 'success', color: '#059669' },
  1: { label: '禁用/黑名单', tone: 'danger', color: '#dc2626' },
};

export const MEMBER_STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '正常' },
  { value: '1', label: '禁用/黑名单' },
];

/** 注册来源：0 PC；1 H5；2 小程序 */
export const REGISTER_SOURCE_LABELS: Record<number, string> = {
  0: 'PC 端',
  1: 'H5 端',
  2: '小程序',
};

export function getRegisterSourceLabel(source: number | null | undefined): string {
  if (source === null || source === undefined) return '—';
  return REGISTER_SOURCE_LABELS[source] ?? `来源 ${source}`;
}

/** 性别：0 未知；1 男；2 女 */
export function getGenderLabel(gender: number | null | undefined): string {
  if (gender === 1) return '男';
  if (gender === 2) return '女';
  return '未知';
}

/** 登录方式：0 密码；1 验证码 */
export function getLoginTypeLabel(loginType: number | null | undefined): string {
  if (loginType === 0) return '密码登录';
  if (loginType === 1) return '验证码登录';
  return `方式 ${loginType ?? '—'}`;
}

export interface PointLogTypeMeta {
  label: string;
  tone: Tone;
}

/** 积分流水类型：0 下单赠送；1 消费抵扣；2 退款扣回；3 后台调整；4 过期 */
export const POINT_LOG_TYPE_META: Record<number, PointLogTypeMeta> = {
  0: { label: '下单赠送', tone: 'success' },
  1: { label: '消费抵扣', tone: 'warning' },
  2: { label: '退款扣回', tone: 'info' },
  3: { label: '后台调整', tone: 'brand' },
  4: { label: '过期', tone: 'neutral' },
};

export function getPointLogTypeMeta(
  type: number | null | undefined,
  fallbackLabel?: string,
): PointLogTypeMeta {
  if (type !== null && type !== undefined && POINT_LOG_TYPE_META[type]) {
    return POINT_LOG_TYPE_META[type];
  }
  return { label: fallbackLabel || `类型 ${type ?? '—'}`, tone: 'neutral' };
}

export function formatPoints(value: number): string {
  return Number.isFinite(value) ? Math.trunc(value).toLocaleString('zh-CN') : '0';
}
