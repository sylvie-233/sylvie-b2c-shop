import type { PresignResponse } from '../types/api';
import { request } from './request';

export type UploadBizType = 'avatar' | 'review' | 'aftersale' | 'ticket' | 'product';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function inferContentType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function inferFileName(filePath: string): string {
  const segments = filePath.split(/[\\/]/);
  const raw = segments[segments.length - 1] || 'image.jpg';
  return raw.replace(/[^\w.-]/g, '_');
}

function readFileBuffer(filePath: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      success: (res) => resolve(res.data as ArrayBuffer),
      fail: () => reject(new Error('读取图片失败，请重试')),
    });
  });
}

function putObject(uploadUrl: string, contentType: string, data: ArrayBuffer): Promise<void> {
  return new Promise((resolve, reject) => {
    wx.request({
      url: uploadUrl,
      method: 'PUT',
      header: { 'Content-Type': contentType },
      data,
      timeout: 30000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve();
        else reject(new Error(`图片上传失败（${res.statusCode}），请稍后重试`));
      },
      fail: () => reject(new Error('图片上传失败，请检查网络后重试')),
    });
  });
}

function fileSize(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    wx.getFileSystemManager().getFileInfo({
      filePath,
      success: (res) => resolve(res.size ?? 0),
      fail: () => resolve(0),
    });
  });
}

/**
 * 门户图片上传：申请预签名 → 小程序端 PUT 直传对象存储 → 返回可访问 publicUrl。
 * PUT 的 Content-Type 必须与申请预签名时一致，且不携带门户 Authorization。
 */
export async function uploadPortalImage(
  tempFilePath: string,
  bizType: UploadBizType,
): Promise<string> {
  const size = await fileSize(tempFilePath);
  if (size > MAX_IMAGE_BYTES) {
    throw new Error('图片大小不能超过 5MB');
  }
  const contentType = inferContentType(tempFilePath);
  const fileName = inferFileName(tempFilePath);

  const presign = await request<PresignResponse>('/api/portal/files/presign', {
    method: 'POST',
    data: { fileName, contentType, bizType },
  });
  if (!presign?.uploadUrl || !presign.publicUrl) {
    throw new Error('上传凭证响应异常，请稍后重试');
  }

  const buffer = await readFileBuffer(tempFilePath);
  await putObject(presign.uploadUrl, contentType, buffer);
  return presign.publicUrl;
}

/** 从相册/相机选图，返回临时文件路径列表。 */
export function chooseImages(count = 1): Promise<string[]> {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const paths = (res.tempFiles ?? []).map((file) => file.tempFilePath).filter(Boolean);
        resolve(paths);
      },
      fail: (err) => {
        if (/cancel/i.test(err?.errMsg ?? '')) resolve([]);
        else reject(new Error('选择图片失败'));
      },
    });
  });
}

/** 预览图片（可传当前索引）。 */
export function previewImages(urls: string[], current = 0): void {
  if (!urls.length) return;
  wx.previewImage({ urls, current: urls[Math.min(Math.max(0, current), urls.length - 1)] });
}
