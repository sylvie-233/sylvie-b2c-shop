import Link from 'next/link';
import type { ReactNode } from 'react';
import { isExternalHref } from '@/lib/links';

export interface SmartLinkProps {
  href: string | null | undefined;
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
  title?: string;
  tabIndex?: number;
  /** 外链是否新窗口打开，默认 true */
  newTab?: boolean;
}

/**
 * 按目标地址自动选择 next/link 或原生 <a>（外链新窗口），空地址渲染为不可跳转的 span。
 * 适用于后台配置的 Banner / 金刚区 / 活动等动态跳转。
 */
export function SmartLink({
  href,
  children,
  className,
  'aria-label': ariaLabel,
  title,
  tabIndex,
  newTab = true,
}: SmartLinkProps) {
  if (!href) {
    return (
      <span className={className} aria-label={ariaLabel} title={title}>
        {children}
      </span>
    );
  }

  if (isExternalHref(href)) {
    return (
      <a
        href={href}
        className={className}
        aria-label={ariaLabel}
        title={title}
        tabIndex={tabIndex}
        {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className} aria-label={ariaLabel} title={title} tabIndex={tabIndex}>
      {children}
    </Link>
  );
}

export default SmartLink;
