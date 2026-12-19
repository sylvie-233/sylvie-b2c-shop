'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';
import { SmartLink } from '@/components/common/SmartLink';
import { resolveLinkTarget } from '@/lib/links';
import type { HomeBannerDto } from '@/lib/api-types';

export interface BannerCarouselProps {
  banners: HomeBannerDto[];
  className?: string;
  /** 自动播放间隔，默认 5000ms */
  intervalMs?: number;
  ariaLabel?: string;
}

/**
 * 首页轮播 Banner：
 * - 自动播放 5s，悬停 / 聚焦暂停；
 * - 左右箭头、圆点指示器、键盘左右方向键、触摸滑动；
 * - 16:6 比例圆角，首图 eager、其余 lazy；
 * - 跳转类型：1 商品 / 2 类目 / 3 专题 / 4 外链，0 不响应。
 */
export function BannerCarousel({
  banners,
  className,
  intervalMs = 5000,
  ariaLabel = '精选推荐',
}: BannerCarouselProps) {
  const slides = banners.filter((banner) => Boolean(banner.imageUrl || banner.title));
  const count = slides.length;

  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    setIndex((current) => (count > 0 ? Math.min(current, count - 1) : 0));
  }, [count]);

  const activeIndex = count > 0 ? Math.min(index, count - 1) : 0;

  const goTo = useCallback(
    (next: number) => {
      if (count <= 0) return;
      setIndex(((next % count) + count) % count);
    },
    [count],
  );

  const goNext = useCallback(() => goTo(activeIndex + 1), [goTo, activeIndex]);
  const goPrev = useCallback(() => goTo(activeIndex - 1), [goTo, activeIndex]);

  const paused = hovered || focused;
  useEffect(() => {
    if (paused || count <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [paused, count, intervalMs, index]);

  if (count === 0) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const touch = event.changedTouches[0];
    const startX = touchStartX.current;
    const startY = touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    if (!touch) return;

    const deltaX = touch.clientX - startX;
    const deltaY = touch.clientY - startY;
    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    if (deltaX < 0) goNext();
    else goPrev();
  };

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={cn(
        'group relative overflow-hidden rounded-2xl bg-ink-100 shadow-card outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle sm:rounded-3xl',
        className,
      )}
    >
      <div className="aspect-[16/6] w-full overflow-hidden">
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}
        >
          {slides.map((banner, slideIndex) => {
            const href = resolveLinkTarget(banner.linkType, banner.linkValue);
            const active = slideIndex === activeIndex;
            const title = banner.title || `首页推荐 ${slideIndex + 1}`;
            return (
              <div
                key={`${banner.id}-${slideIndex}`}
                className="h-full w-full shrink-0"
                aria-hidden={!active}
              >
                <SmartLink
                  href={href}
                  tabIndex={active ? 0 : -1}
                  aria-label={href ? title : undefined}
                  className="block h-full w-full focus-visible:outline-none"
                >
                  {banner.imageUrl ? (
                    <img
                      src={banner.imageUrl}
                      alt={title}
                      loading={slideIndex === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      draggable={false}
                      className="h-full w-full object-cover select-none"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-100 via-brand-50 to-surface-muted px-6 text-center">
                      <span className="text-lg font-bold text-brand-700 sm:text-2xl">
                        {banner.title || 'Sylvie 精选好物'}
                      </span>
                    </div>
                  )}
                </SmartLink>
              </div>
            );
          })}
        </div>
      </div>

      {count > 1 ? (
        <>
          <button
            type="button"
            aria-label="上一张"
            onClick={goPrev}
            className="absolute top-1/2 left-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-white/85 text-ink-800 shadow-sm backdrop-blur transition hover:bg-white focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:outline-none sm:left-3 sm:h-9 sm:w-9 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <Icon name="chevron-left" size={18} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            aria-label="下一张"
            onClick={goNext}
            className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-white/85 text-ink-800 shadow-sm backdrop-blur transition hover:bg-white focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:outline-none sm:right-3 sm:h-9 sm:w-9 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <Icon name="chevron-right" size={18} strokeWidth={2.2} />
          </button>

          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink-950/30 px-2.5 py-1.5 backdrop-blur-sm sm:bottom-4">
            {slides.map((banner, slideIndex) => {
              const active = slideIndex === activeIndex;
              return (
                <button
                  key={`dot-${banner.id}-${slideIndex}`}
                  type="button"
                  aria-label={`切换到第 ${slideIndex + 1} 张：${banner.title || '推荐'}`}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => goTo(slideIndex)}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900/40 focus-visible:outline-none',
                    active ? 'w-5 bg-white' : 'w-1.5 bg-white/60 hover:bg-white/90',
                  )}
                />
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}

export default BannerCarousel;
