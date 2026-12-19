import type { ReactNode } from 'react';
import {
  Button,
  Card,
  Icon,
  Tag,
  cn,
  type IconName,
  type SelectOption,
} from '@sylvie/ui';
import { formatDateTime, type StatusMeta } from '@sylvie/shared';

/** 前台预览站点地址：优先取构建期 VITE_WEB_URL，默认本机 Web dev 端口 */
export const WEB_PREVIEW_BASE = (import.meta.env.VITE_WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');

/* -------------------------------------------------------------------------- */
/*                                  状态映射                                   */
/* -------------------------------------------------------------------------- */

/** 通用启停状态：0 停用；1 启用 */
export const ENABLE_STATUS: Record<number, StatusMeta> = {
  0: { label: '停用', tone: 'neutral', color: '#78716c' },
  1: { label: '启用', tone: 'success', color: '#059669' },
};

/** 发布状态（专题 / 帮助文章）：0 草稿；1 已发布 */
export const PUBLISH_STATUS: Record<number, StatusMeta> = {
  0: { label: '草稿', tone: 'neutral', color: '#78716c' },
  1: { label: '已发布', tone: 'success', color: '#059669' },
};

/** 首页楼层类型：0 轮播；1 导航；2 专题；3 商品；4 公告 */
export const FLOOR_TYPE: Record<number, StatusMeta> = {
  0: { label: '轮播', tone: 'brand', color: '#ea4a12' },
  1: { label: '导航', tone: 'info', color: '#2563eb' },
  2: { label: '专题', tone: 'warning', color: '#d97706' },
  3: { label: '商品', tone: 'success', color: '#059669' },
  4: { label: '公告', tone: 'neutral', color: '#78716c' },
};

/** Banner 展示位置：0 首页轮播；1 类目页；2 活动页 */
export const BANNER_POSITION: Record<number, StatusMeta> = {
  0: { label: '首页轮播', tone: 'brand', color: '#ea4a12' },
  1: { label: '类目页', tone: 'info', color: '#2563eb' },
  2: { label: '活动页', tone: 'warning', color: '#d97706' },
};

/** Banner 跳转类型：0 无；1 商品；2 类目；3 专题；4 H5 链接 */
export const BANNER_LINK_TYPE: Record<number, StatusMeta> = {
  0: { label: '无跳转', tone: 'neutral', color: '#78716c' },
  1: { label: '商品', tone: 'brand', color: '#ea4a12' },
  2: { label: '类目', tone: 'info', color: '#2563eb' },
  3: { label: '专题', tone: 'warning', color: '#d97706' },
  4: { label: 'H5 链接', tone: 'success', color: '#059669' },
};

/* -------------------------------------------------------------------------- */
/*                                  选项定义                                   */
/* -------------------------------------------------------------------------- */

export const ENABLE_STATUS_FILTER_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  { label: '启用', value: '1' },
  { label: '停用', value: '0' },
];

export const ENABLE_STATUS_FORM_OPTIONS: SelectOption[] = [
  { label: '启用', value: '1' },
  { label: '停用', value: '0' },
];

export const PUBLISH_STATUS_FILTER_OPTIONS: SelectOption[] = [
  { label: '全部状态', value: '' },
  { label: '已发布', value: '1' },
  { label: '草稿', value: '0' },
];

export const PUBLISH_STATUS_FORM_OPTIONS: SelectOption[] = [
  { label: '已发布', value: '1' },
  { label: '草稿', value: '0' },
];

export const FLOOR_TYPE_FORM_OPTIONS: SelectOption[] = [
  { label: '轮播', value: '0' },
  { label: '导航', value: '1' },
  { label: '专题', value: '2' },
  { label: '商品', value: '3' },
  { label: '公告', value: '4' },
];

export const FLOOR_TYPE_HINTS: Record<number, string> = {
  0: '轮播：配置 position（Banner 展示位置，默认 0）与 autoplay（自动播放毫秒数），或通过 image 指定单图',
  1: '导航（金刚区）：items 数组配置 title、icon、linkType、linkValue',
  2: '专题区：topicCode 指向专题编码，可附加 title、subtitle、image',
  3: '商品瀑布：productIds 指定商品 ID 列表，可配合 title、subtitle、source',
  4: '公告条：limit 控制展示条数（默认 5），可配 title',
};

