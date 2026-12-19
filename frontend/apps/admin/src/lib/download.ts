import { ApiError, rawFetch } from '@sylvie/api-client';
import { getAccessToken, refreshAccessToken } from './api';

function parseFileName(disposition: string | null): string | null {
  if (!disposition) return null;
  const encoded = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(disposition);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // 编码异常时回退到普通 filename
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(disposition);
  return plain?.[1]?.trim() || null;
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const payload = (await response.json()) as {
      code?: number;
      message?: string;
      traceId?: string;
    };
    return new ApiError(payload, response.status);
  } catch {
    return new ApiError(
      { code: -1, message: `下载失败（HTTP ${response.status}）` },
      response.status,
    );
  }
}

/**
 * 带鉴权下载文件（CSV 导出等）：使用 rawFetch 取二进制 Blob 并触发浏览器下载。
 * 401 时尝试刷新一次令牌；失败抛出 ApiError 供调用方 Toast。
 */
export async function downloadWithAuth(path: string, fallbackName: string): Promise<void> {
  const options = { getAccessToken };
  let response = await rawFetch(options, path, { method: 'GET' });

  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      response = await rawFetch(options, path, { method: 'GET' });
    }
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  const blob = await response.blob();
  const fileName = parseFileName(response.headers.get('content-disposition')) || fallbackName || 'download';
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
