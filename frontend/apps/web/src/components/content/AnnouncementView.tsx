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

function AnnouncementSkeleton() {
  return (
    <div className="shop-container py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-5 w-24" />
        <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-8 md:p-10">
          <Skeleton className="h-5 w-24" radius="full" />
          <Skeleton className="mt-4 h-8 w-3/4" />
          <Skeleton className="mt-3 h-4 w-52" />
          <div className="my-6 h-px bg-ink-100" />
          <div className="space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}

export interface AnnouncementViewProps {
  id: string;
}

/**
 * 公告详情页：标题、置顶标记、发布时间/生效时间、HTML 正文与返回首页入口。
 */
export function AnnouncementView({ id }: AnnouncementViewProps) {
  const numericId = Number(id);
  const validId = /^\d+$/.test(id) && Number.isSafeInteger(numericId) && numericId > 0;

  const announcementQuery = useQuery({
    queryKey: queryKeys.announcement(id),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/announcements/{id}', {
          params: { path: { id: numericId } },
        }),
      ),
    enabled: validId,
  });

  const announcement = announcementQuery.data;

  if (!validId) {
    return (
      <div className="shop-container py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
        <ContentMissing
          icon="megaphone"
          title="公告不存在或已下线"
          description="该公告可能已过期、被撤回或链接有误，返回首页查看最新商城动态吧。"
          primaryHref="/"
          primaryLabel="返回首页"
          secondaryHref="/help"
          secondaryLabel="前往帮助中心"
        />
      </div>
    );
  }

  if (announcementQuery.isLoading && !announcement) {
    return <AnnouncementSkeleton />;
  }

  if (announcementQuery.isError && !announcement) {
    const notFound = announcementQuery.error instanceof ApiError && announcementQuery.error.status === 404;
    return (
      <div className="shop-container space-y-5 py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
        <div className="mx-auto max-w-3xl space-y-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="arrow-left" size={16} />
            返回首页
          </Link>
          {notFound ? (
            <ContentMissing
              icon="megaphone"
              title="公告不存在或已下线"
              description="该公告可能已过期、被撤回或链接有误，返回首页查看最新商城动态吧。"
              primaryHref="/"
              primaryLabel="返回首页"
              secondaryHref="/help"
              secondaryLabel="前往帮助中心"
            />
          ) : (
            <>
              <ContentQueryError
                title="公告加载失败"
                message={getErrorMessage(announcementQuery.error)}
                onRetry={() => void announcementQuery.refetch()}
                retrying={announcementQuery.isFetching}
              />
              <div className="text-center">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  <Icon name="home" size={14} />
                  返回首页
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!announcement) {
    return (
      <div className="shop-container py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
        <ContentMissing
          icon="megaphone"
          title="公告不存在或已下线"
          description="该公告可能已过期、被撤回或链接有误，返回首页查看最新商城动态吧。"
          primaryHref="/"
          primaryLabel="返回首页"
          secondaryHref="/help"
          secondaryLabel="前往帮助中心"
        />
      </div>
    );
  }

  const startAt = announcement.startAt ? formatDateTime(announcement.startAt) : '';
  const endAt = announcement.endAt ? formatDateTime(announcement.endAt) : '';

  return (
    <div className="shop-container py-5 pb-24 sm:py-6 md:py-8 md:pb-12">
      <article className="mx-auto max-w-3xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="面包屑" className="flex items-center gap-1.5 text-xs text-ink-500">
            <Link
              href="/"
              className="rounded px-1 py-0.5 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              首页
            </Link>
            <Icon name="chevron-right" size={13} className="text-ink-300" />
            <span className="font-medium text-ink-800">商城公告</span>
          </nav>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="arrow-left" size={15} />
            返回首页
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs sm:rounded-3xl">
          <div className="relative overflow-hidden border-b border-ink-100 bg-gradient-to-br from-brand-50 via-surface to-warning-50 px-5 py-6 sm:px-8 sm:py-8 md:px-10">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 right-6 h-36 w-36 rounded-full bg-brand-200/35 blur-3xl"
            />
            <div className="relative flex flex-wrap items-center gap-2">
              <Tag tone="brand" variant="soft" icon="megaphone">
                商城公告
              </Tag>
              {announcement.isTop ? (
                <Tag tone="danger" variant="soft" icon="star">
                  置顶
                </Tag>
              ) : null}
            </div>
            <h1 className="relative mt-3 text-xl leading-snug font-bold tracking-tight text-ink-900 sm:text-2xl md:text-3xl">
              {announcement.title}
            </h1>
            <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-500">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="clock" size={14} />
                发布时间：{formatDateTime(announcement.createdAt) || '—'}
              </span>
              {startAt || endAt ? (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="info" size={14} />
                  生效时间：{startAt || '即时'} 至 {endAt || '长期'}
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-5 py-6 sm:px-8 sm:py-8 md:px-10">
            <RichContent html={announcement.content || ''} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 bg-ink-50/50 px-5 py-4 sm:px-8 md:px-10">
            <p className="text-[11px] leading-5 text-ink-400">
              如需了解购物、配送与售后问题，可前往帮助中心查看。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/help"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                <Icon name="book-open" size={14} />
                帮助中心
              </Link>
              <Link
                href="/"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-3.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <Icon name="home" size={14} />
                返回首页
              </Link>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

export default AnnouncementView;
