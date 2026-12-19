import { useId, useState, type KeyboardEvent } from 'react';
import { Button, Icon, Input, Tag, cn } from '@sylvie/ui';

export interface TagInputProps {
  value: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  addLabel?: string;
  /** 最多允许的标签数量；不传表示不限制 */
  maxCount?: number;
  /** 单个标签最大长度，默认 64 */
  maxLength?: number;
  /** 快捷建议值（点击即可添加，已添加的不再显示） */
  suggestions?: readonly string[];
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * 标签编辑器：已添加标签以可关闭 Tag 展示；输入后回车、失焦或点击“添加”均可提交。
 * 被服务标签、规格维度值、类目属性值等表单复用。
 */
export function TagInput({
  value,
  onChange,
  placeholder = '输入内容后按回车或点击添加',
  addLabel = '添加',
  maxCount,
  maxLength = 64,
  suggestions,
  disabled = false,
  invalid = false,
  id,
  ariaLabel,
  className,
}: TagInputProps) {
  const inputId = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const atLimit = maxCount !== undefined && value.length >= maxCount;

  const attemptAdd = (raw: string): boolean => {
    if (disabled) return false;
    const trimmed = raw.trim();
    if (!trimmed) {
      setText('');
      return false;
    }
    if (atLimit) {
      setError(`最多添加 ${maxCount} 个标签`);
      return false;
    }
    if (trimmed.length > maxLength) {
      setError(`单个标签长度不能超过 ${maxLength} 个字符`);
      return false;
    }
    if (value.includes(trimmed)) {
      setError('该内容已存在');
      setText('');
      return true;
    }
    setError(null);
    onChange([...value, trimmed]);
    setText('');
    return true;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      // 兼容中文输入法组合输入，避免选词回车误添加
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      attemptAdd(text);
    }
  };

  const handleRemove = (index: number) => {
    if (disabled) return;
    setError(null);
    onChange(value.filter((_, i) => i !== index));
  };

  const suggestionList = (suggestions ?? []).filter(
    (item) => !value.includes(item) && (!maxCount || value.length < maxCount),
  );

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((item, index) => (
            <Tag
              key={`${item}-${index}`}
              tone="neutral"
              size="sm"
              closable={!disabled}
              onClose={disabled ? undefined : () => handleRemove(index)}
            >
              {item}
            </Tag>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <Input
          id={id ?? inputId}
          size="sm"
          value={text}
          disabled={disabled}
          invalid={invalid || Boolean(error)}
          maxLength={maxLength}
          placeholder={atLimit && maxCount ? `最多添加 ${maxCount} 个标签` : placeholder}
          aria-label={ariaLabel}
          onChange={(event) => {
            setText(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (text.trim()) attemptAdd(text);
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          leftIcon={<Icon name="plus" size={14} />}
          onClick={() => attemptAdd(text)}
        >
          {addLabel}
        </Button>
      </div>

      {suggestionList.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ink-400">快捷添加：</span>
          {suggestionList.map((item) => (
            <button
              key={item}
              type="button"
              disabled={disabled}
              onClick={() => attemptAdd(item)}
              className="inline-flex h-6 items-center gap-0.5 rounded-lg border border-ink-200 bg-surface px-2 text-xs text-ink-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Icon name="plus" size={11} />
              {item}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs leading-4 text-danger-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default TagInput;
