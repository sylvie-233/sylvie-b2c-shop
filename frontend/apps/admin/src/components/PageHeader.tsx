import type { ReactNode } from 'react';
import { cn } from '@sylvie/ui';

export interface PageHeaderProps {
  title: ReactNode;
  /** 右侧操作区（时间范围、按钮、导出等） */
  actions?: ReactNode;
  className?: string;
}

/** 后台页面标题区：统一 h1 字号与右侧操作区布局，窄屏自动折行。 */
export function PageHeader({ title, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <h1 className="min-w-0 truncate text-xl leading-7 font-semibold tracking-tight text-ink-900">
        {title}
      </h1>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export default PageHeader;
