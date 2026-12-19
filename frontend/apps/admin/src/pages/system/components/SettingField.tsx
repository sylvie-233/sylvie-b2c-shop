import type { components } from '@sylvie/api-client';
import { FormField, Input, Switch, Tag, Textarea } from '@sylvie/ui';

type SettingItemDto = components['schemas']['SettingItemDto'];

export type SettingControlKind =
  | 'switch'
  | 'integer'
  | 'decimal'
  | 'json'
  | 'textarea'
  | 'text';

/** 根据 valueType 与原始值长度决定控件形态。 */
export function resolveSettingKind(item: SettingItemDto): SettingControlKind {
  const type = (item.valueType || '').toUpperCase();
  if (type === 'BOOL' || type === 'BOOLEAN') return 'switch';
  if (type === 'INT' || type === 'INTEGER') return 'integer';
  if (type === 'DECIMAL' || type === 'NUMBER' || type === 'FLOAT' || type === 'DOUBLE') {
    return 'decimal';
  }
  if (type === 'JSON' || type === 'OBJECT' || type === 'ARRAY') return 'json';
  if (type === 'TEXT' || item.value.length > 60) return 'textarea';
  return 'text';
}

/** 提交/比较前的值归一化：数字去空格，布尔统一为 true/false。 */
export function normalizeSettingValue(item: SettingItemDto, raw: string): string {
  const kind = resolveSettingKind(item);
  if (kind === 'switch') return raw === 'true' ? 'true' : 'false';
  if (kind === 'integer' || kind === 'decimal') return raw.trim();
  return raw;
}

/** 本地参数值校验（与后端 ValidateSettings 规则对齐：数字非负、JSON 合法、长度上限 1024）。 */
export function validateSettingValue(item: SettingItemDto, raw: string): string | null {
  if (raw.length > 1024) return '参数值最多 1024 个字符';
  const kind = resolveSettingKind(item);
  const value = raw.trim();

  switch (kind) {
    case 'switch':
      return raw === 'true' || raw === 'false' ? null : '开关值必须为 true 或 false';
    case 'integer': {
      if (!value) return '请输入整数';
      if (!/^\d+$/.test(value)) return '请输入非负整数';
      if (value.length > 10 || Number(value) > 2147483647) return '整数超出允许范围';
      return null;
    }
    case 'decimal': {
      if (!value) return '请输入数字';
      if (!/^\d+(\.\d{1,4})?$/.test(value)) return '请输入非负数字（最多 4 位小数）';
      return null;
    }
    case 'json': {
      if (!value) return '请输入 JSON 内容';
      try {
        JSON.parse(value);
        return null;
      } catch {
        return '内容不是合法的 JSON 格式';
      }
    }
    default:
      return null;
  }
}

export interface SettingFieldProps {
  item: SettingItemDto;
  value: string;
  dirty: boolean;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/**
 * 单条系统参数：
 * - 左侧展示名称、类型、键、说明与当前生效值；
 * - 右侧按类型渲染 Switch / 数字输入 / 文本域 / 输入框；
 * - 修改后展示「已修改」标记与校验错误。
 */
export function SettingField({
  item,
  value,
  dirty,
  error,
  disabled = false,
  onChange,
}: SettingFieldProps) {
  const kind = resolveSettingKind(item);
  const enabled = value === 'true';
  const currentText = item.value === '' ? '（空）' : item.value;

  const control = (() => {
    switch (kind) {
      case 'switch':
        return (
          <div className="flex items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/40 px-3.5 py-2.5">
            <Switch
              checked={enabled}
              onCheckedChange={(checked) => onChange(checked ? 'true' : 'false')}
              disabled={disabled}
              size="sm"
              label={
                <span className="text-sm font-medium text-ink-800">
                  {enabled ? '开启' : '关闭'}
                </span>
              }
              description={<span className="text-xs text-ink-400">布尔开关</span>}
            />
          </div>
        );
      case 'integer':
      case 'decimal':
        return (
          <Input
            type="number"
            inputMode={kind === 'integer' ? 'numeric' : 'decimal'}
            min={0}
            step={kind === 'integer' ? 1 : 'any'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            invalid={Boolean(error)}
            aria-label={item.name || item.key}
          />
        );
      case 'json':
        return (
          <Textarea
            rows={4}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            invalid={Boolean(error)}
            placeholder='例如：{"key":"value"}'
            className="font-mono text-xs leading-5"
            maxLength={1024}
            aria-label={item.name || item.key}
          />
        );
      case 'textarea':
        return (
          <Textarea
            rows={3}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            invalid={Boolean(error)}
            maxLength={1024}
            aria-label={item.name || item.key}
          />
        );
      default:
        return (
          <Input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            invalid={Boolean(error)}
            maxLength={1024}
            aria-label={item.name || item.key}
          />
        );
    }
  })();

  return (
    <div className="grid grid-cols-1 gap-3 py-4 first:pt-1 last:pb-1 lg:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] lg:items-start lg:gap-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-ink-900">{item.name || item.key}</span>
          <Tag tone="neutral" size="sm">
            {item.valueType || 'STRING'}
          </Tag>
          {item.isBuiltin ? (
            <Tag tone="info" size="sm">
              内置
            </Tag>
          ) : null}
          {dirty ? (
            <Tag tone="warning" size="sm" dot>
              已修改
            </Tag>
          ) : null}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-500">
          <code className="font-mono text-[11px] text-ink-400">{item.key}</code>
          {item.remark ? <span>· {item.remark}</span> : null}
        </div>
        <p className="mt-1 text-xs leading-5 break-words text-ink-500">
          <span>{dirty ? '当前生效值' : '当前值'}：</span>
          <span className="break-all text-ink-700">{currentText}</span>
        </p>
      </div>

      <FormField error={error} className="min-w-0">
        {control}
      </FormField>
    </div>
  );
}

export default SettingField;
