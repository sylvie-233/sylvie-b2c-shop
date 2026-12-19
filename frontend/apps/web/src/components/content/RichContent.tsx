import { cn } from '@sylvie/shared';

export interface RichContentProps {
  html: string;
  className?: string;
}

/**
 * 渲染后台 CMS 维护的富文本正文（公告、帮助文章）。
 * 内容来源于后台可信编辑器；通过 Tailwind 子选择器统一排版标题、段落、列表、链接与图片。
 */
export function RichContent({ html, className }: RichContentProps) {
  return (
    <div
      className={cn(
        'break-words text-sm leading-7 text-ink-700 sm:text-[15px]',
        '[&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        '[&_h1]:mt-7 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:leading-snug [&_h1]:font-bold [&_h1]:text-ink-900',
        '[&_h2]:mt-6 [&_h2]:mb-2.5 [&_h2]:text-xl [&_h2]:leading-snug [&_h2]:font-bold [&_h2]:text-ink-900',
        '[&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink-900 sm:[&_h3]:text-lg',
        '[&_h4]:mt-4 [&_h4]:mb-1.5 [&_h4]:text-base [&_h4]:font-semibold [&_h4]:text-ink-800',
        '[&_p]:my-3 [&_p]:leading-7',
        '[&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5',
        '[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5',
        '[&_li]:leading-7',
        '[&_a]:font-medium [&_a]:text-brand-600 [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-brand-700',
        '[&_strong]:font-semibold [&_strong]:text-ink-900',
        '[&_b]:font-semibold [&_b]:text-ink-900',
        '[&_blockquote]:my-4 [&_blockquote]:rounded-r-xl [&_blockquote]:border-l-4 [&_blockquote]:border-brand-300 [&_blockquote]:bg-brand-50/60 [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:text-ink-600',
        '[&_code]:rounded [&_code]:bg-ink-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-ink-800',
        '[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-ink-900 [&_pre]:p-4 [&_pre]:text-xs [&_pre]:leading-6 [&_pre]:text-ink-100',
        '[&_img]:my-4 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_img]:border [&_img]:border-ink-100',
        '[&_hr]:my-6 [&_hr]:border-ink-200',
        '[&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm',
        '[&_th]:border [&_th]:border-ink-200 [&_th]:bg-ink-50 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold',
        '[&_td]:border [&_td]:border-ink-200 [&_td]:px-3 [&_td]:py-2',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default RichContent;
