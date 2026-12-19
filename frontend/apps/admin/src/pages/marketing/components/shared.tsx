import type { ReactNode } from 'react';
import Decimal from 'decimal.js';
import { Button, Card, Icon, Tag, cn, type SelectOption } from '@sylvie/ui';
import {
  formatDateTime,
  formatMoney,
  type StatusMeta,
} from '@sylvie/shared';

/* -------------------------------------------------------------------------- */
/*                                  状态映射                                   */
/* -------------------------------------------------------------------------- */

/** 优惠券状态（mkt_coupon.status）：0 停用；1 启用；2 已作废 */
export const COUPON_STATUS: Record<number, StatusMeta> = {
  0: { label: '停用', tone: 'neutral', color: '#78716c' },
  1: { label: '启用', tone: 'success', color: '#059669' },
  2: { label: '已作废', tone: 'danger', color: '#dc2626' },
};

/** 优惠券记录状态（mkt_coupon_record.status）：0 未使用；1 已使用；2 已过期；3 已作废 */
export const COUPON_RECORD_STATUS: Record<number, StatusMeta> = {
  0: { label: '未使用', tone: 'info', color: '#2563eb' },
  1: { label: '已使用', tone: 'success', color: '#059669' },
  2: { label: '已过期', tone: 'neutral', color: '#78716c' },
  3: { label: '已作废', tone: 'danger', color: '#dc2626' },
};

/** 优惠券领取来源：0 公开领取；1 定向发放；2 新人赠送 */
export const RECEIVE_SOURCE: Record<number, StatusMeta> = {
  0: { label: '公开领取', tone: 'neutral', color: '#78716c' },
  1: { label: '定向发放', tone: 'brand', color: '#ea4a12' },
  2: { label: '新人赠送', tone: 'info', color: '#2563eb' },
};

/** 活动状态（mkt_activity.status）：0 草稿；1 启用；2 停用；3 已结束 */
export const ACTIVITY_STATUS: Record<number, StatusMeta> = {
  0: { label: '草稿', tone: 'neutral', color: '#78716c' },
  1: { label: '启用', tone: 'success', color: '#059669' },
  2: { label: '停用', tone: 'warning', color: '#d97706' },
  3: { label: '已结束', tone: 'neutral', color: '#57534e' },
};

/* -------------------------------------------------------------------------- */
/*                                  筛选选项                                   */
/* -------------------------------------------------------------------------- */

export const COUPON_STATUS_FILTER_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  { label: '启用', value: '1' },
  { label: '停用', value: '0' },
  { label: '已作废', value: '2' },
];

export const COUPON_RECORD_STATUS_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  { label: '未使用', value: '0' },
  { label: '已使用', value: '1' },
  { label: '已过期', value: '2' },
  { label: '已作废', value: '3' },
];

export const COUPON_TYPE_FORM_OPTIONS: SelectOption[] = [
  { label: '满减券', value: '0' },
  { label: '折扣券', value: '1' },
  { label: '新人券', value: '2' },
];

export const COUPON_SCOPE_FORM_OPTIONS: SelectOption[] = [
  { label: '全场通用', value: '0' },
  { label: '指定类目', value: '1' },
  { label: '指定商品', value: '2' },
];

export const COUPON_VALID_TYPE_OPTIONS: SelectOption[] = [
  { label: '固定时间', value: '0' },
  { label: '领取后 N 天', value: '1' },
];

export const ENABLE_STATUS_FORM_OPTIONS: SelectOption[] = [
  { label: '停用', value: '0' },
  { label: '启用', value: '1' },
];

export const ACTIVITY_TYPE_FILTER_OPTIONS: SelectOption[] = [
  { label: '全部类型', value: '' },
  { label: '限时折扣', value: '0' },
  { label: '满减', value: '1' },
  { label: '满赠', value: '2' },
  { label: '秒杀', value: '3' },
  { label: '新人专享', value: '4' },
];

export const ACTIVITY_STATUS_FILTER_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  { label: '草稿', value: '0' },
  { label: '启用', value: '1' },
  { label: '停用', value: '2' },
  { label: '已结束', value: '3' },
];

export const ACTIVITY_TYPE_FORM_OPTIONS: SelectOption[] = [
  { label: '限时折扣', value: '0' },
  { label: '满减', value: '1' },
  { label: '满赠', value: '2' },
  { label: '秒杀', value: '3' },
  { label: '新人专享', value: '4' },
];

export const ACTIVITY_STATUS_FORM_OPTIONS: SelectOption[] = [
  { label: '草稿', value: '0' },
  { label: '启用', value: '1' },
];

export const ACTIVITY_SCOPE_OPTIONS: SelectOption[] = [
  { label: '全场', value: '0' },
  { label: '指定类目', value: '1' },
  { label: '指定商品', value: '2' },
];

/* -------------------------------------------------------------------------- */
/*                                  时间工具                                   */
/* -------------------------------------------------------------------------- */

const SHANGHAI_TIME_ZONE = 'Asia/Shanghai';

function shanghaiParts(date: Date): Record<string, string> {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: SHANGHAI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return map;
}

/** ISO 时间 → `YYYY-MM-DDTHH:mm`（Asia/Shanghai），用于 datetime-local 输入框。 */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const p = shanghaiParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** `YYYY-MM-DDTHH:mm` → ISO-8601 带 +08:00 偏移；空值或非法格式返回 null。 */
export function localInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const seconds = match[6] ?? '00';
  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${seconds}+08:00`;
  const probe = new Date(iso);
  return Number.isNaN(probe.getTime()) ? null : iso;
}

/** 当前 Asia/Shanghai 日期 `YYYY-MM-DD`。 */
export function shanghaiDateString(date: Date = new Date()): string {
  const p = shanghaiParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** 在 `YYYY-MM-DD` 上加减天数（纯日期运算，不受本地时区影响）。 */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const base = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, '0')}-${String(
    base.getUTCDate(),
  ).padStart(2, '0')}`;
}

