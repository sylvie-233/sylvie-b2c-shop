import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@sylvie/shared';
import { Icon } from '@sylvie/ui';

export interface SectionTitleProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** 右侧「查看更多」跳转地址；传 undefined 不展示 */
  moreHref?: string;
  moreLabel?: ReactNode;
  /** 自定义右侧操作区（优先级高于 moreHref） */
  action?: ReactNode;
  as?: 'h2' | 'h3';
  id?: string;
  className?: string;
}

/** 统一区块标题：橙色竖条 + 主标题 + 副标题 + 右侧操作/查看更多。 */
export function SectionTitle({
  title,
  subtitle,
  moreHref,
  moreLabel = '查看更多',
  action,
  as = 'h2',
  id,
  className,
}: SectionTitleProps) {
  const Heading = as;

  return (
    <div className={cn('flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-brand-500 sm:h-6" />
          <Heading
            id={id}
            className="truncate text-lg font-bold tracking-tight text-ink-900 sm:text-2xl"
          >
            {title}
          </Heading>
        </div>
        {subtitle ? (
          <p className="mt-1 pl-3.5 text-xs leading-5 text-ink-500 sm:text-sm">{subtitle}</p>
        ) : null}
      </div>

      {action ? (
        <div className="shrink-0">{action}</div>
      ) : moreHref ? (
        <Link
          href={moreHref}
          className="group inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-600 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none sm:text-sm"
        >
          {moreLabel}
          <Icon
            name="arrow-right"
            size={14}
            className="transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </Link>
      ) : null}
    </div>
  );
}

export default SectionTitle;
