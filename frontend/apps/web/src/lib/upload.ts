import { apiCall } from '@sylvie/api-client';
import type { ImageUploadResult } from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { portalClient } from '@/lib/api';

export type PortalUploadBizType = 'avatar' | 'review' | 'aftersale' | 'ticket';

/** 允许上传的图片 MIME 类型（与后端门户预签名白名单一致） */
export const PORTAL_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

/** 单张图片大小上限（MB） */
export const PORTAL_IMAGE_MAX_SIZE_MB = 5;

function normalizeContentType(file: File): string {
  const raw = (file.type || '').trim().toLowerCase();
  if (raw) return raw;
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

/**
 * 门户图片上传：申请预签名 → PUT 直传对象存储 → 返回可访问的 publicUrl。
 *
 * 注意：
 * - PUT 请求的 Content-Type 必须与预签名申请时一致；
 * - 直传对象存储不携带门户 Authorization 头；
 * - 失败时抛出 Error，由 ImageUpload 的 onError 或调用方转成 Toast。
 */
export async function uploadPortalImage(
  file: File,
  bizType: PortalUploadBizType,
): Promise<ImageUploadResult> {
  const contentType = normalizeContentType(file);

  let presign: ApiSchemas['PresignResponse'];
  try {
    presign = await apiCall(
      portalClient.POST('/api/portal/files/presign', {
        body: {
          fileName: file.name || 'image',
          contentType,
          bizType,
        },
      }),
    );
  } catch (error) {
    if (error instanceof Error && error.message) {
      throw new Error(error.message);
    }
    throw new Error('获取上传凭证失败，请稍后重试');
  }

  if (!presign?.uploadUrl || !presign?.publicUrl) {
    throw new Error('上传凭证响应异常，请稍后重试');
  }

  let response: Response;
  try {
    response = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch {
    throw new Error('图片上传失败，请检查网络后重试');
  }

  if (!response.ok) {
    throw new Error(`图片上传失败（${response.status}），请稍后重试`);
  }

  return { url: presign.publicUrl };
}
