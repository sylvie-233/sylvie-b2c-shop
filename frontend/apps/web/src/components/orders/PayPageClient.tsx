'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiCall } from '@sylvie/api-client';
import { PAYMENT_STATUS, PAY_STATUS, cn, formatDateTime, formatMoney } from '@sylvie/shared';
import {
  Button,
  ConfirmDialog,
  Countdown,
  Icon,
  PriceText,
  Skeleton,
  Spinner,
  StatusBadge,
  Tag,
  useToast,
  type IconName,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { trackOrderEvent } from '@/lib/traffic';
import { queryKeys } from '@/lib/query-keys';
import { MockQrPlaceholder } from './MockQrPlaceholder';
import { PAYMENT_CHANNEL_LABELS, formatSpecs, joinAddress } from './order-utils';
import { useOrderMutations } from './use-order-mutations';

type PaymentDto = ApiSchemas['PaymentDto'];

const ORDER_NOT_FOUND_CODE = 40001;
const ORDER_NOT_BELONG_CODE = 40005;

interface PayChannelOption {
  value: 1 | 2;
  label: string;
  description: string;
  icon: IconName;
  iconClass: string;
}

const CHANNEL_OPTIONS: ReadonlyArray<PayChannelOption> = [
  {
    value: 1,
    label: '微信支付',
    description: '使用微信扫码完成支付',
    icon: 'message-square',
    iconClass: 'bg-success-50 text-success-600',
  },
  {
    value: 2,
    label: '支付宝',
    description: '使用支付宝扫码完成支付',
    icon: 'wallet',
    iconClass: 'bg-info-50 text-info-600',
  },
];

const OUTLINE_LINK_CLASS =
  'inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none';

const OUTLINE_SM_LINK_CLASS =
  'inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none';

const OUTLINE_XS_LINK_CLASS =
  'inline-flex h-8 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-3 text-xs font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none';

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right text-ink-800">{children}</dd>
    </div>
  );
}

function PaySkeleton() {
  return (
    <div
      className="shop-container py-6 md:py-8"
      role="status"
      aria-live="polite"
      aria-label="支付页面加载中"
    >
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-4 h-6 w-36" />
      <div className="mt-5 rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2.5">
            <Skeleton className="h-4 w-52" />
            <Skeleton className="h-8 w-40" />
          </div>
          <Skeleton className="h-9 w-48" radius="lg" />
        </div>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
          <Skeleton className="h-5 w-28" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-16 w-full" radius="xl" />
            <Skeleton className="h-16 w-full" radius="xl" />
          </div>
          <Skeleton className="mt-5 h-12 w-full" radius="xl" />
        </div>
        <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-card">
          <Skeleton className="h-5 w-24" />
          <div className="mt-4 space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex justify-between gap-4">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">正在加载支付信息…</span>
    </div>
  );
}

function PaySteps() {
  return (
    <ol className="hidden items-center gap-1.5 text-xs sm:flex" aria-label="下单流程">
      <li className="inline-flex items-center gap-1.5 text-ink-500">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-success-500 text-white">
          <Icon name="check" size={12} strokeWidth={3} />
        </span>
        确认订单
      </li>
      <Icon name="chevron-right" size={13} className="text-ink-300" />
      <li className="inline-flex items-center gap-1.5 font-semibold text-brand-600">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[11px] text-white">
          2
        </span>
        支付订单
      </li>
      <Icon name="chevron-right" size={13} className="text-ink-300" />
      <li className="inline-flex items-center gap-1.5 text-ink-400">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink-100 text-[11px] text-ink-500">
          3
        </span>
        完成
      </li>
    </ol>
  );
}

