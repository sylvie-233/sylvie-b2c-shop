export interface MaskMobileOptions {
  /** 保留前几位，默认 3 */
  prefix?: number;
  /** 保留后几位，默认 4 */
  suffix?: number;
  /** 掩码字符，默认 "*" */
  maskChar?: string;
}

/**
 * 手机号脱敏：138****1234。
 * 空值返回空字符串；长度不足以保留前后缀时原样返回（去掉首尾空白）。
 */
export function maskMobile(
  mobile: string | null | undefined,
  options: MaskMobileOptions = {},
): string {
  if (mobile === null || mobile === undefined) return '';
  const trimmed = String(mobile).trim();
  if (!trimmed) return '';

  const { prefix = 3, suffix = 4, maskChar = '*' } = options;
  const safePrefix = Math.max(0, Math.floor(prefix));
  const safeSuffix = Math.max(0, Math.floor(suffix));

  if (trimmed.length <= safePrefix + safeSuffix) {
    return trimmed;
  }

  const head = trimmed.slice(0, safePrefix);
  const tail = safeSuffix > 0 ? trimmed.slice(-safeSuffix) : '';
  const maskedLength = trimmed.length - safePrefix - safeSuffix;
  return `${head}${maskChar.repeat(maskedLength)}${tail}`;
}