/* -------------------------------------------------------------------------- */
/*                                  数值工具                                   */
/* -------------------------------------------------------------------------- */

export function decimalOrZero(raw: string | null | undefined): Decimal {
  if (!raw) return new Decimal(0);
  try {
    const value = new Decimal(raw.trim());
    return value.isFinite() ? value : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

export function isPositiveDecimal(raw: string | null | undefined): boolean {
  return decimalOrZero(raw).gt(0);
}

const MONEY_PATTERN = /^\d+(?:\.\d{1,2})?$/;

/** 校验并归一化金额输入为两位小数字符串；非法返回 null。 */
export function normalizeMoneyInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!MONEY_PATTERN.test(trimmed)) return null;
  const value = decimalOrZero(trimmed);
  return value.toFixed(2);
}

/** 可选金额：空串视为 0；非法返回 null。 */
export function normalizeOptionalMoneyInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '0.00';
  return normalizeMoneyInput(trimmed);
}

/** 校验并解析非负整数输入；非法返回 null。 */
export function normalizeNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

/** 可选非负整数：空串视为 0；非法返回 null。 */
export function normalizeOptionalNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  return normalizeNonNegativeInt(trimmed);
}

/** 折扣率（如 0.850000）→ 折数展示文本（如 8.5）。 */
export function discountRateToZhe(rate: string | null | undefined): string {
  const value = decimalOrZero(rate || '1');
  return value.times(10).toDecimalPlaces(2).toFixed(2).replace(/\.?0+$/, '') || '0';
}

/** 折数输入（如 8.5 折）→ 折扣率（0 < rate < 1，6 位小数）；非法返回 null。 */
export function zheToDiscountRate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!MONEY_PATTERN.test(trimmed)) return null;
  const rate = decimalOrZero(trimmed).div(10);
  if (!rate.gt(0) || rate.gte(1)) return null;
  return rate.toFixed(6);
}

/** 为图表/排序把金额字符串安全转为数字（仅用于展示层，非金额计算）。 */
export function moneyToNumber(raw: string | null | undefined): number {
  const value = decimalOrZero(raw);
  const num = value.toNumber();
  return Number.isFinite(num) ? num : 0;
}

/** 结合券类型展示面额/折扣。 */
export function formatCouponBenefit(
  type: number,
  amount: string,
  discountRate: string,
  maxDiscountAmount: string,
): ReactNode {
  if (type === 1) {
    const capped = isPositiveDecimal(maxDiscountAmount);
    return (
      <span className="inline-flex flex-col gap-0.5">
        <span className="font-semibold text-ink-900">{discountRateToZhe(discountRate)} 折</span>
        <span className="text-[11px] leading-4 text-ink-400">
          {capped ? `最高减 ${formatMoney(maxDiscountAmount)}` : '无封顶'}
        </span>
      </span>
    );
  }
  return <span className="font-semibold text-ink-900">{formatMoney(amount)}</span>;
}

/* -------------------------------------------------------------------------- */
/*                                 通用 UI 组件                                */
/* -------------------------------------------------------------------------- */

export function MetaTag({ meta, className }: { meta: StatusMeta; className?: string }) {
  return (
    <Tag tone={meta.tone} variant="soft" size="sm" className={className}>
      {meta.label}
    </Tag>
  );
}

/** 页面级查询失败态（带骨架式卡片与重试按钮）。 */
export function QueryErrorCard({
  title = '数据加载失败',
  message,
  code,
  onRetry,
  retrying = false,
}: {
  title?: string;
  message: string;
  code?: number;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">{title}</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <Button
          className="mt-5"
          leftIcon={<Icon name="refresh" size={15} />}
          loading={retrying}
          onClick={onRetry}
        >
          重试
        </Button>
      </div>
    </Card>
  );
}

/** 已有数据时的刷新失败提示条。 */
export function RefreshErrorBanner({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon name="alert-circle" size={16} className="shrink-0" />
        <span className="break-words">刷新失败：{message}</span>
      </span>
      <Button variant="outline" size="sm" loading={retrying} onClick={onRetry}>
        重试
      </Button>
    </div>
  );
}

/** 表单内错误条（用于接口错误 / 校验汇总）。 */
export function FormErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700"
    >
      <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
      <span className="break-words">{message}</span>
    </div>
  );
}

/** 大表单分组容器。 */
export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-ink-200/80 bg-ink-50/50 p-4',
        className,
      )}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-ink-900">{title}</h3>
        {description ? <p className="text-xs leading-4 text-ink-500">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** 起止时间两行展示。 */
export function TimeRangeText({
  startAt,
  endAt,
  emptyText = '长期有效',
}: {
  startAt?: string | null;
  endAt?: string | null;
  emptyText?: string;
}) {
  if (!startAt && !endAt) {
    return <span className="text-xs text-ink-400">{emptyText}</span>;
  }
  return (
    <span className="flex flex-col gap-0.5 text-xs leading-5 whitespace-nowrap text-ink-600">
      <span>{startAt ? formatDateTime(startAt) : '立即生效'}</span>
      <span className="text-ink-400">至 {endAt ? formatDateTime(endAt) : '长期'}</span>
    </span>
  );
}
