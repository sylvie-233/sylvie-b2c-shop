'use client';

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '../cn';
import { Icon } from './Icon';
import { Spinner } from './Spinner';

export interface ImageUploadResult {
  url: string;
}

export interface ImageUploadProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onChange' | 'onError' | 'children'
> {
  /** 已上传图片 URL 列表（受控） */
  value: string[];
  onChange: (urls: string[]) => void;
  /** 单文件上传函数：通常调用预签名直传接口，返回最终可访问 URL */
  upload: (file: File) => Promise<ImageUploadResult>;
  /** 最多上传张数，默认 9 */
  max?: number;
  /** 文件类型限制，默认 image/jpeg,image/png,image/webp */
  accept?: string;
  /** 是否允许多选，默认 true */
  multiple?: boolean;
  disabled?: boolean;
  /** 单文件大小上限（MB），默认 5；传 0 表示不校验大小 */
  maxSizeMB?: number;
  onError?: (error: unknown) => void;
  /** 自定义底部提示文案 */
  tip?: ReactNode;
  uploadText?: string;
}

interface PendingUpload {
  id: string;
  name: string;
}

const DEFAULT_ACCEPT = 'image/jpeg,image/png,image/webp';
let uploadCounter = 0;

function isFileAccepted(file: File, accept: string): boolean {
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const fileType = (file.type || '').toLowerCase();
  return rules.some((rule) => {
    if (rule === '*/*') return true;
    if (rule.endsWith('/*')) return fileType.startsWith(rule.slice(0, -1));
    if (rule.startsWith('.')) return file.name.toLowerCase().endsWith(rule);
    return fileType === rule;
  });
}

export const ImageUpload = forwardRef<HTMLDivElement, ImageUploadProps>(function ImageUpload(
  {
    value,
    onChange,
    upload,
    max = 9,
    accept = DEFAULT_ACCEPT,
    multiple = true,
    disabled = false,
    maxSizeMB = 5,
    onError,
    tip,
    uploadText = '上传图片',
    className,
    ...rest
  },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<string[]>(value);
  const pendingRef = useRef<PendingUpload[]>([]);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    urlsRef.current = value;
  }, [value]);

  const updatePending = (updater: (prev: PendingUpload[]) => PendingUpload[]) => {
    pendingRef.current = updater(pendingRef.current);
    setPending(pendingRef.current);
  };

  const maxCount = Math.max(1, Math.floor(max));
  const remaining = Math.max(0, maxCount - value.length - pending.length);
  const totalCount = value.length + pending.length;

  const handleFiles = async (files: File[]) => {
    if (disabled || files.length === 0) return;
    setError(null);

    const slots = Math.max(0, maxCount - urlsRef.current.length - pendingRef.current.length);
    if (slots === 0) {
      setError(`最多上传 ${maxCount} 张图片`);
      return;
    }

    const requested = multiple ? files : files.slice(0, 1);
    const overflow = requested.length > slots;
    const candidates = requested.slice(0, slots);
    const validationErrors: string[] = [];
    const acceptedFiles: File[] = [];

    for (const file of candidates) {
      if (!isFileAccepted(file, accept)) {
        validationErrors.push(`${file.name} 格式不支持`);
        continue;
      }
      if (maxSizeMB > 0 && file.size > maxSizeMB * 1024 * 1024) {
        validationErrors.push(`${file.name} 超过 ${maxSizeMB}MB`);
        continue;
      }
      acceptedFiles.push(file);
    }

    const messages = [...validationErrors];
    if (overflow) messages.push(`最多上传 ${maxCount} 张图片，超出部分已忽略`);
    if (messages.length > 0) {
      const message = messages.join('；');
      setError(message);
      onError?.(new Error(message));
    }
    if (acceptedFiles.length === 0) return;

    const entries = acceptedFiles.map((file) => ({
      file,
      pendingId: `upload-${Date.now()}-${uploadCounter++}`,
      name: file.name,
    }));
    updatePending((prev) => [...prev, ...entries.map((e) => ({ id: e.pendingId, name: e.name }))]);

    let failed = 0;
    let firstError: unknown = null;

    await Promise.all(
      entries.map(async ({ file, pendingId }) => {
        try {
          const result = await upload(file);
          if (!result || typeof result.url !== 'string' || !result.url) {
            throw new Error('上传结果缺少 url');
          }
          const next = [...urlsRef.current, result.url];
          urlsRef.current = next;
          onChange(next);
        } catch (err) {
          failed += 1;
          if (firstError === null) firstError = err;
        } finally {
          updatePending((prev) => prev.filter((item) => item.id !== pendingId));
        }
      }),
    );

    if (failed > 0) {
      setError(`${failed} 张图片上传失败，请重试`);
      onError?.(firstError ?? new Error('图片上传失败'));
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    void handleFiles(files);
  };

  const handleRemove = (index: number) => {
    if (disabled) return;
    const next = value.filter((_, i) => i !== index);
    urlsRef.current = next;
    onChange(next);
    setError(null);
  };

  const handlePick = () => {
    if (disabled || remaining <= 0) return;
    inputRef.current?.click();
  };

  return (
    <div ref={ref} className={cn('flex flex-col gap-2.5', className)} {...rest}>
      <div className="flex flex-wrap gap-3">
        {value.map((url, index) => (
          <div
            key={`${url}-${index}`}
            className="group relative h-24 w-24 overflow-hidden rounded-xl border border-ink-200 bg-ink-50"
          >
            <img
              src={url}
              alt={`已上传图片 ${index + 1}`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            {!disabled ? (
              <button
                type="button"
                aria-label={`删除第 ${index + 1} 张图片`}
                onClick={() => handleRemove(index)}
                className="absolute top-1 right-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-ink-950/60 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                <Icon name="x" size={13} strokeWidth={2.5} />
              </button>
            ) : null}
          </div>
        ))}

        {pending.map((item) => (
          <div
            key={item.id}
            role="status"
            aria-label={`正在上传 ${item.name}`}
            className="relative flex h-24 w-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-300 bg-ink-50 p-2 text-ink-500"
          >
            <Spinner size="md" className="text-brand-500" />
            <span className="w-full truncate text-center text-[10px] leading-3">{item.name}</span>
          </div>
        ))}

        {remaining > 0 ? (
          <button
            type="button"
            disabled={disabled}
            onClick={handlePick}
            className="flex h-24 w-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-300 bg-surface text-ink-500 transition-colors hover:border-brand-400 hover:bg-brand-50 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Icon name="upload" size={20} />
            <span className="text-xs font-medium">{uploadText}</span>
          </button>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-label="选择图片文件"
        onChange={handleInputChange}
        className="sr-only"
      />

      {error ? (
        <p role="alert" className="text-xs leading-4 text-danger-600">
          {error}
        </p>
      ) : null}

      {tip !== undefined ? (
        <div className="text-xs leading-4 text-ink-400">{tip}</div>
      ) : (
        <p className="text-xs leading-4 text-ink-400">
          支持 JPG/PNG/WebP，{maxSizeMB > 0 ? `单张不超过 ${maxSizeMB}MB，` : ''}最多 {maxCount}{' '}
          张（已上传 {totalCount}/{maxCount}）
        </p>
      )}
    </div>
  );
});
