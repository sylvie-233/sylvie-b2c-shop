import Link from 'next/link';
import type { CSSProperties } from 'react';
import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';
import type { HomeAnnouncementDto } from '@/lib/api-types';

export interface AnnouncementBarProps {
  announcements: HomeAnnouncementDto[];
  className?: string;
}

const MAX_DISPLAY = 6;

function AnnouncementLinks({
  items,
  duplicate = false,
}: {
  items: HomeAnnouncementDto[];
  duplicate?: boolean;
}) {
  return (
    <>
      {items.map((item) => (
        <Link
          key={`${duplicate ? 'dup-' : ''}${item.id}`}
          href={`/announcements/${item.id}`}
          tabIndex={duplicate ? -1 : undefined}
          aria-hidden={duplicate || undefined}
          className="group inline-flex shrink-0 items-center gap-1.5 rounded whitespace-nowrap text-xs text-ink-700 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none sm:text-sm"
        >
          <span
            aria-hidden="true"
            className={cn(
              'h-1 w-1 shrink-0 rounded-full',
              item.isTop ? 'bg-brand-500' : 'bg-ink-300',
            )}
          />
          <span className="max-w-[16rem] truncate sm:max-w-none">{item.title}</span>
        </Link>
      ))}
    </>
  );
}

/**
 * 公告条：单行滚动展示生效公告，点击进入 /announcements/{id}。
 * - 桌面端自动跑马灯，悬停 / 聚焦暂停；
 * - H5 可横向滑动查看，不自动滚动；
 * - 尊重 prefers-reduced-motion。
 */
export function AnnouncementBar({ announcements, className }: AnnouncementBarProps) {
  const items = announcements.slice(0, MAX_DISPLAY);
  if (items.length === 0) return null;

  // 条目较少时单行平铺更清爽，条目较多时才启用跑马灯（避免桌面端出现重复文案）
  const animated = items.length > 4;
  const duration = `${Math.max(20, items.length * 7)}s`;

  return (
    <section
      aria-label="商城公告"
      className={cn(
        'flex items-center gap-2.5 rounded-xl border border-brand-100/80 bg-gradient-to-r from-brand-50 via-brand-50/70 to-surface px-3 py-2.5 shadow-xs sm:gap-3 sm:px-4',
        className,
      )}
    >
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-brand-700 sm:text-sm">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-brand-500 text-white shadow-sm">
          <Icon name="megaphone" size={14} strokeWidth={2} />
        </span>
        <span className="hidden sm:inline">商城公告</span>
      </span>
      <span aria-hidden="true" className="hidden h-4 w-px shrink-0 bg-brand-200 sm:block" />

      <div className="marquee-group relative min-w-0 flex-1 overflow-x-auto no-scrollbar sm:overflow-hidden">
        <div
          className={cn('flex w-max items-center', animated && 'marquee-track')}
          style={{ '--marquee-duration': duration } as CSSProperties}
        >
          <div className="flex shrink-0 items-center gap-5 pr-5 sm:gap-8 sm:pr-8">
            <AnnouncementLinks items={items} />
          </div>
          {animated ? (
            <div
              className="hidden shrink-0 items-center gap-8 pr-8 sm:flex"
              aria-hidden="true"
            >
              <AnnouncementLinks items={items} duplicate />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default AnnouncementBar;
