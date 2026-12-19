import { useRef, useState, type ChangeEvent } from 'react';
import { Icon, Spinner, useToast, cn } from '@sylvie/ui';
import { getErrorMessage } from '@/lib/api';
import { uploadAdminFile } from '@/lib/upload';

export interface SkuImageUploadProps {
  value: string;
  onChange: (url: string) => void;
  disabled?: boolean;
}

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
const MAX_SIZE_MB = 5;

/**
 * SKU 行内紧凑图片上传：复用 uploadAdminFile（bizType=product）完成预签名直传。
 * 相比完整 ImageUrlUpload 更适合放在密集编辑表格中。
 */
export function SkuImageUpload({ value, onChange, disabled = false }: SkuImageUploadProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    const typeOk = ACCEPT.split(',').includes(file.type.toLowerCase());
    if (!typeOk) {
      toast.error('仅支持 JPG / PNG / WebP / GIF 图片');
      return;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      toast.error(`图片大小不能超过 ${MAX_SIZE_MB}MB`);
      return;
    }
    setUploading(true);
    try {
      const result = await uploadAdminFile(file, 'product');
      onChange(result.url);
    } catch (error) {
      toast.error(getErrorMessage(error, 'SKU 图片上传失败，请重试'));
    } finally {
      setUploading(false);
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void handleFile(file);
  };

  return (
    <div className="relative flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ink-200 bg-ink-50">
          {value ? (
            <img src={value} alt="SKU 图片" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <Icon name="image" size={15} className="text-ink-400" />
          )}
        </span>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-md border border-ink-300 bg-surface px-1.5 text-[11px] font-medium text-ink-700 transition-colors hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-55',
            )}
          >
            {uploading ? (
              <Spinner size="xs" label="上传中" />
            ) : (
              <Icon name="upload" size={11} />
            )}
            {value ? '更换' : '上传'}
          </button>
          {value ? (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => onChange('')}
              className="inline-flex h-5 items-center gap-1 rounded-md px-1 text-[11px] text-ink-500 transition-colors hover:bg-danger-50 hover:text-danger-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Icon name="x" size={10} />
              移除
            </button>
          ) : null}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        tabIndex={-1}
        aria-label="上传 SKU 图片"
        className="sr-only"
        onChange={handleInputChange}
      />
    </div>
  );
}

export default SkuImageUpload;
