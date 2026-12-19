'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime, type StatusMeta } from '@sylvie/shared';
import {
  Button,
  Icon,
  Pagination,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { memberKeys } from './query-keys';
import { MemberPageHeader, MemberQueryError } from './ui';

const PAGE_SIZE = 10;

type MessageItem = ApiSchemas['NotificationDto'];

const MESSAGE_TABS: ReadonlyArray<{ value: 'all' | '0' | '1' | '2'; label: string; type?: number }> = [
  { value: 'all', label: '全部' },
  { value: '0', label: '系统通知', type: 0 },
  { value: '1', label: '订单通知', type: 1 },
  { value: '2', label: '营销通知', type: 2 },
];

const MESSAGE_TYPE_META: Record<number, StatusMeta> = {
  0: { label: '系统通知', tone: 'info', color: '#2563eb' },
  1: { label: '订单通知', tone: 'brand', color: '#ea4a12' },
  2: { label: '营销通知', tone: 'warning', color: '#d97706' },
};

const MESSAGE_TYPE_FALLBACK: StatusMeta = {
  label: '平台消息',
  tone: 'neutral',
  color: '#78716c',
};

function getRelatedLink(
  message: MessageItem,
): { href: string; label: string } | null {
  const bizNo = (message.bizNo ?? '').trim();
  if (!bizNo) return null;
  if (message.bizType === 'order') {
    return { href: `/orders/${encodeURIComponent(bizNo)}`, label: '查看订单' };
  }
  if (message.bizType === 'after_sale') {
    return { href: `/after-sales/${encodeURIComponent(bizNo)}`, label: '查看售后' };
  }
  return null;
}

function MessagesSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-9 w-72 max-w-full" />
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-32" radius="xl" />
      </div>
      <div className="space-y-3">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-16" radius="full" />
                <Skeleton className="h-5 w-40" />
              </div>
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-2/3" />
            <div className="mt-4 flex justify-between border-t border-ink-100 pt-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-8 w-24" radius="xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MessagesView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const rawType = searchParams.get('type');
  const activeOption =
    MESSAGE_TABS.find((tab) => tab.value === rawType) ?? MESSAGE_TABS[0];
  const type = activeOption?.type;
  const parsedPage = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const setQuery = useCallback(
    (nextType: number | undefined, nextPage: number) => {
      const params = new URLSearchParams();
      if (nextType !== undefined) params.set('type', String(nextType));
      if (nextPage > 1) params.set('page', String(nextPage));
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router],
  );

  const messagesQuery = useQuery({
    queryKey: queryKeys.memberMessages({ type: type ?? null, page, size: PAGE_SIZE }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/member/messages', {
          params: {
            query: {
              page,
              size: PAGE_SIZE,
              ...(type !== undefined ? { type: String(type) } : {}),
            },
          },
        }),
      ),
  });

  const unreadQuery = useQuery({
    queryKey: memberKeys.unreadCount,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/messages/unread-count')),
  });

  const [markingId, setMarkingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const data = messagesQuery.data;
  const messages = data?.list ?? [];
  const total = data?.total ?? 0;
  const currentPage = data?.page ?? page;
  const unreadCount = unreadQuery.data?.count ?? 0;
  const activeTabValue = activeOption?.value ?? 'all';
  const activeLabel = activeOption?.label ?? '全部';

  // 列表变化后若当前页超出范围则自动回落
  useEffect(() => {
    if (!data) return;
    const totalCount = data.total;
    const size = data.size || PAGE_SIZE;
    if (totalCount === 0 && page > 1) {
      setQuery(type, 1);
      return;
    }
    const lastPage = Math.max(1, Math.ceil(totalCount / size));
    if (page > lastPage) setQuery(type, lastPage);
  }, [data, page, type, setQuery]);

  const refreshMessages = async () => {
    await queryClient.invalidateQueries({ queryKey: memberKeys.messagesRoot });
  };

  const markRead = async (message: MessageItem) => {
    if (message.isRead || markingId !== null || markingAll) return;
    setMarkingId(message.id);
    try {
      await apiCall(
        portalClient.POST('/api/portal/member/messages/{id}/read', {
          params: { path: { id: message.id } },
        }),
      );
      await refreshMessages();
      toast.success('已标为已读');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setMarkingId(null);
    }
  };

  const markReadOnNavigate = (message: MessageItem) => {
    if (message.isRead) return;
    void apiCall(
      portalClient.POST('/api/portal/member/messages/{id}/read', {
        params: { path: { id: message.id } },
      }),
    )
      .then(() => refreshMessages())
      .catch(() => undefined);
  };

  const handleReadAll = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await apiCall(portalClient.POST('/api/portal/member/messages/read-all'));
      await refreshMessages();
      toast.success('已将全部消息标为已读');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setMarkingAll(false);
    }
  };

  if (messagesQuery.isLoading && !data) {
    return <MessagesSkeleton />;
  }

  if (messagesQuery.isError && !data) {
    return (
      <div className="space-y-5">
        <MemberPageHeader title="消息中心" description="接收订单、售后与平台活动通知" />
        <MemberQueryError
          title="消息加载失败"
          message={getErrorMessage(messagesQuery.error)}
          onRetry={() => void messagesQuery.refetch()}
          retrying={messagesQuery.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="消息中心"
        description="订单进度、售后处理与平台活动通知都会集中显示在这里"
      />

      <Tabs
        items={MESSAGE_TABS.map((tab) => ({ value: tab.value, label: tab.label }))}
        value={activeTabValue}
        onValueChange={(value) => {
          const option = MESSAGE_TABS.find((tab) => tab.value === value);
          if (option) setQuery(option.type, 1);
        }}
        variant="line"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200/70 bg-surface px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 sm:text-sm">
          <span>
            {activeLabel}消息共 <strong className="font-semibold text-ink-900">{total}</strong> 条
          </span>
          {unreadQuery.isSuccess ? (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
                unreadCount > 0
                  ? 'bg-danger-50 text-danger-700 ring-1 ring-danger-100'
                  : 'bg-ink-100 text-ink-500',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  unreadCount > 0 ? 'bg-danger-500' : 'bg-ink-400',
                )}
              />
              {unreadCount > 0 ? `${unreadCount} 条未读` : '全部已读'}
            </span>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          loading={markingAll}
          disabled={markingAll || (unreadQuery.isSuccess && unreadCount === 0)}
          onClick={() => void handleReadAll()}
          leftIcon={!markingAll ? <Icon name="check-circle" size={14} /> : undefined}
        >
          全部标为已读
        </Button>
      </div>

      {messagesQuery.isError ? (
        <MemberQueryError
          title="消息列表刷新失败"
          message={getErrorMessage(messagesQuery.error)}
          onRetry={() => void messagesQuery.refetch()}
          retrying={messagesQuery.isFetching}
        />
      ) : messages.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          {type !== undefined ? (
            <EmptyBlock
              icon="bell"
              title={`暂无${activeLabel}`}
              description="该分类下暂时没有消息，可切换其他分类查看。"
              action={
                <Button variant="outline" onClick={() => setQuery(undefined, 1)}>
                  查看全部消息
                </Button>
              }
            />
          ) : (
            <EmptyBlock
              icon="bell"
              title="暂无消息"
              description="当您下单、支付、收货或收到平台活动时，消息会显示在这里。"
              actionLabel="去逛逛"
              actionHref="/search"
            />
          )}
        </div>
      ) : (
        <ul className={cn('space-y-3', messagesQuery.isFetching && 'opacity-85')}>
          {messages.map((message) => {
            const typeMeta = MESSAGE_TYPE_META[message.type] ?? MESSAGE_TYPE_FALLBACK;
            const related = getRelatedLink(message);
            const isUnread = !message.isRead;
            const isMarking = markingId === message.id;
            return (
              <li key={message.id}>
                <article
                  className={cn(
                    'rounded-2xl border p-4 shadow-xs transition-colors sm:p-5',
                    isUnread
                      ? 'border-brand-200 bg-brand-50/40'
                      : 'border-ink-200/70 bg-surface',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {isUnread ? (
                        <span
                          aria-label="未读"
                          title="未读"
                          className="inline-block h-2 w-2 shrink-0 rounded-full bg-danger-500"
                        />
                      ) : null}
                      <StatusBadge meta={typeMeta} size="sm" dot={false} />
                      <h3
                        className={cn(
                          'min-w-0 text-sm leading-snug sm:text-base',
                          isUnread
                            ? 'font-bold text-ink-900'
                            : 'font-medium text-ink-700',
                        )}
                      >
                        {message.title}
                      </h3>
                    </div>
                    <time
                      dateTime={message.createdAt}
                      className="shrink-0 text-[11px] text-ink-400 tabular-nums"
                    >
                      {formatDateTime(message.createdAt)}
                    </time>
                  </div>

                  <p
                    className={cn(
                      'mt-2.5 text-xs leading-6 whitespace-pre-line sm:text-sm',
                      isUnread ? 'text-ink-700' : 'text-ink-600',
                    )}
                  >
                    {message.content}
                  </p>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100/80 pt-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-400">
                      {isUnread ? (
                        <span className="inline-flex items-center gap-1 font-medium text-danger-600">
                          <Icon name="circle" size={8} />
                          未读消息
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Icon name="check-circle" size={12} />
                          {message.readAt ? `已读于 ${formatDateTime(message.readAt)}` : '已读'}
                        </span>
                      )}
                      {message.bizNo ? (
                        <span className="font-mono">单号 {message.bizNo}</span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread ? (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={isMarking}
                          disabled={(markingId !== null && !isMarking) || markingAll}
                          onClick={() => void markRead(message)}
                          leftIcon={
                            !isMarking ? <Icon name="check" size={13} /> : undefined
                          }
                        >
                          标为已读
                        </Button>
                      ) : null}
                      {related ? (
                        <Link
                          href={related.href}
                          onClick={() => markReadOnNavigate(message)}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-brand-500 px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                        >
                          {related.label}
                          <Icon name="arrow-right" size={13} />
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      {total > 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface px-4 py-3.5 shadow-xs">
          <Pagination
            page={currentPage}
            pageSize={data?.size || PAGE_SIZE}
            total={total}
            onChange={(nextPage) => {
              if (nextPage === page) return;
              setQuery(type, nextPage);
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            disabled={messagesQuery.isFetching}
          />
        </div>
      ) : null}
    </div>
  );
}

export default MessagesView;
