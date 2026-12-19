import Link from 'next/link';
import { cn } from '@sylvie/shared';
import { Icon, type IconName } from '@sylvie/ui';

export interface PagePlaceholderProps {
  /** 页面名称（如 购物车 / 个人中心） */
  label?: string;
  title?: string;
  description?: string;
  icon?: IconName;
  className?: string;
}

/**
 * 占位页面：居中「页面建设中」+ 返回首页。
 * 后续业务页面代理可直接覆盖对应 page.tsx。
 */
export function PagePlaceholder({
  label,
  title = '页面建设中',
  description = '我们正在紧锣密鼓地搭建这个页面，敬请期待。',
  icon = 'sparkles',
  className,
}: PagePlaceholderProps) {
  return (
    <section
      className={cn(
        'shop-container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center',
        className,
      )}
    >
      <div className="relative mb-6">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-3xl bg-brand-500/20 blur-2xl"
        />
        <span className="relative inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-brand-100 bg-surface text-brand-500 shadow-card">
          <Icon name={icon} size={28} strokeWidth={1.7} />
        </span>
      </div>

      {label ? (
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-500" />
          {label}
        </span>
      ) : null}

      <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">{title}</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-ink-500">{description}</p>

      <Link
        href="/"
        className="mt-7 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <Icon name="home" size={16} />
        返回首页
      </Link>
    </section>
  );
}

export default PagePlaceholder;