export function PayPageClient() {
  const params = useParams<{ orderNo: string }>();
  const rawOrderNo = params?.orderNo;
  const orderNo = typeof rawOrderNo === 'string' ? rawOrderNo : (rawOrderNo?.[0] ?? '');
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const { pending, cancelOrder, rebuyOrder } = useOrderMutations();

  const [channel, setChannel] = useState<1 | 2>(1);
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [payingMock, setPayingMock] = useState(false);
  const [checking, setChecking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const restoredPaymentRef = useRef(false);
  const navigatingRef = useRef(false);

  const orderQuery = useQuery({
    queryKey: queryKeys.order(orderNo),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/orders/{no}', {
          params: { path: { no: orderNo } },
        }),
      ),
    enabled: Boolean(orderNo),
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.orderStatus === 0 ? 2000 : false),
  });
  const order = orderQuery.data;

  // 订单号切换时重置本地收银台状态
  useEffect(() => {
    setChannel(1);
    setPayment(null);
    setCreatingPayment(false);
    setPayingMock(false);
    setChecking(false);
    setActionError(null);
    setDeadlinePassed(false);
    setConfirmCancelOpen(false);
    restoredPaymentRef.current = false;
    navigatingRef.current = false;
  }, [orderNo]);

  // 若订单已存在待支付支付单（例如刷新或从订单详情再次进入），恢复收银台
  useEffect(() => {
    if (!order || order.orderStatus !== 0 || payment || restoredPaymentRef.current) return;
    const pendingPaymentNo =
      order.payment && order.payment.status === 0 ? order.payment.paymentNo : null;
    if (!pendingPaymentNo) return;
    restoredPaymentRef.current = true;
    void (async () => {
      try {
        const detail = await apiCall(
          portalClient.GET('/api/portal/payments/{no}', {
            params: { path: { no: pendingPaymentNo } },
          }),
        );
        if (detail.status === 0) {
          setPayment(detail);
          setChannel(detail.channel === 2 ? 2 : 1);
        }
      } catch {
        // 恢复旧支付单失败时允许用户重新发起支付
      }
    })();
  }, [order, payment]);

  // 订单状态一旦不为待支付/已取消，自动跳转订单详情（已支付带 ?paid=1 展示成功提示）
  useEffect(() => {
    if (!order) return;
    if (order.orderStatus === 0 || order.orderStatus === 4) return;
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    const paid = order.payStatus === 1 || order.payStatus === 3;
    if (paid) trackOrderEvent(3, order.orderNo);
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: ['order-counts'] });
    router.replace(`/orders/${encodeURIComponent(order.orderNo)}${paid ? '?paid=1' : ''}`);
  }, [order, router, queryClient]);

  const handleCreatePayment = async (): Promise<void> => {
    if (!order || creatingPayment || order.orderStatus !== 0) return;
    setCreatingPayment(true);
    setActionError(null);
    try {
      const created = await apiCall(
        portalClient.POST('/api/portal/payments', {
          body: { orderNo: order.orderNo, channel, tradeType: 0 },
        }),
      );
      setPayment(created);
      setChannel(created.channel === 2 ? 2 : 1);
      if (created.status === 1) {
        toast.success('支付成功，正在确认订单状态');
        void orderQuery.refetch();
      } else if (created.status === 2) {
        toast.warning('支付单已关闭，请重新发起支付');
      }
    } catch (error) {
      const message = getErrorMessage(error);
      setActionError(message);
      toast.error(message);
      void orderQuery.refetch();
    } finally {
      setCreatingPayment(false);
    }
  };

  const handleMockPay = async (): Promise<void> => {
    if (!payment || payingMock) return;
    if (payment.status !== 0) return;
    setPayingMock(true);
    setActionError(null);
    try {
      const paid = await apiCall(
        portalClient.POST('/api/portal/payments/{no}/mock-pay', {
          params: { path: { no: payment.paymentNo } },
        }),
      );
      setPayment(paid);
      toast.success('模拟支付成功，正在确认订单状态');
      await orderQuery.refetch();
    } catch (error) {
      const message = getErrorMessage(error);
      setActionError(message);
      toast.error(message);
      await orderQuery.refetch();
    } finally {
      setPayingMock(false);
    }
  };

  const handleCheckPayment = async (): Promise<void> => {
    if (!payment || checking) return;
    setChecking(true);
    setActionError(null);
    try {
      const latest = await apiCall(
        portalClient.POST('/api/portal/payments/{no}/query', {
          params: { path: { no: payment.paymentNo } },
        }),
      );
      setPayment(latest);
      if (latest.status === 1) {
        toast.success('支付成功，正在确认订单状态');
      } else if (latest.status === 2) {
        toast.warning('支付单已关闭，请重新发起支付');
      } else {
        toast.info('暂未查询到支付结果，请稍候重试');
      }
      await orderQuery.refetch();
    } catch (error) {
      const message = getErrorMessage(error);
      setActionError(message);
      toast.error(message);
    } finally {
      setChecking(false);
    }
  };

  const handleChannelChange = (nextChannel: 1 | 2) => {
    if (nextChannel === channel) return;
    setChannel(nextChannel);
    setActionError(null);
    restoredPaymentRef.current = true;
    if (payment && payment.channel !== nextChannel) {
      setPayment(null);
    }
  };

  const handleCancelOrder = async (): Promise<void> => {
    await cancelOrder(orderNo);
    setPayment(null);
  };

  const handleRebuy = async (): Promise<void> => {
    const result = await rebuyOrder(orderNo);
    if (result && result.addedCount > 0) {
      router.push('/cart');
    }
  };

  if (!orderNo) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="receipt"
            title="订单号缺失"
            description="请从「我的订单」中进入待支付订单。"
            actionLabel="返回我的订单"
            actionHref="/orders"
          />
        </div>
      </div>
    );
  }

  if (orderQuery.isPending && !order) {
    return <PaySkeleton />;
  }

  if (orderQuery.isError && !order) {
    const isNotFound =
      orderQuery.error instanceof ApiError &&
      (orderQuery.error.code === ORDER_NOT_FOUND_CODE ||
        orderQuery.error.code === ORDER_NOT_BELONG_CODE);
    if (isNotFound) {
      return (
        <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
          <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
            <EmptyBlock
              icon="receipt"
              title="订单不存在或无权查看"
              description="该订单可能已被删除，或不属于当前登录账号。"
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/orders"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    返回我的订单
                  </Link>
                  <Link href="/search" className={OUTLINE_LINK_CLASS}>
                    去逛逛
                  </Link>
                </div>
              }
            />
          </div>
        </div>
      );
    }
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        <div className="rounded-2xl border border-danger-200 bg-danger-50/60 p-8 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-danger-600 shadow-xs">
            <Icon name="alert-circle" size={26} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink-900">订单信息加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(orderQuery.error)}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button
              onClick={() => void orderQuery.refetch()}
              loading={orderQuery.isFetching}
              leftIcon={<Icon name="refresh" size={15} />}
            >
              重新加载
            </Button>
            <Link href="/orders" className={OUTLINE_LINK_CLASS}>
              返回我的订单
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!order) {
    return <PaySkeleton />;
  }

  const topBar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <nav aria-label="面包屑" className="flex items-center gap-1 text-xs text-ink-400">
        <Link href="/" className="transition-colors hover:text-brand-600">
          首页
        </Link>
        <Icon name="chevron-right" size={12} />
        <Link href="/orders" className="transition-colors hover:text-brand-600">
          我的订单
        </Link>
        <Icon name="chevron-right" size={12} />
        <span className="text-ink-600">订单支付</span>
      </nav>
      <Link href="/orders" className={OUTLINE_SM_LINK_CLASS}>
        <Icon name="arrow-left" size={15} />
        返回我的订单
      </Link>
    </div>
  );

  // 已取消订单
  if (order.orderStatus === 4) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {topBar}
        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <div className="border-b border-ink-100 bg-ink-50/60 px-5 py-8 text-center sm:px-8">
            <span className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-surface text-ink-500 shadow-xs ring-1 ring-ink-200">
              <Icon name="x-circle" size={30} />
            </span>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
              订单已取消
            </h1>
            <p className="mt-1.5 text-sm text-ink-500">
              订单已关闭，无法继续支付。如已支付款项将按原路退回，请留意到账通知。
            </p>
          </div>
          <div className="mx-auto max-w-xl px-5 py-5 sm:px-8">
            <dl className="space-y-2.5">
              <InfoRow label="订单号">
                <span className="font-mono text-xs font-semibold text-ink-800">
                  {order.orderNo}
                </span>
              </InfoRow>
              <InfoRow label="应付金额">
                <span className="font-semibold text-ink-900 tabular-nums">
                  {formatMoney(order.payAmount)}
                </span>
              </InfoRow>
              <InfoRow label="下单时间">
                <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>
              </InfoRow>
              {order.cancelledAt ? (
                <InfoRow label="取消时间">
                  <span className="tabular-nums">{formatDateTime(order.cancelledAt)}</span>
                </InfoRow>
              ) : null}
              {order.cancelReason ? (
                <InfoRow label="取消原因">{order.cancelReason}</InfoRow>
              ) : null}
              {order.payStatus !== 0 ? (
                <InfoRow label="支付状态">
                  <StatusBadge map={PAY_STATUS} value={order.payStatus} size="sm" />
                </InfoRow>
              ) : null}
            </dl>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {order.items.length > 0 ? (
                <Button
                  size="lg"
                  loading={pending === `rebuy:${orderNo}`}
                  disabled={pending !== null}
                  onClick={() => void handleRebuy()}
                  leftIcon={pending !== `rebuy:${orderNo}` ? <Icon name="rotate-ccw" size={16} /> : undefined}
                >
                  重新下单
                </Button>
              ) : null}
              <Link
                href={`/orders/${encodeURIComponent(order.orderNo)}`}
                className={OUTLINE_LINK_CLASS}
              >
                查看订单详情
              </Link>
              <Link href="/orders" className={OUTLINE_LINK_CLASS}>
                返回我的订单
              </Link>
            </div>
            <p className="mt-3 text-center text-xs leading-5 text-ink-400">
              点击「重新下单」会将订单商品加入购物车，失效或不可购买的商品将被跳过。
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 已支付/其他状态：等待自动跳转
  if (order.orderStatus !== 0) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        {topBar}
        <div className="mt-5 rounded-2xl border border-ink-200/70 bg-surface p-8 text-center shadow-xs">
          <Spinner size="lg" className="mx-auto text-brand-500" />
          <h1 className="mt-4 text-lg font-semibold text-ink-900">订单状态已更新</h1>
          <p className="mt-1.5 text-sm text-ink-500">正在前往订单详情，请稍候…</p>
          <Link
            href={`/orders/${encodeURIComponent(order.orderNo)}`}
            className={`${OUTLINE_LINK_CLASS} mt-5`}
          >
            立即查看订单详情
          </Link>
        </div>
      </div>
    );
  }

  // 待支付
  const totalQuantity = order.items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  const deadlineMs = order.payDeadline ? new Date(order.payDeadline).getTime() : NaN;
  const paymentExpired =
    deadlinePassed || (Number.isFinite(deadlineMs) && deadlineMs <= Date.now());
  const busyAny = pending !== null;
  const cancelPending = pending === `cancel:${orderNo}`;

  const paymentStatus = payment?.status ?? null;

  return (
    <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
      {topBar}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">订单支付</h1>
          <p className="mt-1 text-sm text-ink-500">
            请在有效期内完成支付，支付成功后将自动跳转至订单详情。
          </p>
        </div>
        <PaySteps />
      </div>

      {/* 订单金额与倒计时 */}
      <section className="mt-4 rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500">
              <span>订单号</span>
              <span className="font-mono font-semibold break-all text-ink-800">
                {order.orderNo}
              </span>
              <span aria-hidden="true" className="hidden h-3 w-px bg-ink-300 sm:block" />
              <span className="tabular-nums">下单时间 {formatDateTime(order.createdAt)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <span className="text-sm font-medium text-ink-700">应付金额</span>
              <PriceText price={order.payAmount} size="xl" />
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            {order.payDeadline ? (
              <Countdown
                target={order.payDeadline}
                prefix="剩余支付时间"
                onEnd={() => {
                  setDeadlinePassed(true);
                  toast.warning('支付时间已到，正在确认订单状态');
                  void orderQuery.refetch();
                }}
              />
            ) : null}
            <div className="flex items-center gap-2 text-xs text-ink-500">
              <span>支付成功后商家将尽快安排发货</span>
              <button
                type="button"
                onClick={() => void orderQuery.refetch()}
                disabled={orderQuery.isFetching}
                className="inline-flex items-center gap-1 rounded-md font-medium text-brand-600 transition-colors hover:text-brand-700 disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                {orderQuery.isFetching ? (
                  <Spinner size="xs" className="text-brand-500" />
                ) : (
                  <Icon name="refresh" size={13} />
                )}
                刷新状态
              </button>
            </div>
          </div>
        </div>

        {paymentExpired ? (
          <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs leading-5 text-warning-700">
            <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
            支付时间已到，系统将很快关闭该订单。如已完成支付，请点击「刷新状态」；如订单已关闭，可重新下单。
          </p>
        ) : null}
      </section>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="credit-card" size={17} className="text-brand-500" />
              选择支付方式
            </h2>

            <div
              className="mt-3 grid gap-2.5 sm:grid-cols-2"
              role="radiogroup"
              aria-label="支付方式"
            >
              {CHANNEL_OPTIONS.map((option) => {
                const active = channel === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={creatingPayment || payingMock}
                    onClick={() => handleChannelChange(option.value)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                      active
                        ? 'border-brand-400 bg-brand-50/40 ring-1 ring-brand-500/20'
                        : 'border-ink-200 bg-surface hover:border-ink-300',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                        option.iconClass,
                      )}
                    >
                      <Icon name={option.icon} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink-900">
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-500">
                        {option.description}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                        active
                          ? 'border-brand-500 bg-brand-500 text-white'
                          : 'border-ink-300 bg-surface',
                      )}
                    >
                      {active ? <Icon name="check" size={12} strokeWidth={3} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {actionError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs leading-5 text-danger-700"
              >
                <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
                <span className="break-words">{actionError}</span>
              </div>
            ) : null}

            {!payment ? (
              <div className="mt-5">
                <Button
                  size="lg"
                  fullWidth
                  loading={creatingPayment}
                  disabled={creatingPayment || paymentExpired}
                  onClick={() => void handleCreatePayment()}
                  rightIcon={!creatingPayment ? <Icon name="arrow-right" size={16} /> : undefined}
                >
                  去支付 {formatMoney(order.payAmount)}
                </Button>
                <p className="mt-2.5 text-center text-xs leading-5 text-ink-500">
                  点击「去支付」后将创建支付单，当前渠道为{' '}
                  <span className="font-medium text-ink-700">
                    {PAYMENT_CHANNEL_LABELS[channel] ?? '在线支付'}
                  </span>
                  。支付结果以渠道回调为准。
                </p>
              </div>
            ) : paymentStatus === 0 ? (
              payment.mock ? (
                <div className="mt-5 rounded-2xl border border-ink-200/80 bg-ink-50/50 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                      <Icon name="credit-card" size={16} className="text-brand-500" />
                      模拟收银台
                    </h3>
                    <Tag tone="warning" variant="soft" size="sm">
                      开发环境 · Mock 支付
                    </Tag>
                  </div>

                  <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                    <MockQrPlaceholder seed={payment.paymentNo} className="inline-flex shrink-0 items-center justify-center rounded-2xl border border-ink-200 bg-white p-3 shadow-xs" />
                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <p className="text-xs text-ink-500">应付金额</p>
                      <PriceText price={payment.amount} size="xl" className="mt-1" />
                      <dl className="mt-3 space-y-1 text-xs leading-5 text-ink-500">
                        <div>
                          支付单号：
                          <span className="font-mono break-all text-ink-700">
                            {payment.paymentNo}
                          </span>
                        </div>
                        <div>
                          支付方式：
                          {PAYMENT_CHANNEL_LABELS[payment.channel] ??
                            `渠道 ${payment.channel}`}
                        </div>
                        {payment.expireAt ? (
                          <div className="tabular-nums">
                            有效期至：{formatDateTime(payment.expireAt)}
                          </div>
                        ) : null}
                      </dl>
                      <p className="mt-2.5 text-xs leading-5 text-ink-500">
                        当前为 mock 支付渠道，无需真实付款。点击下方按钮即可模拟支付成功，系统会自动回调并推进订单状态。
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <Button
                      size="lg"
                      fullWidth
                      loading={payingMock}
                      disabled={payingMock || checking || paymentExpired}
                      onClick={() => void handleMockPay()}
                      leftIcon={!payingMock ? <Icon name="check-circle" size={17} /> : undefined}
                    >
                      模拟支付成功（开发环境）
                    </Button>
                    <Button
                      variant="outline"
                      size="md"
                      fullWidth
                      loading={checking}
                      disabled={checking || payingMock}
                      onClick={() => void handleCheckPayment()}
                      leftIcon={!checking ? <Icon name="refresh" size={15} /> : undefined}
                    >
                      我已完成支付
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-ink-200/80 bg-ink-50/50 p-4 sm:p-5">
                  <p className="text-sm font-medium text-ink-900">
                    {PAYMENT_CHANNEL_LABELS[payment.channel] ?? '在线支付'}收银台
                  </p>
                  <p className="mt-1 text-xs leading-5 text-ink-500">
                    支付单号：
                    <span className="font-mono break-all text-ink-700">
                      {payment.paymentNo}
                    </span>
                    ，应付金额 {formatMoney(payment.amount)}。
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {/^https?:\/\//i.test(payment.payUrl) ? (
                      <a
                        href={payment.payUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                      >
                        前往收银台支付
                        <Icon name="external-link" size={15} />
                      </a>
                    ) : null}
                    <Button
                      variant="outline"
                      size="md"
                      loading={checking}
                      disabled={checking}
                      onClick={() => void handleCheckPayment()}
                      leftIcon={!checking ? <Icon name="refresh" size={15} /> : undefined}
                    >
                      我已完成支付
                    </Button>
                  </div>
                  <p className="mt-2.5 text-xs leading-5 text-ink-400">
                    完成支付后请点击「我已完成支付」查询最新结果，系统也会自动刷新订单状态。
                  </p>
                </div>
              )
            ) : paymentStatus === 1 ? (
              <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-success-200 bg-success-50 px-4 py-6 text-center">
                <Spinner size="lg" className="text-success-600" />
                <div>
                  <p className="text-sm font-semibold text-success-700">支付成功，正在确认订单状态</p>
                  <p className="mt-1 text-xs leading-5 text-success-700/80">
                    系统已收到支付结果，正在同步订单，请稍候片刻…
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    loading={orderQuery.isFetching}
                    onClick={() => void orderQuery.refetch()}
                    leftIcon={!orderQuery.isFetching ? <Icon name="refresh" size={14} /> : undefined}
                  >
                    刷新订单状态
                  </Button>
                  <Link
                    href={`/orders/${encodeURIComponent(order.orderNo)}`}
                    className={OUTLINE_XS_LINK_CLASS}
                  >
                    前往订单详情
                  </Link>
                </div>
              </div>
            ) : paymentStatus === 2 ? (
              <div className="mt-5 rounded-2xl border border-warning-200 bg-warning-50 p-4 sm:p-5">
                <div className="flex items-start gap-2.5">
                  <Icon name="alert-circle" size={18} className="mt-0.5 shrink-0 text-warning-600" />
                  <div>
                    <p className="text-sm font-semibold text-ink-900">支付单已关闭</p>
                    <p className="mt-1 text-xs leading-5 text-ink-600">
                      该支付单已关闭或超时，请重新发起支付。如订单已超时关闭，将无法继续支付。
                    </p>
                  </div>
                </div>
                <Button
                  className="mt-3"
                  size="md"
                  onClick={() => {
                    setPayment(null);
                    setActionError(null);
                    void orderQuery.refetch();
                  }}
                >
                  重新发起支付
                </Button>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-ink-50 px-4 py-4">
                <div className="flex items-start gap-2.5">
                  <Icon name="info" size={18} className="mt-0.5 shrink-0 text-ink-500" />
                  <div>
                    <p className="text-sm font-medium text-ink-900">
                      支付单当前状态：
                      {paymentStatus !== null
                        ? PAYMENT_STATUS[paymentStatus as keyof typeof PAYMENT_STATUS]?.label ??
                          '未知'
                        : '未知'}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-ink-500">
                      如需继续支付，请刷新订单状态或重新发起支付。
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    loading={orderQuery.isFetching}
                    onClick={() => void orderQuery.refetch()}
                    leftIcon={!orderQuery.isFetching ? <Icon name="refresh" size={14} /> : undefined}
                  >
                    刷新订单状态
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPayment(null);
                      setActionError(null);
                    }}
                  >
                    重新发起支付
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push('/orders')}
                disabled={payingMock || creatingPayment}
                leftIcon={<Icon name="clock" size={14} />}
              >
                稍后支付
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-ink-500 hover:text-danger-600"
                loading={cancelPending}
                disabled={busyAny || creatingPayment || payingMock}
                onClick={() => setConfirmCancelOpen(true)}
              >
                取消订单
              </Button>
            </div>
          </section>

          <div className="rounded-2xl border border-ink-200/70 bg-surface p-4 text-xs leading-5 text-ink-500 shadow-xs sm:p-5">
            <p className="flex items-start gap-2">
              <Icon name="shield" size={15} className="mt-0.5 shrink-0 text-brand-500" />
              支付结果仅通过支付渠道回调确认，请勿在陌生页面输入支付密码；如支付遇到问题，可稍后在「我的订单」中继续支付或取消订单。
            </p>
          </div>
        </div>

        {/* 右侧订单摘要 */}
        <aside className="space-y-4">
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-card sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="receipt" size={17} className="text-brand-500" />
              订单信息
            </h2>
            <dl className="mt-3 space-y-2.5">
              <InfoRow label="订单号">
                <span className="font-mono text-xs font-semibold break-all text-ink-800">
                  {order.orderNo}
                </span>
              </InfoRow>
              <InfoRow label="下单时间">
                <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>
              </InfoRow>
              {order.payDeadline ? (
                <InfoRow label="支付截止">
                  <span className="tabular-nums">{formatDateTime(order.payDeadline)}</span>
                </InfoRow>
              ) : null}
              <InfoRow label="收货人">
                {order.receiver.name}
                <span className="ml-1.5 text-ink-500 tabular-nums">{order.receiver.phone}</span>
              </InfoRow>
              <InfoRow label="收货地址">
                <span className="break-words text-ink-600">
                  {joinAddress(
                    order.receiver.province,
                    order.receiver.city,
                    order.receiver.district,
                    order.receiver.address,
                  )}
                </span>
              </InfoRow>
            </dl>

            <div className="my-4 h-px bg-ink-100" aria-hidden="true" />

            <h3 className="text-sm font-semibold text-ink-900">
              商品清单
              <span className="ml-1.5 text-xs font-normal text-ink-500">共 {totalQuantity} 件</span>
            </h3>
            <ul className="mt-2 divide-y divide-ink-100">
              {order.items.map((item) => {
                const specText = formatSpecs(item.specValues) || item.skuName || '';
                return (
                  <li key={item.id} className="flex gap-2.5 py-2.5 first:pt-1 last:pb-0">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-ink-100">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-ink-300">
                          <Icon name="package" size={18} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs leading-4 font-medium text-ink-800">
                        {item.productName}
                      </p>
                      {specText ? (
                        <p className="mt-0.5 truncate text-[11px] text-ink-400">{specText}</p>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold text-ink-900 tabular-nums">
                        {formatMoney(item.payAmount)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-400 tabular-nums">
                        × {item.quantity}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="my-3.5 h-px bg-ink-100" aria-hidden="true" />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink-800">应付总额</span>
              <PriceText price={order.payAmount} size="lg" />
            </div>

            <Link
              href={`/orders/${encodeURIComponent(order.orderNo)}`}
              className="mt-3 inline-flex items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              查看订单详情
              <Icon name="chevron-right" size={13} />
            </Link>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title="确认取消订单？"
        description="取消后订单将关闭，占用的库存、优惠券与积分会原路释放，且不可恢复。如已创建支付单将随之失效。"
        confirmText="取消订单"
        cancelText="再想想"
        tone="danger"
        onConfirm={handleCancelOrder}
      >
        <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-sm">
          <p className="font-medium text-ink-900">订单号：{order.orderNo}</p>
          <p className="mt-1 text-xs text-ink-500">
            共 {totalQuantity} 件商品，应付 {formatMoney(order.payAmount)}
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

export default PayPageClient;