export const FLOOR_CONFIG_EXAMPLES: Record<number, string> = {
  0: '{\n  "position": 0,\n  "autoplay": 5000\n}',
  1: '{\n  "items": [\n    {\n      "title": "手机数码",\n      "icon": "/media/icons/icon-phone.svg",\n      "linkType": 2,\n      "linkValue": "1"\n    },\n    {\n      "title": "电脑办公",\n      "icon": "/media/icons/icon-laptop.svg",\n      "linkType": 2,\n      "linkValue": "2"\n    }\n  ]\n}',
  2: '{\n  "title": "新品首发",\n  "subtitle": "探索最新科技好物",\n  "topicCode": "new-arrivals",\n  "image": "/media/banners/topic-new.svg"\n}',
  3: '{\n  "title": "热销榜单",\n  "subtitle": "近 30 天热销",\n  "source": "hot",\n  "productIds": [2, 5, 9, 10, 11, 14]\n}',
  4: '{\n  "title": "商城公告",\n  "limit": 5\n}',
};

export const BANNER_POSITION_FILTER_OPTIONS: SelectOption[] = [
  { label: '全部位置', value: '' },
  { label: '首页轮播', value: '0' },
  { label: '类目页', value: '1' },
  { label: '活动页', value: '2' },
];

export const BANNER_POSITION_FORM_OPTIONS: SelectOption[] = [
  { label: '首页轮播', value: '0' },
  { label: '类目页', value: '1' },
  { label: '活动页', value: '2' },
];

export const BANNER_LINK_TYPE_FORM_OPTIONS: SelectOption[] = [
  { label: '无跳转', value: '0' },
  { label: '商品', value: '1' },
  { label: '类目', value: '2' },
  { label: '专题', value: '3' },
  { label: 'H5 链接', value: '4' },
];

export const BANNER_LINK_VALUE_HINTS: Record<number, { label: string; placeholder: string }> = {
  1: { label: '商品 ID', placeholder: '如：1' },
  2: { label: '类目 ID', placeholder: '如：2' },
  3: { label: '专题编码', placeholder: '如：new-arrivals' },
  4: { label: 'H5 链接', placeholder: '如：https://example.com/activity 或 /topics/new-arrivals' },
};

export const TOPIC_CODE_PATTERN = /^[a-z0-9-]{2,32}$/;

export const TOPIC_CONFIG_TEMPLATE = `{
  "floors": [
    {
      "name": "头图",
      "type": 0,
      "sort": 1,
      "config": {
        "title": "专题标题",
        "subtitle": "专题副标题",
        "image": "/media/banners/topic-new.svg"
      }
    },
    {
      "name": "商品推荐",
      "type": 3,
      "sort": 2,
      "config": {
        "title": "精选好物",
        "subtitle": "上架 30 天内的新品",
        "source": "new",
        "productIds": [1, 3, 4]
      }
    }
  ]
}`;

/* -------------------------------------------------------------------------- */
/*                                  时间工具                                   */
/* -------------------------------------------------------------------------- */

const SHANGHAI_TIME_ZONE = 'Asia/Shanghai';

/** ISO 时间 → `YYYY-MM-DDTHH:mm`（Asia/Shanghai），用于 datetime-local 输入框。 */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: SHANGHAI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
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

/** 校验可选起止时间输入：返回错误信息（无错误返回 null）与转换后的 ISO。 */
export function validateOptionalTimeRange(
  startLocal: string,
  endLocal: string,
  startFieldError: string,
  endFieldError: string,
): {
  startIso: string | null;
  endIso: string | null;
  startError?: string;
  endError?: string;
} {
  let startIso: string | null = null;
  let endIso: string | null = null;
  let startError: string | undefined;
  let endError: string | undefined;
  if (startLocal.trim()) {
    startIso = localInputToIso(startLocal);
    if (!startIso) startError = startFieldError;
  }
  if (endLocal.trim()) {
    endIso = localInputToIso(endLocal);
    if (!endIso) endError = endFieldError;
  }
  if (startLocal.trim() && endLocal.trim() && startLocal >= endLocal) {
    endError = '结束时间必须晚于开始时间';
  }
  return { startIso, endIso, startError, endError };
}

