'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiCall, ApiError } from '@sylvie/api-client';
import { Icon, Skeleton, useToast } from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { FloorRenderer } from '@/components/home/FloorRenderer';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { ContentMissing, ContentQueryError } from './ui';


function TopicShareButton({ title, description }: { title: string; description?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const handleShare = async () => {
    if (busy) return;
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title, text: description, url });
        return;
      }
      setBusy(true);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success('专题链接已复制，快去分享吧');
      } else {
        toast.info('请复制浏览器地址栏链接分享给好友');
      }
    } catch {
      // 用户取消系统分享时忽略
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={() => void handleShare()}
      disabled={busy}
      className="absolute top-4 right-4 z-10 inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25 disabled:opacity-60"
    >
      <Icon name="copy" size={14} />
      分享专题
    </button>
  );
}

function TopicSkeleton() {
  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      <Skeleton className="h-5 w-36" />
      <div className="relative flex min-h-[220px] flex-col justify-end overflow-hidden rounded-2xl bg-ink-200/60 p-5 sm:min-h-[280px] sm:rounded-3xl sm:p-8">
        <Skeleton className="h-4 w-20" radius="full" />
        <Skeleton className="mt-3 h-9 w-56 max-w-full" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      </div>
      <div className="space-y-6">
        {[0, 1].map((floor) => (
          <div key={floor} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-6 w-1" radius="full" />
              <Skeleton className="h-6 w-32" />
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-72 w-full" radius="xl" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface TopicViewProps {
  code: string;
}

/**
 * 专题页：Hero（封面 / 标题 / 分享描述）+ 复用首页 FloorRenderer 渲染专题楼层。
 */
export function TopicView({ code }: TopicViewProps) {
  const topicQuery = useQuery({
    queryKey: queryKeys.topic(code),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/topics/{code}', {
          params: { path: { code } },
        }),
      ),
    enabled: Boolean(code),
  });

  const topic = topicQuery.data;

  if (topicQuery.isLoading && !topic) {
    return <TopicSkeleton />;
  }

  if (topicQuery.isError && !topic) {
    const notFound = topicQuery.error instanceof ApiError && topicQuery.error.status === 404;
    return (
      <div className="shop-container space-y-5 py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
        {notFound ? (
          <ContentMissing
            icon="sparkles"
            title="专题不存在或已下线"
            description="该专题可能已下线或链接有误，去首页看看其他精选专题与好物吧。"
            primaryHref="/"
            primaryLabel="返回首页"
            secondaryHref="/search"
            secondaryLabel="逛逛全部商品"
          />
        ) : (
          <div className="mx-auto max-w-xl space-y-4">
            <ContentQueryError
              title="专题加载失败"
              message={getErrorMessage(topicQuery.error)}
              onRetry={() => void topicQuery.refetch()}
              retrying={topicQuery.isFetching}
            />
            <div className="text-center">
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
              >
                <Icon name="arrow-left" size={14} />
                返回首页
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="shop-container py-8 pb-24 sm:py-10 md:py-14 md:pb-14">
        <ContentMissing
          icon="sparkles"
          title="专题不存在或已下线"
          description="该专题可能已下线或链接有误，去首页看看其他精选专题与好物吧。"
          primaryHref="/"
          primaryLabel="返回首页"
          secondaryHref="/search"
          secondaryLabel="逛逛全部商品"
        />
      </div>
    );
  }

  const coverUrl = topic.coverUrl?.trim();
  const floors = topic.floors ?? [];
  const title = topic.title || topic.shareTitle || '精选专题';
  const subtitle = topic.shareDesc?.trim();

  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      {/* 面包屑 */}
      <nav aria-label="面包屑" className="flex items-center gap-1.5 text-xs text-ink-500">
        <Link
          href="/"
          className="rounded px-1 py-0.5 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          首页
        </Link>
        <Icon name="chevron-right" size={13} className="text-ink-300" />
        <span>专题</span>
        <Icon name="chevron-right" size={13} className="text-ink-300" />
        <span className="truncate font-medium text-ink-800">{title}</span>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-ink-900 text-white shadow-card sm:rounded-3xl">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            loading="eager"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover opacity-60"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/55 to-ink-950/15"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 right-10 h-56 w-56 rounded-full bg-white/10 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/4 h-56 w-56 rounded-full bg-brand-400/25 blur-3xl"
        />

        <TopicShareButton title={title} description={subtitle} />
        <div className="relative flex min-h-[220px] flex-col justify-end p-5 sm:min-h-[280px] sm:p-8 lg:p-10">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-wider text-white/90 uppercase backdrop-blur-sm">
              <Icon name="sparkles" size={13} />
              FEATURED TOPIC
            </span>
            <h1 className="mt-3 text-2xl leading-tight font-bold tracking-tight sm:text-3xl lg:text-4xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2.5 max-w-xl text-sm leading-6 text-white/85 sm:text-base">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* 专题楼层（复用首页 FloorRenderer） */}
      {floors.length > 0 ? (
        <div className="space-y-6 sm:space-y-8 md:space-y-10">
          {floors.map((floor) => (
            <FloorRenderer key={floor.id} floor={floor} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="sparkles"
            title="专题内容准备中"
            description="运营同学正在精心布置这个专题，先去看看其他精选好物吧。"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link
                  href="/search"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  去逛逛
                </Link>
                <Link
                  href="/"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  返回首页
                </Link>
              </div>
            }
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs text-ink-500">
        <Link
          href="/"
          className="inline-flex items-center gap-1 font-medium text-brand-600 hover:text-brand-700"
        >
          <Icon name="arrow-left" size={13} />
          返回首页
        </Link>
        <span aria-hidden="true" className="text-ink-300">
          ·
        </span>
        <Link href="/search" className="hover:text-brand-600">
          逛逛全部商品
        </Link>
        <span aria-hidden="true" className="text-ink-300">
          ·
        </span>
        <Link href="/activities" className="hover:text-brand-600">
          限时活动
        </Link>
      </div>
    </div>
  );
}

export default TopicView;
