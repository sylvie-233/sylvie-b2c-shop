'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { apiCall } from '@sylvie/api-client';
import {
  AFTER_SALE_STATUS,
  cn,
  formatDateTime,
  formatMoney,
  yuanToCents,
  type AfterSaleStatus,
} from '@sylvie/shared';
import {
  Button,
  Icon,
  Pagination,
  Skeleton,
  Spinner,
  StatusBadge,
  Tabs,
  Tag,
  type TabItem,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getAfterSaleTypeMeta } from '@/components/orders/order-utils';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type AfterSaleListItemDto = ApiSchemas['AfterSaleListItemDto'];

const PAGE_SIZE = 10;

const STATUS_VALUES: ReadonlyArray<AfterSaleStatus> = [0, 1, 2, 3, 4, 5, 6, 7];

const STATUS_TABS: ReadonlyArray<{
  value: string;
  status: AfterSaleStatus | undefined;
  label: string;
}> = [
  { value: 'all', status: undefined, label: '全部' },
  ...STATUS_VALUES.map((status) => ({
    value: String(status),
    status,
    label: AFTER_SALE_STATUS[status].label,
  })),
];

function buildAfterSalesUrl(status: AfterSaleStatus | undefined, page: number): string {
  const params = new URLSearchParams();
  if (status !== undefined) params.set('status', String(status));
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/after-sales?${query}` : '/after-sales';
}

function parseStatusParam(raw: string | null): AfterSaleStatus | undefined {
  if (raw === null || !/^[0-7]$/.test(raw)) return undefined;
  return Number(raw) as AfterSaleStatus;
}

function parsePageParam(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, 10000);
}

function AfterSaleListSkeleton() {
  return (
    <div className="mt-4 space-y-3.5" role="status" aria-label="售后列表加载中">
      {[0, 1, 2].map((card) => (
        <div key={card} className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3 sm:px-5">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-6 w-16" radius="full" />
          </div>
          <div className="flex gap-3 px-4 py-4 sm:px-5">
            <Skeleton className="h-20 w-20 shrink-0" radius="xl" />
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-5 w-32" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">正在加载售后记录…</span>
    </div>
  );
}

function AfterSaleCard({ record }: { record: AfterSaleListItemDto }) {
  const typeMeta = getAfterSaleTypeMeta(record.type);
  const hasRefund = (() => {
    try {
      return yuanToCents(record.refundAmount) > 0;
    } catch {
      return false;
    }
  })();

  return (
    <article className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs transition-shadow hover:shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/40 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Link
            href={`/after-sales/${encodeURIComponent(record.afterSaleNo)}`}
            className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink-900 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="undo" size={14} className="text-ink-400" />
            {record.afterSaleNo}
          </Link>
          <Tag tone={typeMeta.tone} variant="soft" size="sm">
            {typeMeta.label}
          </Tag>
          {record.appealStatus === 1 ? (
            <Tag tone="warning" variant="soft" size="sm">
              已申诉
            </Tag>
          ) : null}
        </div>
        <StatusBadge map={AFTER_SALE_STATUS} value={record.status} size="sm" />
      </header>

      <div className="flex gap-3 px-4 py-4 sm:gap-4 sm:px-5">
        <Link
          href={`/after-sales/${encodeURIComponent(record.afterSaleNo)}`}
          className="block h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-ink-100 sm:h-24 sm:w-24"
          aria-label={`查看售后详情 ${record.productName}`}
        >
          {record.imageUrl ? (
            <img
              src={record.imageUrl}
              alt={record.productName}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-ink-300">
              <Icon name="package" size={28} />
            </span>
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                href={`/after-sales/${encodeURIComponent(record.afterSaleNo)}`}
                className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900 transition-colors hover:text-brand-600 sm:text-[15px]"
              >
                {record.productName}
              </Link>
              {record.skuName ? (
                <p className="mt-1 inline-flex max-w-full items-center truncate rounded-md bg-ink-100 px-2 py-0.5 text-[11px] leading-4 text-ink-600">
                  {record.skuName}
                </p>
              ) : null}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold text-brand-600 tabular-nums">
                {hasRefund ? formatMoney(record.refundAmount) : formatMoney(record.applyAmount)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-400">
                {hasRefund ? '退款金额' : '申请金额'}
              </p>
            </div>
          </div>

          <dl className="mt-2.5 grid gap-x-4 gap-y-1.5 text-xs text-ink-500 sm:grid-cols-2">
            <div className="flex items-center gap-1">
              <dt className="shrink-0">申请数量：</dt>
              <dd className="text-ink-700">{record.quantity} 件</dd>
            </div>
            <div className="flex min-w-0 items-center gap-1">
              <dt className="shrink-0">关联订单：</dt>
              <dd className="min-w-0">
                <Link
                  href={`/orders/${encodeURIComponent(record.orderNo)}`}
                  className="font-mono text-[11px] font-medium text-ink-700 underline-offset-2 transition-colors hover:text-brand-600 hover:underline"
                >
                  {record.orderNo}
                </Link>
              </dd>
            </div>
            <div className="flex items-center gap-1">
              <dt className="shrink-0">申请时间：</dt>
              <dd className="tabular-nums text-ink-700">{formatDateTime(record.createdAt)}</dd>
            </div>
            <div className="flex items-center gap-1">
              <dt className="shrink-0">更新时间：</dt>
              <dd className="tabular-nums text-ink-700">{formatDateTime(record.updatedAt)}</dd>
            </div>
            {record.reasonText ? (
              <div className="flex min-w-0 items-start gap-1 sm:col-span-2">
                <dt className="shrink-0">售后原因：</dt>
                <dd className="min-w-0 break-words text-ink-700">{record.reasonText}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 px-4 py-3 sm:px-5">
        <span className="text-[11px] text-ink-400">
          {record.status === 0
            ? '等待商家审核，审核通过后将按所选方式处理'
            : record.status === 1
              ? '请在规定时间内寄回商品并填写物流单号'
              : record.status === 2
                ? '商品已寄回，等待商家收货确认'
                : record.status === 3
                  ? '退款处理中，请耐心等待'
                  : record.status === 4
                    ? '商家已重新发货，请注意查收'
                    : record.status === 5
                      ? '售后已完成'
                      : record.status === 6
                        ? record.appealStatus === 0
                          ? '申请被拒绝，如有异议可在详情页申诉'
                          : '申诉已提交，等待重新审核'
                        : '售后单已关闭'}
        </span>
        <Link
          href={`/after-sales/${encodeURIComponent(record.afterSaleNo)}`}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-50 px-3 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          查看详情
          <Icon name="chevron-right" size={13} />
        </Link>
      </footer>
    </article>
  );
}

export function AfterSaleListClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const status = parseStatusParam(searchParams.get('status'));
  const page = parsePageParam(searchParams.get('page'));

  const listQueryParams = useMemo(() => {
    const params: { status?: number; page: number; size: number } = {
      page,
      size: PAGE_SIZE,
    };
    if (status !== undefined) params.status = status;
    return params;
  }, [status, page]);

  const listQuery = useQuery({
    queryKey: queryKeys.afterSales(listQueryParams),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/after-sales', {
          params: { query: listQueryParams },
        }),
      ),
    placeholderData: (previousData) => previousData,
    staleTime: 0,
  });

  const records = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const activeTabValue = status === undefined ? 'all' : String(status);

  const tabItems: TabItem[] = useMemo(
    () => STATUS_TABS.map((tab) => ({ value: tab.value, label: tab.label })),
    [],
  );

  useEffect(() => {
    if (!listQuery.data) return;
    if (listQuery.data.list.length === 0 && page > 1 && total > 0) {
      router.replace(buildAfterSalesUrl(status, 1), { scroll: false });
    }
  }, [listQuery.data, page, total, status, router]);

  const handleTabChange = (value: string) => {
    const nextStatus = value === 'all' ? undefined : (Number(value) as AfterSaleStatus);
    router.replace(buildAfterSalesUrl(nextStatus, 1), { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page) return;
    router.replace(buildAfterSalesUrl(status, nextPage), { scroll: false });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const isInitialLoading = listQuery.isPending && !listQuery.data;
  const isRefreshing = listQuery.isFetching && Boolean(listQuery.data);
  const statusLabel = status === undefined ? '' : AFTER_SALE_STATUS[status].label;

  return (
    <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav aria-label="面包屑" className="mb-1 flex items-center gap-1 text-xs text-ink-400">
            <Link href="/" className="transition-colors hover:text-brand-600">
              首页
            </Link>
            <Icon name="chevron-right" size={12} />
            <Link href="/member" className="transition-colors hover:text-brand-600">
              个人中心
            </Link>
            <Icon name="chevron-right" size={12} />
            <span className="text-ink-600">售后 / 退款</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">
            售后 / 退款
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            查看售后申请进度、寄回物流与退款结果；如有问题可在订单详情中申请售后。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/orders"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="receipt" size={15} />
            我的订单
          </Link>
          <Link
            href="/search"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="grid" size={15} />
            去逛逛
          </Link>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <Tabs
          items={tabItems}
          value={activeTabValue}
          onValueChange={handleTabChange}
          variant="line"
          size="md"
          listClassName="no-scrollbar"
          className="min-w-0"
        />
        {isRefreshing ? (
          <span
            className="hidden shrink-0 items-center gap-1.5 text-xs text-ink-400 sm:inline-flex"
            role="status"
          >
            <Spinner size="xs" className="text-brand-500" />
            刷新中
          </span>
        ) : null}
      </div>

      {isInitialLoading ? (
        <AfterSaleListSkeleton />
      ) : listQuery.isError && !listQuery.data ? (
        <div className="mt-6 rounded-2xl border border-danger-200 bg-danger-50/60 p-8 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs">
            <Icon name="alert-circle" size={26} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink-900">售后列表加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(listQuery.error)}</p>
          <Button
            className="mt-5"
            onClick={() => void listQuery.refetch()}
            loading={listQuery.isFetching}
            leftIcon={<Icon name="refresh" size={15} />}
          >
            重新加载
          </Button>
        </div>
      ) : records.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="undo"
            title={status === undefined ? '暂无售后记录' : `暂无${statusLabel}的售后记录`}
            description={
              status === undefined
                ? '订单支付后如商品出现质量问题或需要退换，可在订单详情页发起售后申请。'
                : '当前筛选条件下没有售后记录，可切换其他状态查看。'
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/orders"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  查看我的订单
                </Link>
                {status !== undefined ? (
                  <Button variant="outline" onClick={() => handleTabChange('all')}>
                    查看全部售后
                  </Button>
                ) : (
                  <Link
                    href="/search"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    去逛逛
                  </Link>
                )}
              </div>
            }
          />
        </div>
      ) : (
        <>
          {listQuery.isError ? (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-2.5 text-xs text-warning-700"
            >
              <span className="flex items-center gap-1.5">
                <Icon name="alert-circle" size={14} />
                售后列表刷新失败：{getErrorMessage(listQuery.error)}
              </span>
              <button
                type="button"
                onClick={() => void listQuery.refetch()}
                className="font-semibold underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
              >
                重试
              </button>
            </div>
          ) : null}

          <div
            className={cn(
              'mt-4 space-y-3.5 transition-opacity duration-200',
              isRefreshing && listQuery.isPlaceholderData && 'opacity-60',
            )}
            aria-busy={isRefreshing || undefined}
          >
            {records.map((record) => (
              <AfterSaleCard key={record.afterSaleNo} record={record} />
            ))}
          </div>

          {total > 0 ? (
            <div className="mt-6 rounded-2xl border border-ink-200/70 bg-surface px-4 py-3.5 shadow-xs">
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                onChange={(nextPage) => handlePageChange(nextPage)}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default AfterSaleListClient;
