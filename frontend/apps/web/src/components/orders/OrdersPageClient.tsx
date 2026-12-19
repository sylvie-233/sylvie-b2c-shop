'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { ORDER_STATUS, cn, formatMoney, type OrderStatus } from '@sylvie/shared';
import {
  Button,
  ConfirmDialog,
  Icon,
  Pagination,
  Skeleton,
  Spinner,
  Tabs,
  useToast,
  type TabItem,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { LogisticsModal } from './LogisticsModal';
import { OrderCard, type OrderListItemDto } from './OrderCard';
import { orderCountsKey } from './order-utils';
import { useOrderMutations } from './use-order-mutations';

type OrderCountsResponse = ApiSchemas['OrderCountsResponse'];

const PAGE_SIZE = 10;

const STATUS_TABS: ReadonlyArray<{ value: string; status: OrderStatus | undefined; label: string }> = [
  { value: 'all', status: undefined, label: '全部' },
  { value: '0', status: 0, label: ORDER_STATUS[0].label },
  { value: '1', status: 1, label: ORDER_STATUS[1].label },
  { value: '2', status: 2, label: ORDER_STATUS[2].label },
  { value: '3', status: 3, label: ORDER_STATUS[3].label },
  { value: '4', status: 4, label: ORDER_STATUS[4].label },
  { value: '5', status: 5, label: ORDER_STATUS[5].label },
];

function buildOrdersUrl(status: OrderStatus | undefined, page: number): string {
  const params = new URLSearchParams();
  if (status !== undefined) params.set('status', String(status));
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/orders?${query}` : '/orders';
}

function parseStatusParam(raw: string | null): OrderStatus | undefined {
  if (raw === null || !/^[0-5]$/.test(raw)) return undefined;
  return Number(raw) as OrderStatus;
}

function parsePageParam(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, 10000);
}

function OrdersSkeleton() {
  return (
    <div className="mt-5 space-y-4" role="status" aria-label="订单列表加载中">
      {[0, 1, 2].map((card) => (
        <div key={card} className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3 sm:px-5">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-6 w-16" radius="full" />
          </div>
          <div className="space-y-4 px-4 py-4 sm:px-5">
            {[0, 1].map((row) => (
              <div key={row} className="flex gap-3">
                <Skeleton className="h-16 w-16 shrink-0" radius="xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-2/5" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-ink-100 px-4 py-3 sm:px-5">
            <Skeleton className="h-5 w-40" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-20" radius="lg" />
              <Skeleton className="h-8 w-20" radius="lg" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">正在加载订单…</span>
    </div>
  );
}

export function OrdersPageClient() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();

  const status = parseStatusParam(searchParams.get('status'));
  const page = parsePageParam(searchParams.get('page'));

  const [confirmState, setConfirmState] = useState<{
    type: 'cancel' | 'confirm';
    order: OrderListItemDto;
  } | null>(null);
  const [logisticsOrder, setLogisticsOrder] = useState<OrderListItemDto | null>(null);

  const { pending, cancelOrder, confirmOrder, extendOrder, rebuyOrder } = useOrderMutations();

  const countsQuery = useQuery({
    queryKey: orderCountsKey,
    queryFn: () => apiCall(portalClient.GET('/api/portal/orders/counts')),
    staleTime: 0,
  });

  const listQueryParams = useMemo(() => {
    const params: { status?: 0 | 1 | 2 | 3 | 4 | 5; page: number; size: number } = {
      page,
      size: PAGE_SIZE,
    };
    if (status !== undefined) params.status = status;
    return params;
  }, [status, page]);

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders(listQueryParams),
    queryFn: () =>
      apiCall(portalClient.GET('/api/portal/orders', { params: { query: listQueryParams } })),
    placeholderData: (previousData) => previousData,
    staleTime: 0,
  });

  const orders = ordersQuery.data?.list ?? [];
  const total = ordersQuery.data?.total ?? 0;
  const counts: OrderCountsResponse | undefined = countsQuery.data;

  const totalOrderCount = counts
    ? [0, 1, 2, 3, 4, 5].reduce((sum, key) => sum + (counts.status?.[String(key)] ?? 0), 0)
    : 0;

  const countForStatus = (target: OrderStatus | undefined): number => {
    if (!counts) return 0;
    if (target === undefined) return totalOrderCount;
    if (target === 5) return counts.status?.['5'] ?? counts.afterSale ?? 0;
    return counts.status?.[String(target)] ?? 0;
  };

  const activeTabValue = status === undefined ? 'all' : String(status);

  const tabItems: TabItem[] = useMemo(
    () =>
      STATUS_TABS.map((tab) => {
        const count = countForStatus(tab.status);
        return {
          value: tab.value,
          label: tab.label,
          badge:
            count > 0 ? (
              <span
                className={cn(
                  'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold tabular-nums',
                  tab.value === activeTabValue
                    ? 'bg-brand-500 text-white'
                    : 'bg-ink-100 text-ink-500',
                )}
              >
                {count > 99 ? '99+' : count}
              </span>
            ) : undefined,
        };
      }),
    [counts, totalOrderCount, activeTabValue],
  );

  useEffect(() => {
    if (!ordersQuery.data) return;
    if (ordersQuery.data.list.length === 0 && page > 1 && total > 0) {
      router.replace(buildOrdersUrl(status, 1), { scroll: false });
    }
  }, [ordersQuery.data, page, total, status, router]);

  const handleTabChange = (value: string) => {
    const nextStatus = value === 'all' ? undefined : (Number(value) as OrderStatus);
    router.replace(buildOrdersUrl(nextStatus, 1), { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page) return;
    router.replace(buildOrdersUrl(status, nextPage), { scroll: false });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    if (confirmState.type === 'cancel') {
      await cancelOrder(confirmState.order.orderNo);
    } else {
      await confirmOrder(confirmState.order.orderNo);
    }
  };

  const handleToast = (tone: 'success' | 'error', message: string) => {
    if (tone === 'success') toast.success(message);
    else toast.error(message);
  };

  const isInitialLoading = ordersQuery.isPending && !ordersQuery.data;
  const isRefreshing = ordersQuery.isFetching && Boolean(ordersQuery.data);

  const statusLabel = status === undefined ? '' : ORDER_STATUS[status].label;

  const emptyTitle = status === undefined ? '还没有订单' : `暂无${statusLabel}订单`;
  const emptyDescription =
    status === undefined
      ? '去挑选心仪的好物，下单后可在这里查看订单进度与物流信息。'
      : status === 0
        ? '当前没有待付款的订单，快去挑选好物吧。'
        : status === 1
          ? '当前没有待发货的订单，支付成功的订单会显示在这里。'
          : status === 2
            ? '当前没有待收货的订单，商家发货后可在这里查看物流。'
            : status === 3
              ? '当前没有已完成的订单，确认收货后可在这里评价晒单。'
              : status === 4
                ? '当前没有已取消的订单。'
                : '当前没有售后中的订单，如有售后可在订单详情中申请。';

  return (
    <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav aria-label="面包屑" className="mb-1 flex items-center gap-1 text-xs text-ink-400">
            <Link href="/" className="transition-colors hover:text-brand-600">
              首页
            </Link>
            <Icon name="chevron-right" size={12} />
            <span className="text-ink-600">我的订单</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">我的订单</h1>
          <p className="mt-1 text-sm text-ink-500">
            查看订单状态、物流进度，进行支付、取消、确认收货与再次购买。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/after-sales"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="undo" size={15} />
            售后 / 退款
          </Link>
          <Link
            href="/member"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="user" size={15} />
            个人中心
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
          <span className="hidden shrink-0 items-center gap-1.5 text-xs text-ink-400 sm:inline-flex" role="status">
            <Spinner size="xs" className="text-brand-500" />
            刷新中
          </span>
        ) : null}
      </div>

      {isInitialLoading ? (
        <OrdersSkeleton />
      ) : ordersQuery.isError && !ordersQuery.data ? (
        <div className="mt-6 rounded-2xl border border-danger-200 bg-danger-50/60 p-8 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs">
            <Icon name="alert-circle" size={26} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink-900">订单列表加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(ordersQuery.error)}</p>
          <Button
            className="mt-5"
            onClick={() => void ordersQuery.refetch()}
            loading={ordersQuery.isFetching}
            leftIcon={<Icon name="refresh" size={15} />}
          >
            重新加载
          </Button>
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="receipt"
            title={emptyTitle}
            description={emptyDescription}
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/search"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  去逛逛
                  <Icon name="arrow-right" size={15} />
                </Link>
                {status !== undefined ? (
                  <Button variant="outline" onClick={() => handleTabChange('all')}>
                    查看全部订单
                  </Button>
                ) : null}
              </div>
            }
          />
        </div>
      ) : (
        <>
          {ordersQuery.isError ? (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-2.5 text-xs text-warning-700"
            >
              <span className="flex items-center gap-1.5">
                <Icon name="alert-circle" size={14} />
                订单列表刷新失败：{getErrorMessage(ordersQuery.error)}
              </span>
              <button
                type="button"
                onClick={() => void ordersQuery.refetch()}
                className="font-semibold underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
              >
                重试
              </button>
            </div>
          ) : null}

          <div
            className={cn(
              'mt-4 space-y-4 transition-opacity duration-200',
              isRefreshing && ordersQuery.isPlaceholderData && 'opacity-60',
            )}
            aria-busy={isRefreshing || undefined}
          >
            {orders.map((order) => (
              <OrderCard
                key={order.orderNo}
                order={order}
                pending={pending}
                onCancel={(target) => setConfirmState({ type: 'cancel', order: target })}
                onConfirm={(target) => setConfirmState({ type: 'confirm', order: target })}
                onExtend={(target) => void extendOrder(target.orderNo)}
                onRebuy={(target) => void rebuyOrder(target.orderNo)}
                onLogistics={(target) => setLogisticsOrder(target)}
                onToast={handleToast}
              />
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

      <ConfirmDialog
        open={confirmState !== null}
        onClose={() => setConfirmState(null)}
        title={confirmState?.type === 'cancel' ? '确认取消订单？' : '确认已收到商品？'}
        description={
          confirmState?.type === 'cancel'
            ? '取消后订单将关闭，占用的库存、优惠券与积分会原路释放，且不可恢复。'
            : '确认收货后订单将完成，积分将随后发放；请确保已收到并检查商品。'
        }
        confirmText={confirmState?.type === 'cancel' ? '取消订单' : '确认收货'}
        cancelText={confirmState?.type === 'cancel' ? '再想想' : '取消'}
        tone={confirmState?.type === 'cancel' ? 'danger' : 'default'}
        onConfirm={handleConfirm}
      >
        {confirmState ? (
          <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-sm">
            <p className="font-medium text-ink-900">订单号：{confirmState.order.orderNo}</p>
            <p className="mt-1 text-xs text-ink-500">
              共 {confirmState.order.totalQuantity} 件商品，应付{' '}
              {formatMoney(confirmState.order.payAmount)}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>

      <LogisticsModal
        open={logisticsOrder !== null}
        orderNo={logisticsOrder?.orderNo ?? ''}
        onClose={() => setLogisticsOrder(null)}
      />
    </div>
  );
}

export default OrdersPageClient;
