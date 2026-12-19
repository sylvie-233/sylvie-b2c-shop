'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiCall, ApiError } from '@sylvie/api-client';
import { formatDateTime } from '@sylvie/shared';
import { Icon, Skeleton, Tag } from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { RichContent } from './RichContent';
import { ContentMissing, ContentQueryError } from './ui';

function ArticleSkeleton() {
  return (
    <div className="shop-container py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-5 w-40" />
        <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-8 md:p-10">
          <Skeleton className="h-5 w-20" radius="full" />
          <Skeleton className="mt-4 h-8 w-4/5" />
          <Skeleton className="mt-3 h-4 w-64" />
          <div className="my-6 h-px bg-ink-100" />
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="mt-5 h-5 w-36" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}

export interface HelpArticleViewProps {
  id: string;
}

/**
 * 帮助文章详情：标题、分类、发布时间、浏览量、HTML 正文与返回帮助中心入口。
 */
export function HelpArticleView({ id }: HelpArticleViewProps) {
  const numericId = Number(id);
  const validId = /^\d+$/.test(id) && Number.isSafeInteger(numericId) && numericId > 0;

  const articleQuery = useQuery({
    queryKey: queryKeys.helpArticle(id),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/help/articles/{id}', {
          params: { path: { id: numericId } },
        }),
      ),
    enabled: validId,
  });

  const article = articleQuery.data;

  if (!validId) {
    return (
      <div className="shop-container py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
        <ContentMissing
          icon="book-open"
          title="文章不存在或已下线"
          description="该帮助文章可能已下线或链接有误，返回帮助中心查看其他常见问题吧。"
          primaryHref="/help"
          primaryLabel="返回帮助中心"
          secondaryHref="/"
          secondaryLabel="返回首页"
        />
      </div>
    );
  }

  if (articleQuery.isLoading && !article) {
    return <ArticleSkeleton />;
  }

  if (articleQuery.isError && !article) {
    const notFound = articleQuery.error instanceof ApiError && articleQuery.error.status === 404;
    return (
      <div className="shop-container space-y-5 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
        <div className="mx-auto max-w-4xl space-y-4">
          <Link
            href="/help"
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="arrow-left" size={16} />
            返回帮助中心
          </Link>
          {notFound ? (
            <ContentMissing
              icon="book-open"
              title="文章不存在或已下线"
              description="该帮助文章可能已下线或链接有误，返回帮助中心查看其他常见问题吧。"
              primaryHref="/help"
              primaryLabel="返回帮助中心"
              secondaryHref="/"
              secondaryLabel="返回首页"
            />
          ) : (
            <>
              <ContentQueryError
                title="文章加载失败"
                message={getErrorMessage(articleQuery.error)}
                onRetry={() => void articleQuery.refetch()}
                retrying={articleQuery.isFetching}
              />
              <div className="text-center">
                <Link
                  href="/help"
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  <Icon name="arrow-left" size={14} />
                  返回帮助中心
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="shop-container py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
        <ContentMissing
          icon="book-open"
          title="文章不存在或已下线"
          description="该帮助文章可能已下线或链接有误，返回帮助中心查看其他常见问题吧。"
          primaryHref="/help"
          primaryLabel="返回帮助中心"
          secondaryHref="/"
          secondaryLabel="返回首页"
        />
      </div>
    );
  }

  const categoryHref = article.categoryId
    ? `/help?categoryId=${article.categoryId}`
    : '/help';

  return (
    <div className="shop-container py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <article className="mx-auto max-w-4xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="面包屑" className="flex min-w-0 items-center gap-1.5 text-xs text-ink-500">
            <Link
              href="/"
              className="shrink-0 rounded px-1 py-0.5 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              首页
            </Link>
            <Icon name="chevron-right" size={13} className="shrink-0 text-ink-300" />
            <Link
              href="/help"
              className="shrink-0 rounded px-1 py-0.5 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              帮助中心
            </Link>
            {article.categoryName ? (
              <>
                <Icon name="chevron-right" size={13} className="shrink-0 text-ink-300" />
                <Link
                  href={categoryHref}
                  className="truncate rounded px-1 py-0.5 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  {article.categoryName}
                </Link>
              </>
            ) : null}
          </nav>
          <Link
            href="/help"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="arrow-left" size={15} />
            返回帮助中心
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs sm:rounded-3xl">
          <div className="relative overflow-hidden border-b border-ink-100 bg-gradient-to-br from-brand-50 via-surface to-info-50 px-5 py-6 sm:px-8 sm:py-8 md:px-10">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 right-6 h-36 w-36 rounded-full bg-brand-200/35 blur-3xl"
            />
            <div className="relative flex flex-wrap items-center gap-2">
              <Link href={categoryHref}>
                <Tag tone="brand" variant="soft" icon="folder" className="transition-colors hover:bg-brand-100">
                  {article.categoryName || '帮助中心'}
                </Tag>
              </Link>
            </div>
            <h1 className="relative mt-3 text-xl leading-snug font-bold tracking-tight text-ink-900 sm:text-2xl md:text-3xl">
              {article.title}
            </h1>
            <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-500">
              {article.publishedAt ? (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="clock" size={14} />
                  发布于 {formatDateTime(article.publishedAt)}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <Icon name="eye" size={14} />
                {article.viewCount.toLocaleString('zh-CN')} 次浏览
              </span>
            </div>
          </div>

          {article.coverUrl ? (
            <div className="px-5 pt-5 sm:px-8 sm:pt-8 md:px-10">
              <img
                src={article.coverUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="max-h-80 w-full rounded-xl border border-ink-100 object-cover"
              />
            </div>
          ) : null}

          <div className="px-5 py-6 sm:px-8 sm:py-8 md:px-10">
            <RichContent html={article.content || ''} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 bg-ink-50/50 px-5 py-4 sm:px-8 md:px-10">
            <p className="text-[11px] leading-5 text-ink-400">
              以上内容未能解决您的问题？可查看更多帮助文章或前往商城公告了解最新安排。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={categoryHref}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                <Icon name="folder" size={14} />
                查看更多{article.categoryName ? `「${article.categoryName}」` : ''}文章
              </Link>
              <Link
                href="/help"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-3.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <Icon name="arrow-left" size={14} />
                返回帮助中心
              </Link>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

export default HelpArticleView;
