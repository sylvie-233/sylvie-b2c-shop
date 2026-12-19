import { useCallback, type ReactNode } from 'react';
import { ImageUpload, useToast } from '@sylvie/ui';
import { getErrorMessage } from '@/lib/api';
import { uploadAdminFile, type AdminUploadBizType } from '@/lib/upload';

export interface ImageUrlUploadProps {
  /** 已上传图片 URL 列表（受控） */
  value: string[];
  /** 图片列表变更回调；单图场景传 max={1} 并取 urls[0] ?? '' */
  onChange: (urls: string[]) => void;
  /** 最多上传张数，默认 9（单图场景请传 max={1}） */
  max?: number;
  /** 业务类型：product / banner / topic / article / avatar / content / other */
  bizType?: AdminUploadBizType | string;
  /** 文件类型限制，默认 image/jpeg,image/png,image/webp */
  accept?: string;
  /** 是否允许多选，默认 max > 1 */
  multiple?: boolean;
  disabled?: boolean;
  /** 单文件大小上限（MB），默认 5；传 0 不校验 */
  maxSizeMB?: number;
  tip?: ReactNode;
  uploadText?: string;
  className?: string;
  /** 额外错误回调（失败时同时会 Toast 具体原因） */
  onError?: (error: unknown) => void;
}

/**
 * 后台图片上传组件：封装 @sylvie/ui 的 ImageUpload，
 * 自动走“申请预签名 → PUT 直传对象存储”流程（见 lib/upload.ts）。
 */
export function ImageUrlUpload({
  value,
  onChange,
  max = 9,
  bizType = 'other',
  accept = 'image/jpeg,image/png,image/webp',
  multiple,
  disabled = false,
  maxSizeMB = 5,
  tip,
  uploadText = '上传图片',
  className,
  onError,
}: ImageUrlUploadProps) {
  const toast = useToast();

  const handleUpload = useCallback(
    async (file: File) => {
      try {
        const result = await uploadAdminFile(file, bizType);
        return { url: result.url };
      } catch (error) {
        toast.error(getErrorMessage(error, '图片上传失败，请重试'));
        throw error;
      }
    },
    [bizType, toast],
  );

  return (
    <ImageUpload
      value={value}
      onChange={onChange}
      upload={handleUpload}
      max={max}
      accept={accept}
      multiple={multiple ?? max > 1}
      disabled={disabled}
      maxSizeMB={maxSizeMB}
      tip={tip}
      uploadText={uploadText}
      className={className}
      onError={onError}
    />
  );
}

export default ImageUrlUpload;
