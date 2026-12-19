'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime, type Tone } from '@sylvie/shared';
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
import { queryKeys } from '@/lib/query-keys';
import { MemberPageHeader, MemberQueryError } from './ui';

const PAGE_SIZE = 10;

const TYPE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  type: number | undefined;
}> = [
  { value: 'all', label: '全部', type: undefined },
  { value: '0', label: '下单赠送', type: 0 },
  { value: '1', label: '消费抵扣', type: 1 },
  { value: '2', label: '退款扣回', type: 2 },
  { value: '3', label: '后台调整', type: 3 },
  { value: '4', label: '过期', type: 4 },
];

const TYPE_TONES: Record<number, Tone> = {
  0: 'success',
  1: 'warning',
  2: 'info',
  3: 'neutral',
  4: 'danger',
};

const TYPE_FALLBACK_LABELS: Record<number, string> = {
  0: '下单赠送',
  1: '消费抵扣',
  2: '退款扣回',
  3: '后台调整',
  4: '过期',
};

function PointsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs sm:p-6">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="mt-4 h-10 w-40" />
        <Skeleton className="mt-3 h-4 w-64" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-9 w-80 max-w-full" radius="xl" />
        <div className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs">
          {[0, 1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="flex items-center justify-between gap-4 border-b border-ink-100 py-3.5 last:border-b-0"
            >
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PointsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();

  const rawType = searchParams.get('type');
  const type =
    rawType !== null && /^[0-4]$/.test(rawType) ? Number.parseInt(rawType, 10) : undefined;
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

  const pointsQuery = useQuery({
    queryKey: queryKeys.memberPoints({ type: type ?? null, page, size: PAGE_SIZE }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/member/points', {
          params: {
            query: {
              page,
              size: PAGE_SIZE,
              ...(type !== undefined ? { type } : {}),
            },
          },
        }),
      ),
  });

  const data = pointsQuery.data;
  const logs = data?.page.list ?? [];
  const total = data?.page.total ?? 0;
  const currentPage = data?.page.page ?? page;
  const activeType = TYPE_OPTIONS.find((option) => option.type === type) ?? TYPE_OPTIONS[0];

  // 筛选/删除后当前页超出范围时自动回落，避免停留在空页
  useEffect(() => {
    if (!data) return;
    const totalCount = data.page.total;
    const size = data.page.size || PAGE_SIZE;
    if (totalCount === 0 && page > 1) {
      setQuery(type, 1);
      return;
    }
    const lastPage = Math.max(1, Math.ceil(totalCount / size));
    if (page > lastPage) {
      setQuery(type, lastPage);
    }
  }, [data, page, type, setQuery]);

  const handleTypeChange = (value: string) => {
    const option = TYPE_OPTIONS.find((item) => item.value === value);
    if (!option) return;
    setQuery(option.type, 1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page || nextPage < 1) return;
    setQuery(type, nextPage);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (pointsQuery.isLoading && !data) {
    return <PointsSkeleton />;
  }

  if (pointsQuery.isError && !data) {
    return (
      <div className="space-y-5">
        <MemberPageHeader title="我的积分" description="查看积分余额与收支明细" />
        <MemberQueryError
          title="积分信息加载失败"
          message={getErrorMessage(pointsQuery.error)}
          onRetry={() => {
            void pointsQuery.refetch().then((result) => {
              if (result.isError) toast.error(getErrorMessage(result.error));
            });
          }}
          retrying={pointsQuery.isFetching}
        />
      </div>
    );
  }

  const balance = data?.balance ?? 0;

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="我的积分"
        description="确认收货后按实付金额赠送积分，下单时可用积分抵扣现金（100 积分 = ¥1，以结算页为准）"
      />

      {/* 余额卡 */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-700 p-5 text-white shadow-card sm:rounded-3xl sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-white/10 blur-2xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/4 h-44 w-44 rounded-full bg-warning-200/30 blur-3xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80">
              <Icon name="star" size={14} />
              当前可用积分
            </p>
            <p className="mt-2 flex items-baseline gap-1.5">
              <span className="text-4xl leading-none font-bold tabular-nums sm:text-5xl">
                {balance.toLocaleString('zh-CN')}
              </span>
              <span className="text-sm text-white/75">积分</span>
            </p>
            <p className="mt-3 text-xs text-white/75">
              约可抵扣{' '}
              <strong className="font-semibold text-white">
                ¥{(Math.floor(balance / 100)).toLocaleString('zh-CN')}
              </strong>
              （按 100 积分 = ¥1 估算，实际以结算页为准）
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Icon name="sparkles" size={18} />
            </span>
            <div className="max-w-[11rem] text-[11px] leading-4 text-white/80">
              <p className="font-semibold text-white">积分小贴士</p>
              <p className="mt-0.5">订单完成后自动发放，退款扣回对应积分。</p>
            </div>
          </div>
        </div>
      </section>

      {/* 类型筛选 */}
      <section aria-label="积分流水筛选" className="space-y-3">
        <Tabs
          items={TYPE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
          value={activeType?.value ?? 'all'}
          onValueChange={handleTypeChange}
          variant="pill"
          size="sm"
          listClassName="max-w-full"
        />
      </section>

      {/* 流水列表 */}
      {pointsQuery.isFetching && !pointsQuery.isLoading ? (
        <p className="flex items-center gap-1.5 text-xs text-ink-500" role="status">
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          正在刷新积分流水…
        </p>
      ) : null}

      {pointsQuery.isError ? (
        <MemberQueryError
          title="积分流水刷新失败"
          message={getErrorMessage(pointsQuery.error)}
          onRetry={() => void pointsQuery.refetch()}
          retrying={pointsQuery.isFetching}
        />
      ) : logs.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="star"
            title={type !== undefined ? `暂无「${activeType?.label ?? ''}」积分流水` : '暂无积分流水'}
            description={
              type !== undefined
                ? '换个类型看看，或查看全部积分收支记录。'
                : '完成订单并确认收货后即可获得积分，快去挑选心仪好物吧。'
            }
            action={
              type !== undefined ? (
                <Button variant="outline" onClick={() => setQuery(undefined, 1)}>
                  查看全部类型
                </Button>
              ) : (
                <Button
                  onClick={() => router.push('/search')}
                  leftIcon={<Icon name="shopping-cart" size={15} />}
                >
                  去逛逛
                </Button>
              )
            }
          />
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <div className="hidden sm:grid sm:grid-cols-[150px_108px_minmax(0,1fr)_104px_96px] sm:items-center sm:gap-3 sm:border-b sm:border-ink-100 sm:bg-ink-50/60 sm:px-5 sm:py-3 sm:text-xs sm:font-medium sm:text-ink-500">
            <span>时间</span>
            <span>类型</span>
            <span>备注 / 业务单号</span>
            <span className="text-right">变动积分</span>
            <span className="text-right">余额</span>
          </div>

          <ul className="divide-y divide-ink-100">
            {logs.map((log) => {
              const positive = log.changeQty > 0;
              const negative = log.changeQty < 0;
              return (
                <li
                  key={log.id}
                  className="grid gap-2 px-4 py-4 sm:grid-cols-[150px_108px_minmax(0,1fr)_104px_96px] sm:items-center sm:gap-3 sm:px-5 sm:py-3.5"
                >
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <span className="text-xs text-ink-500 sm:text-sm sm:text-ink-700">
                      {formatDateTime(log.createdAt)}
                    </span>
                    <span
                      className={cn(
                        'text-base font-bold tabular-nums sm:hidden',
                        positive && 'text-success-600',
                        negative && 'text-danger-600',
                        !positive && !negative && 'text-ink-600',
                      )}
                    >
                      {positive ? '+' : ''}
                      {log.changeQty.toLocaleString('zh-CN')}
                    </span>
                  </div>

                  <div>
                    <StatusBadge
                      meta={{
                        label: log.typeText || TYPE_FALLBACK_LABELS[log.type] || '积分变动',
                        tone: TYPE_TONES[log.type] ?? 'neutral',
                        color: '#78716c',
                      }}
                      size="sm"
                    />
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs leading-5 text-ink-700 sm:text-sm">
                      {log.remark?.trim() || '—'}
                    </p>
                    {log.bizNo ? (
                      <p className="mt-0.5 truncate font-mono text-[11px] text-ink-400">
                        单号 {log.bizNo}
                      </p>
                    ) : null}
                  </div>

                  <div
                    className={cn(
                      'hidden text-right text-sm font-bold tabular-nums sm:block',
                      positive && 'text-success-600',
                      negative && 'text-danger-600',
                      !positive && !negative && 'text-ink-600',
                    )}
                  >
                    {positive ? '+' : ''}
                    {log.changeQty.toLocaleString('zh-CN')}
                  </div>

                  <div className="flex items-center justify-between text-xs text-ink-500 sm:block sm:text-right sm:text-sm">
                    <span className="sm:hidden">变动后余额</span>
                    <span className="font-medium text-ink-800 tabular-nums">
                      {log.balanceAfter.toLocaleString('zh-CN')}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {total > 0 ? (
            <div className="border-t border-ink-100 px-4 py-3.5 sm:px-5">
              <Pagination
                page={currentPage}
                pageSize={PAGE_SIZE}
                total={total}
                onChange={(nextPage) => handlePageChange(nextPage)}
                disabled={pointsQuery.isFetching}
              />
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}

export default PointsView;
