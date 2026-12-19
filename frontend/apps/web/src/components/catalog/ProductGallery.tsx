'use client';

import { useEffect, useMemo, useState } from 'react';
import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';

export interface ProductGalleryProps {
  name: string;
  /** 商品主图 + images（调用方去重） */
  images: string[];
  /** 当前选中 SKU 的图片（为空时忽略） */
  skuImage?: string;
  /** 当前主图 URL（由父组件维护，SKU 切换时同步） */
  activeImage: string;
  onActiveImageChange: (url: string) => void;
  videoUrl?: string;
  /** 首屏主图是否优先加载 */
  priority?: boolean;
}

function dedupeUrls(urls: Array<string | null | undefined>): string[] {
  const list: string[] = [];
  for (const raw of urls) {
    const url = (raw ?? '').trim();
    if (url && !list.includes(url)) list.push(url);
  }
  return list;
}

/**
 * 商品图库：主图 / 视频 + 缩略图切换。
 * - 缩略图 = SKU 图（如有）+ 主图 + 商品图，去重；
 * - 视频地址存在时展示视频缩略按钮，可切换播放；
 * - SKU 切换导致 activeImage/skuImage 变化时自动退出视频回到图片。
 */
export function ProductGallery({
  name,
  images,
  skuImage,
  activeImage,
  onActiveImageChange,
  videoUrl,
  priority = false,
}: ProductGalleryProps) {
  const [showVideo, setShowVideo] = useState(false);

  const thumbs = useMemo(() => {
    const list = dedupeUrls([skuImage, ...images]);
    return list.length > 0 ? list : dedupeUrls([activeImage]);
  }, [activeImage, images, skuImage]);

  const mainUrl = thumbs.includes(activeImage) ? activeImage : (thumbs[0] ?? '');
  const trimmedVideo = (videoUrl ?? '').trim();
  const hasVideo = trimmedVideo.length > 0;
  const showThumbStrip = hasVideo || thumbs.length > 1;

  // SKU 切换（activeImage 或 skuImage 变化）时回到图片模式
  useEffect(() => {
    setShowVideo(false);
  }, [activeImage, skuImage]);

  const handleSelectImage = (url: string) => {
    setShowVideo(false);
    onActiveImageChange(url);
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl border border-ink-200/70 bg-ink-50 shadow-xs">
        <div className="relative aspect-square w-full">
          {showVideo && hasVideo ? (
            <video
              key={trimmedVideo}
              src={trimmedVideo}
              controls
              playsInline
              autoPlay
              aria-label={`${name} 商品视频`}
              className="h-full w-full bg-black object-contain"
            />
          ) : mainUrl ? (
            <img
              src={mainUrl}
              alt={name}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-300">
              <Icon name="image" size={48} strokeWidth={1.4} />
            </div>
          )}
        </div>

        {!showVideo && thumbs.length > 0 ? (
          <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-ink-900/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            {thumbs.indexOf(mainUrl) + 1} / {thumbs.length}
          </span>
        ) : null}
      </div>

      {showThumbStrip ? (
        <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pb-1">
          {hasVideo ? (
            <button
              type="button"
              aria-label="播放商品视频"
              aria-pressed={showVideo}
              onClick={() => setShowVideo(true)}
              className={cn(
                'relative h-[4.25rem] w-[4.25rem] shrink-0 overflow-hidden rounded-xl border-2 bg-ink-900 transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                showVideo ? 'border-brand-500' : 'border-transparent hover:border-ink-300',
              )}
            >
              {mainUrl ? (
                <img
                  src={thumbs[0] ?? mainUrl}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover opacity-60"
                />
              ) : null}
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-sm">
                  <span
                    aria-hidden="true"
                    className="ml-0.5 h-0 w-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-brand-600"
                  />
                </span>
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-ink-950/70 py-0.5 text-center text-[10px] font-medium text-white">
                视频
              </span>
            </button>
          ) : null}

          {thumbs.map((url, index) => {
            const active = !showVideo && url === mainUrl;
            return (
              <button
                key={url}
                type="button"
                aria-label={`查看第 ${index + 1} 张商品图片`}
                aria-pressed={active}
                onClick={() => handleSelectImage(url)}
                className={cn(
                  'relative h-[4.25rem] w-[4.25rem] shrink-0 overflow-hidden rounded-xl border-2 bg-surface transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                  active ? 'border-brand-500' : 'border-ink-200 hover:border-ink-300',
                )}
              >
                <img
                  src={url}
                  alt={`${name} 图片 ${index + 1}`}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export default ProductGallery;
