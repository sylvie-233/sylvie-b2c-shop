import Link from 'next/link';
import type { ReactNode } from 'react';
import { Empty, type IconName } from '@sylvie/ui';

export interface EmptyBlockProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: IconName;
  /** 自定义操作区（优先级高于 actionHref） */
  action?: ReactNode;
  /** 快捷主按钮文案，与 actionHref 搭配 */
  actionLabel?: string;
  actionHref?: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** 全站统一空态：图标 + 标题 + 描述 + 可选操作按钮（快捷跳转或自定义节点）。 */
export function EmptyBlock({
  title,
  description,
  icon,
  action,
  actionLabel,
  actionHref,
  size = 'md',
  className,
}: EmptyBlockProps) {
  const fallbackAction =
    actionLabel && actionHref ? (
      <Link
        href={actionHref}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        {actionLabel}
      </Link>
    ) : null;

  return (
    <Empty
      title={title}
      description={description}
      icon={icon}
      action={action ?? fallbackAction}
      size={size}
      className={className}
    />
  );
}

export default EmptyBlock;
