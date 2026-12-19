import type { ReactNode } from 'react';
import { cn } from '@sylvie/ui';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** 右侧操作区（时间范围、按钮、导出等） */
  actions?: ReactNode;
  className?: string;
}

/**
 * 后台页面标题区：统一 h1 字号、描述与右侧操作区布局，窄屏自动折行。
 * 后续列表/表单页顶部统一使用，保持视觉节奏一致。
 */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-xl leading-7 font-semibold tracking-tight text-ink-900">{title}</h1>
        {description ? (
          <p className="mt-1 text-[13px] leading-5 text-ink-500">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export default PageHeader;
