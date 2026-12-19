import type { components } from '@sylvie/api-client';
import { adminClient, apiCall } from './api';

type PresignResponse = components['schemas']['PresignResponse'];

/** 后台上传业务类型（与 openapi.yaml 的 PresignRequest.bizType 枚举保持一致）。 */
export type AdminUploadBizType =
  | 'product'
  | 'banner'
  | 'topic'
  | 'article'
  | 'avatar'
  | 'content'
  | 'other';

export interface AdminUploadResult {
  /** 上传后的公开访问地址（用于表单/预览/入库） */
  url: string;
  /** 对象存储 Key（如需只存 key 的业务使用） */
  fileKey: string;
}

/**
 * 后台文件上传：先申请预签名，再直传 PUT 到对象存储。
 *
 * 注意：直传 PUT 只带 `Content-Type`，不要附加 Authorization 等额外请求头，
 * 否则对象存储会因签名不匹配拒绝请求。
 */
export async function uploadAdminFile(
  file: File,
  bizType: AdminUploadBizType | string = 'other',
): Promise<AdminUploadResult> {
  const presign = await apiCall<PresignResponse>(
    adminClient.POST('/api/admin/files/presign', {
      body: {
        fileName: file.name,
        contentType: file.type,
        bizType,
      },
    }),
  );

  const uploadResponse = await fetch(presign.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
  });

  if (!uploadResponse.ok) {
    throw new Error(`文件上传失败（HTTP ${uploadResponse.status}）`);
  }

  return { url: presign.publicUrl, fileKey: presign.fileKey };
}
