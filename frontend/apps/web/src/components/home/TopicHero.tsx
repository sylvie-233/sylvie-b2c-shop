import Link from 'next/link';
import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';
import type { TopicRefDto } from '@/lib/api-types';

export interface TopicHeroProps {
  topic: TopicRefDto | null | undefined;
  className?: string;
}

/**
 * 专题区（楼层 type=2）：优先展示后台配置的专题主图整卡跳转 /topics/{code}；
 * 未配置图片时回退为品牌渐变文字卡。
 */
export function TopicHero({ topic, className }: TopicHeroProps) {
  if (!topic) return null;

  const href = `/topics/${encodeURIComponent(topic.code)}`;
  const title = topic.title || '精选专题';
  const subtitle = topic.subtitle || '';

  if (topic.image) {
    return (
      <section
        aria-label={title}
        className={cn(
          'group relative overflow-hidden rounded-2xl bg-ink-100 shadow-card sm:rounded-3xl',
          className,
        )}
      >
        <h2 className="sr-only">{title}</h2>
        <Link
          href={href}
          aria-label={`进入专题：${title}${subtitle ? `，${subtitle}` : ''}`}
          className="relative block aspect-[2/1] focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle focus-visible:outline-none"
        >
          <img
            src={topic.image}
            alt={subtitle ? `${title}：${subtitle}` : title}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02] motion-reduce:transition-none"
          />
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-surface/90 px-3 py-1.5 text-xs font-semibold text-ink-900 shadow-sm backdrop-blur transition-colors group-hover:bg-brand-500 group-hover:text-white sm:top-5 sm:right-5">
            进入专题
            <Icon
              name="arrow-right"
              size={13}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </span>
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-label={title}
      className={cn(
        'relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-700 p-6 text-white shadow-card sm:rounded-3xl sm:p-10',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-warning-300/20 blur-3xl"
      />
      <div className="relative max-w-xl">
        <p className="text-xs font-semibold tracking-[0.18em] text-white/70 uppercase">
          FEATURED TOPIC
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
        {subtitle ? <p className="mt-2 text-sm leading-6 text-white/85 sm:text-base">{subtitle}</p> : null}
        <Link
          href={href}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600 focus-visible:outline-none"
        >
          立即探索
          <Icon name="arrow-right" size={15} />
        </Link>
      </div>
    </section>
  );
}

export default TopicHero;
