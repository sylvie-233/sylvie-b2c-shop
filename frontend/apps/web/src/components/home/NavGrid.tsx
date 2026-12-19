import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';
import { SectionTitle } from '@/components/common/SectionTitle';
import { SmartLink } from '@/components/common/SmartLink';
import { resolveLinkTarget } from '@/lib/links';
import type { NavItemDto } from '@/lib/api-types';

export interface NavGridProps {
  items: NavItemDto[];
  title?: string;
  subtitle?: string;
  className?: string;
}

const MAX_ICONS = 10;

function isImageIcon(icon: string): boolean {
  return /^(https?:\/\/|\/)/i.test(icon.trim());
}

/**
 * 首页金刚区：最多 10 个图标，H5 3 列 / 桌面 4 列，图标 + 文案 + 跳转。
 */
export function NavGrid({ items, title, subtitle, className }: NavGridProps) {
  const visible = items.slice(0, MAX_ICONS);
  if (visible.length === 0) return null;

  return (
    <section
      aria-label={title || '商品分类导航'}
      className={cn(
        'rounded-2xl border border-ink-200/70 bg-surface px-3 py-5 shadow-xs sm:px-6 sm:py-6',
        className,
      )}
    >
      {title ? <SectionTitle title={title} subtitle={subtitle} className="mb-5" /> : null}

      <ul className="flex flex-wrap justify-center gap-x-2 gap-y-5 sm:gap-x-4 sm:gap-y-6">
        {visible.map((item, index) => {
          const href = resolveLinkTarget(item.linkType, item.linkValue);
          return (
            <li
              key={`${item.title}-${index}`}
              className="w-[calc(33.333%-0.34rem)] sm:w-[calc(25%-0.75rem)]"
            >
              <SmartLink
                href={href}
                aria-label={item.title}
                className="group flex flex-col items-center gap-2 rounded-xl p-1.5 text-center focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-ink-50 shadow-xs ring-1 ring-ink-200/60 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-card sm:h-16 sm:w-16">
                  {isImageIcon(item.icon) ? (
                    <img
                      src={item.icon}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Icon name="grid" size={24} className="text-brand-500" />
                  )}
                </span>
                <span className="line-clamp-1 text-xs font-medium text-ink-700 transition-colors group-hover:text-brand-600 sm:text-sm">
                  {item.title}
                </span>
              </SmartLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default NavGrid;