/* -------------------------------------------------------------------------- */
/*                                  JSON 工具                                  */
/* -------------------------------------------------------------------------- */

export interface JsonObjectParseResult {
  value?: Record<string, unknown>;
  error?: string;
}

/** 校验并解析 JSON 对象（非数组、非 null）。 */
export function parseJsonObject(raw: string): JsonObjectParseResult {
  const text = raw.trim();
  if (!text) return { error: '请填写 JSON 配置' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'JSON 格式不正确，请检查括号、引号与逗号' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: '配置必须为合法的 JSON 对象（不能是数组或 null）' };
  }
  return { value: parsed as Record<string, unknown> };
}

/** 校验专题配置：必须为 JSON 对象；若含 floors 则必须为数组。 */
export function parseTopicConfig(raw: string): JsonObjectParseResult {
  const result = parseJsonObject(raw);
  if (result.error) return result;
  const floors = result.value?.floors;
  if (floors !== undefined && !Array.isArray(floors)) {
    return { error: 'configJson.floors 必须为数组' };
  }
  return result;
}

/** 把合法 JSON 文本格式化为 2 空格缩进；非法返回 null。 */
export function prettyJson(raw: string): string | null {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return null;
  }
}

/** 生成配置摘要：压缩空白并截断。 */
export function summarizeJson(raw: string, maxLength = 84): string {
  const compact = raw.replace(/\s+/g, ' ').trim();
  if (!compact) return '—';
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength)}…`;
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

export function RowActionButton({
  children,
  icon,
  onClick,
  danger = false,
  disabled = false,
  loading = false,
  title,
}: {
  children: ReactNode;
  icon: IconName;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      title={title}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-40',
        danger ? 'text-danger-600 hover:bg-danger-50' : 'text-brand-600 hover:bg-brand-50',
      )}
    >
      <Icon
        name={loading ? 'refresh' : icon}
        size={13}
        className={loading ? 'animate-spin' : undefined}
      />
      {children}
    </button>
  );
}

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
    <section className={cn('rounded-xl border border-ink-200/80 bg-ink-50/50 p-4', className)}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-ink-900">{title}</h3>
        {description ? (
          <p className="text-xs leading-4 text-ink-500">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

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

function buildHtmlPreviewDoc(html: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  html, body { margin: 0; padding: 0; }
  body {
    font-family: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-size: 14px;
    line-height: 1.75;
    color: #292524;
    padding: 14px 16px;
    word-break: break-word;
  }
  img { max-width: 100%; height: auto; border-radius: 8px; }
  h1, h2, h3, h4 { line-height: 1.4; color: #1c1917; margin: 0.6em 0 0.4em; }
  h1 { font-size: 20px; } h2 { font-size: 18px; } h3 { font-size: 16px; }
  p { margin: 0.5em 0; }
  ul, ol { padding-left: 1.4em; margin: 0.5em 0; }
  a { color: #ff5a1f; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #e7e5e4; padding: 6px 8px; text-align: left; }
  blockquote { margin: 0.6em 0; padding: 6px 12px; border-left: 3px solid #fdba74; background: #fff7ed; }
</style>
</head>
<body>${html}</body>
</html>`;
}

/** HTML 内容安全预览（sandbox iframe，禁止脚本执行）。 */
export function HtmlPreview({
  html,
  title = '内容预览',
  height = 240,
  className,
}: {
  html: string;
  title?: string;
  height?: number;
  className?: string;
}) {
  if (!html.trim()) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink-300 bg-surface text-center text-ink-400',
          className,
        )}
        style={{ height }}
      >
        <Icon name="eye" size={22} />
        <span className="text-xs">输入内容后将在此处实时预览</span>
      </div>
    );
  }
  return (
    <iframe
      sandbox=""
      title={title}
      srcDoc={buildHtmlPreviewDoc(html)}
      className={cn('w-full rounded-xl border border-ink-200 bg-white', className)}
      style={{ height }}
    />
  );
}
