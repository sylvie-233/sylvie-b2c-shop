'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiCall } from '@sylvie/api-client';
import {
  AFTER_SALE_STATUS,
  ORDER_STATUS,
  PAYMENT_STATUS,
  centsToYuan,
  cn,
  formatDateTime,
  formatMoney,
  yuanToCents,
} from '@sylvie/shared';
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
import { queryKeys } from '@/lib/query-keys';
import { AfterSaleApplyModal } from './AfterSaleApplyModal';
import { InvoiceApplyModal } from './InvoiceApplyModal';
import { LogisticsTimeline } from './LogisticsTimeline';
import { ReviewCreateModal, type OrderItemDetailDto } from './ReviewCreateModal';
import {
  INVOICE_STATUS_META,
  INVOICE_TYPE_LABELS,
  ORDER_SOURCE_LABELS,
  PAYMENT_CHANNEL_LABELS,
  copyText,
  formatSpecs,
  getAfterSaleTypeMeta,
  getOperatorTypeLabel,
  joinAddress,
  orderLogisticsKey,
} from './order-utils';
import { useOrderMutations } from './use-order-mutations';

type OrderDetailDto = ApiSchemas['OrderDetailDto'];
type AfterSaleListItemDto = ApiSchemas['AfterSaleListItemDto'];

const ORDER_NOT_FOUND_CODE = 40001;
const ORDER_NOT_BELONG_CODE = 40005;
const AS_APPLY_DAYS = 7;

const STATUS_ICON: Record<number, IconName> = {
  0: 'clock',
  1: 'package',
  2: 'truck',
  3: 'check-circle',
  4: 'x-circle',
  5: 'undo',
};

const STATUS_STYLES: Record<number, { bg: string; border: string; iconBg: string; iconColor: string }> = {
  0: {
    bg: 'from-warning-50 to-surface',
    border: 'border-warning-200',
    iconBg: 'bg-warning-100',
    iconColor: 'text-warning-600',
  },
  1: {
    bg: 'from-info-50 to-surface',
    border: 'border-info-200',
    iconBg: 'bg-info-100',
    iconColor: 'text-info-600',
  },
  2: {
    bg: 'from-brand-50 to-surface',
    border: 'border-brand-200',
    iconBg: 'bg-brand-100',
    iconColor: 'text-brand-600',
  },
  3: {
    bg: 'from-success-50 to-surface',
    border: 'border-success-200',
    iconBg: 'bg-success-100',
    iconColor: 'text-success-600',
  },
  4: {
    bg: 'from-ink-100 to-surface',
    border: 'border-ink-200',
    iconBg: 'bg-ink-200',
    iconColor: 'text-ink-500',
  },
  5: {
    bg: 'from-danger-50 to-surface',
    border: 'border-danger-200',
    iconBg: 'bg-danger-100',
    iconColor: 'text-danger-600',
  },
};

function safeCents(value: string): number {
  try {
    return Math.max(0, yuanToCents(value));
  } catch {
    return 0;
  }
}

function orderStatusLabel(status: number | null | undefined): string {
  if (status === null || status === undefined) return '未知';
  const meta = ORDER_STATUS[status as keyof typeof ORDER_STATUS];
  return meta?.label ?? String(status);
}

function statusDescription(order: OrderDetailDto): string {
  switch (order.orderStatus) {
    case 0:
      return '订单已提交，请在支付截止时间前完成支付，超时订单将自动关闭。';
    case 1:
      return '支付成功，商家正在为您备货，请耐心等待发货。';
    case 2:
      return '商品已发出，请留意物流信息并在收到后及时确认收货。';
    case 3:
      return '订单已完成，感谢您的购买，欢迎对商品进行评价或申请售后。';
    case 4:
      return '订单已取消，相关库存、优惠券与积分已释放。';
    case 5:
      return '订单存在处理中的售后申请，请关注售后进度。';
    default:
      return '';
  }
}

function getActiveAfterSaleByItem(
  list: AfterSaleListItemDto[],
): Map<number, AfterSaleListItemDto[]> {
  const map = new Map<number, AfterSaleListItemDto[]>();
  for (const item of list) {
    const bucket = map.get(item.orderItemId) ?? [];
    bucket.push(item);
    map.set(item.orderItemId, bucket);
  }
  return map;
}

function canApplyAfterSaleForItem(
  order: OrderDetailDto,
  item: OrderItemDetailDto,
  itemAfterSales: AfterSaleListItemDto[],
): boolean {
  if (order.orderStatus === 0 || order.orderStatus === 4 || order.orderStatus === 5) return false;
  if (item.refundedQty >= item.quantity) return false;
  if (itemAfterSales.some((record) => record.status >= 0 && record.status <= 4)) return false;
  if (itemAfterSales.length >= 2) return false;

  if (order.orderStatus === 1 || order.orderStatus === 2) return true;

  if (order.orderStatus === 3) {
    if (!order.finishedAt) return true;
    const finishedMs = new Date(order.finishedAt).getTime();
    if (!Number.isFinite(finishedMs)) return true;
    return Date.now() - finishedMs <= AS_APPLY_DAYS * 24 * 60 * 60 * 1000;
  }
  return false;
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right text-ink-800">{children}</dd>
    </div>
  );
}

export function OrderDetailSkeleton() {
  return (
    <div
      className="shop-container py-5 pb-28 md:py-8 md:pb-12"
      role="status"
      aria-live="polite"
      aria-label="订单详情加载中"
    >
      <Skeleton className="h-4 w-24" />
      <div className="mt-4 rounded-2xl border border-ink-200/70 bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-4">
          <Skeleton className="h-14 w-14" radius="xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {[0, 1, 2].map((card) => (
            <div key={card} className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
              <Skeleton className="h-4 w-24" />
              <div className="mt-4 space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-4">
          {[0, 1].map((card) => (
            <div key={card} className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
              <Skeleton className="h-4 w-24" />
              <div className="mt-4 space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">正在加载订单详情…</span>
    </div>
  );
}

export function OrderDetailClient() {
  const params = useParams<{ orderNo: string }>();
  const rawOrderNo = params?.orderNo;
  const orderNo = typeof rawOrderNo === 'string' ? rawOrderNo : (rawOrderNo?.[0] ?? '');
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const paidParam = searchParams.get('paid');
  const paidToastShownRef = useRef(false);

  const [confirmAction, setConfirmAction] = useState<'cancel' | 'confirm' | null>(null);
  const [reviewItem, setReviewItem] = useState<OrderItemDetailDto | null>(null);
  const [afterSaleItem, setAfterSaleItem] = useState<OrderItemDetailDto | null>(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);

  const { pending, cancelOrder, confirmOrder, extendOrder, rebuyOrder } = useOrderMutations();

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
    refetchInterval: (query) => (query.state.data?.orderStatus === 0 ? 5000 : false),
  });
  const order = orderQuery.data;

  const afterSalesQuery = useQuery({
    queryKey: queryKeys.afterSales({ orderNo, page: 1, size: 100 }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/after-sales', {
          params: { query: { page: 1, size: 100 } },
        }),
      ),
    enabled: Boolean(order),
  });
  const orderAfterSales = useMemo(
    () => (afterSalesQuery.data?.list ?? []).filter((record) => record.orderNo === orderNo),
    [afterSalesQuery.data, orderNo],
  );
  const afterSaleByItem = useMemo(
    () => getActiveAfterSaleByItem(orderAfterSales),
    [orderAfterSales],
  );

  const hasDeliveries = Boolean(order && order.deliveries.length > 0);
  const logisticsQuery = useQuery({
    queryKey: orderLogisticsKey(orderNo),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/orders/{no}/logistics', {
          params: { path: { no: orderNo } },
        }),
      ),
    enabled: Boolean(order) && hasDeliveries,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (!order || paidParam !== '1' || paidToastShownRef.current) return;
    if (order.payStatus === 1 || order.payStatus === 3) {
      paidToastShownRef.current = true;
      toast.success('支付成功，商家将尽快为您发货');
    }
  }, [order, paidParam, toast]);

  const handleCopyOrderNo = async () => {
    const ok = await copyText(orderNo);
    if (ok) {
      setCopiedOrderNo(true);
      toast.success('订单号已复制');
      window.setTimeout(() => setCopiedOrderNo(false), 1600);
    } else {
      toast.error('复制失败，请手动复制');
    }
  };

  const handleCopyTracking = async (trackingNo: string) => {
    if (!trackingNo) return;
    const ok = await copyText(trackingNo);
    if (ok) toast.success('运单号已复制');
    else toast.error('复制失败，请手动复制');
  };

  const scrollToLogistics = () => {
    if (typeof document === 'undefined') return;
    document.getElementById('order-logistics')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConfirmDialog = async () => {
    if (confirmAction === 'cancel') {
      await cancelOrder(orderNo);
    } else if (confirmAction === 'confirm') {
      await confirmOrder(orderNo);
    }
  };

  if (!orderNo) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="receipt"
            title="订单号缺失"
            description="请从「我的订单」中进入订单详情。"
            actionLabel="返回我的订单"
            actionHref="/orders"
          />
        </div>
      </div>
    );
  }

  if (orderQuery.isPending && !order) {
    return <OrderDetailSkeleton />;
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
                  <Link
                    href="/search"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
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
          <h2 className="mt-4 text-lg font-semibold text-ink-900">订单详情加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(orderQuery.error)}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button
              onClick={() => void orderQuery.refetch()}
              loading={orderQuery.isFetching}
              leftIcon={<Icon name="refresh" size={15} />}
            >
              重新加载
            </Button>
            <Link
              href="/orders"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              返回我的订单
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!order) {
    return <OrderDetailSkeleton />;
  }

  const status = order.orderStatus;
  const statusStyle = STATUS_STYLES[status] ?? STATUS_STYLES[0]!;
  const statusIcon = STATUS_ICON[status] ?? 'receipt';
  const busyAny = pending !== null;
  const showPaidSuccess = paidParam === '1' && (order.payStatus === 1 || order.payStatus === 3);
  const totalQuantity = order.items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);

  const discountCents = safeCents(order.discountAmount);
  const couponCents = safeCents(order.couponAmount);
  const pointCents = safeCents(order.pointAmount);
  const extraDiscountCents = Math.max(0, discountCents - couponCents - pointCents);

  const logisticsVisible =
    hasDeliveries || status === 1 || status === 2 || status === 3 || status === 5;

  const headerActions: ReactNode[] = [
    <Link
      key="service"
      href={`/service?orderNo=${encodeURIComponent(order.orderNo)}`}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-200 bg-surface px-3.5 text-sm text-ink-700 transition-colors hover:bg-ink-50"
    >
      <Icon name="headset" size={15} />
      联系客服
    </Link>,
  ];
  if (status === 0) {
    headerActions.push(
      <Button
        key="cancel"
        variant="outline"
        disabled={busyAny}
        loading={pending === `cancel:${orderNo}`}
        onClick={() => setConfirmAction('cancel')}
      >
        取消订单
      </Button>,
      <Button
        key="pay"
        disabled={busyAny}
        onClick={() => router.push(`/pay/${encodeURIComponent(orderNo)}`)}
        rightIcon={<Icon name="arrow-right" size={15} />}
      >
        去支付
      </Button>,
    );
  } else if (status === 2) {
    headerActions.push(
      <Button
        key="logistics"
        variant="outline"
        disabled={busyAny}
        onClick={scrollToLogistics}
        leftIcon={<Icon name="truck" size={15} />}
      >
        查看物流
      </Button>,
    );
    if (order.extendCount === 0) {
      headerActions.push(
        <Button
          key="extend"
          variant="outline"
          disabled={busyAny}
          loading={pending === `extend:${orderNo}`}
          onClick={() => void extendOrder(orderNo)}
        >
          延长收货
        </Button>,
      );
    }
    headerActions.push(
      <Button
        key="confirm"
        disabled={busyAny}
        loading={pending === `confirm:${orderNo}`}
        onClick={() => setConfirmAction('confirm')}
      >
        确认收货
      </Button>,
    );
  } else if (status === 3 || status === 4) {
    if (order.items.length > 0) {
      headerActions.push(
        <Button
          key="rebuy"
          variant="primary"
          disabled={busyAny}
          loading={pending === `rebuy:${orderNo}`}
          onClick={() => void rebuyOrder(orderNo)}
          leftIcon={<Icon name="rotate-ccw" size={15} />}
        >
          再次购买
        </Button>,
      );
    }
  } else if (status === 5) {
    headerActions.push(
      <Button
        key="aftersale"
        variant="outline"
        onClick={() => {
          if (typeof document !== 'undefined') {
            document
              .getElementById('order-aftersales')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }}
        leftIcon={<Icon name="undo" size={15} />}
      >
        查看售后
      </Button>,
    );
  }

  const canApplyInvoice =
    !order.invoice && status === 3 && (order.payStatus === 1 || order.payStatus === 3);

  return (
    <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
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
          <span className="text-ink-600">订单详情</span>
        </nav>
        <Link
          href="/orders"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          <Icon name="arrow-left" size={15} />
          全部订单
        </Link>
      </div>

      {showPaidSuccess ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-success-200 bg-success-50 px-4 py-3.5"
        >
          <Icon name="check-circle" size={20} className="mt-0.5 shrink-0 text-success-600" />
          <div>
            <p className="text-sm font-semibold text-success-700">支付成功</p>
            <p className="mt-0.5 text-xs leading-5 text-success-700/80">
              订单已支付，商家将尽快为您安排发货，请留意订单状态与物流通知。
            </p>
          </div>
        </div>
      ) : null}

      {/* 状态头 */}
      <section
        className={cn(
          'mt-4 rounded-2xl border bg-gradient-to-br p-5 shadow-xs sm:p-6',
          statusStyle.border,
          statusStyle.bg,
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className={cn(
                'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-xs sm:h-14 sm:w-14',
                statusStyle.iconBg,
                statusStyle.iconColor,
              )}
            >
              <Icon name={statusIcon} size={26} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
                  {orderStatusLabel(status)}
                </h1>
                <StatusBadge map={ORDER_STATUS} value={status} size="sm" />
                {order.payStatus === 2 ? (
                  <Tag tone="danger" variant="soft" size="sm">
                    已全额退款
                  </Tag>
                ) : order.payStatus === 3 ? (
                  <Tag tone="warning" variant="soft" size="sm">
                    部分退款
                  </Tag>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm leading-6 text-ink-600">{statusDescription(order)}</p>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                <span className="inline-flex items-center gap-1">
                  订单号：
                  <button
                    type="button"
                    onClick={() => void handleCopyOrderNo()}
                    className="inline-flex items-center gap-1 rounded font-mono font-semibold text-ink-800 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    title="点击复制订单号"
                  >
                    {order.orderNo}
                    <Icon name={copiedOrderNo ? 'check' : 'copy'} size={12} className="text-ink-400" />
                  </button>
                </span>
                <span aria-hidden="true" className="hidden h-3 w-px bg-ink-300 sm:block" />
                <span className="tabular-nums">下单时间：{formatDateTime(order.createdAt)}</span>
                {order.paidAt ? (
                  <span className="tabular-nums">支付时间：{formatDateTime(order.paidAt)}</span>
                ) : null}
              </div>

              {status === 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-ink-900">应付金额</span>
                    <PriceText price={order.payAmount} size="lg" />
                  </div>
                  {order.payDeadline ? (
                    <Countdown
                      target={order.payDeadline}
                      prefix="剩余支付时间"
                      onEnd={() => {
                        toast.warning('支付时间已到，正在确认订单状态');
                        void orderQuery.refetch();
                      }}
                    />
                  ) : null}
                </div>
              ) : null}

              {status === 2 && order.autoConfirmAt ? (
                <p className="mt-2 text-xs leading-5 text-ink-500">
                  预计自动确认收货时间：{formatDateTime(order.autoConfirmAt)}
                  {order.extendCount > 0 ? '（已延长收货）' : ''}
                </p>
              ) : null}

              {status === 4 && order.cancelledAt ? (
                <p className="mt-2 text-xs leading-5 text-ink-500">
                  取消时间：{formatDateTime(order.cancelledAt)}
                  {order.cancelReason ? ` · 取消原因：${order.cancelReason}` : ''}
                </p>
              ) : null}

              {status === 3 && order.finishedAt ? (
                <p className="mt-2 text-xs leading-5 text-ink-500">
                  完成时间：{formatDateTime(order.finishedAt)}
                </p>
              ) : null}
            </div>
          </div>

          {headerActions.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
          ) : null}
        </div>
      </section>

      {orderQuery.isError ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-2.5 text-xs text-warning-700"
        >
          <span className="flex items-center gap-1.5">
            <Icon name="alert-circle" size={14} />
            订单信息刷新失败：{getErrorMessage(orderQuery.error)}
          </span>
          <button
            type="button"
            onClick={() => void orderQuery.refetch()}
            className="font-semibold underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
          >
            重试
          </button>
        </div>
      ) : null}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* 收货信息 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="map-pin" size={17} className="text-brand-500" />
              收货信息
            </h2>
            <div className="mt-3 rounded-xl border border-ink-200/80 bg-ink-50/50 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink-900">{order.receiver.name}</span>
                <span className="text-sm text-ink-600 tabular-nums">{order.receiver.phone}</span>
              </div>
              <p className="mt-1.5 text-sm leading-6 text-ink-700">
                {joinAddress(
                  order.receiver.province,
                  order.receiver.city,
                  order.receiver.district,
                  order.receiver.address,
                )}
              </p>
              {order.receiver.postalCode ? (
                <p className="mt-0.5 text-xs text-ink-400">邮编 {order.receiver.postalCode}</p>
              ) : null}
            </div>
          </section>

          {/* 商品列表 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="package" size={17} className="text-brand-500" />
                商品列表
                <span className="text-xs font-normal text-ink-500">共 {totalQuantity} 件</span>
              </h2>
            </div>

            <ul className="mt-2 divide-y divide-ink-100">
              {order.items.map((item) => {
                const itemAfterSales = afterSaleByItem.get(item.id) ?? [];
                const activeAfterSale = itemAfterSales.find(
                  (record) => record.status >= 0 && record.status <= 4,
                );
                const canApplyAfterSale = canApplyAfterSaleForItem(order, item, itemAfterSales);
                const canReview =
                  status === 3 && !item.reviewed && item.refundedQty < item.quantity;
                const specText = formatSpecs(item.specValues) || item.skuName || '';
                return (
                  <li key={item.id} className="py-4 first:pt-2 last:pb-0">
                    <div className="flex gap-3">
                      <Link
                        href={`/product/${item.productId}`}
                        className="block h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-ink-100 sm:h-20 sm:w-20"
                        aria-label={`查看商品 ${item.productName}`}
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.productName}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-ink-300">
                            <Icon name="package" size={26} />
                          </span>
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              href={`/product/${item.productId}`}
                              className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900 transition-colors hover:text-brand-600"
                            >
                              {item.productName}
                            </Link>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {specText ? (
                                <span className="inline-flex max-w-full items-center truncate rounded-md bg-ink-100 px-2 py-0.5 text-[11px] leading-4 text-ink-600">
                                  {specText}
                                </span>
                              ) : null}
                              {item.activityId ? (
                                <Tag tone="brand" variant="soft" size="sm">
                                  活动商品
                                </Tag>
                              ) : null}
                              {item.reviewed ? (
                                <Tag tone="success" variant="soft" size="sm">
                                  已评价
                                </Tag>
                              ) : null}
                              {item.refundedQty > 0 ? (
                                <Tag tone="warning" variant="soft" size="sm">
                                  已退 {item.refundedQty} 件 / {formatMoney(item.refundedAmount)}
                                </Tag>
                              ) : null}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold text-ink-900 tabular-nums">
                              {formatMoney(item.payAmount)}
                            </p>
                            <p className="mt-1 text-xs text-ink-500 tabular-nums">
                              {formatMoney(item.price)} × {item.quantity}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                          {activeAfterSale ? (
                            <Link
                              href={`/after-sales/${activeAfterSale.afterSaleNo}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-danger-50 px-2.5 py-1.5 text-xs font-medium text-danger-700 transition-colors hover:bg-danger-100"
                            >
                              <Icon name="undo" size={13} />
                              售后处理中 · {activeAfterSale.afterSaleNo}
                            </Link>
                          ) : null}
                          {canApplyAfterSale ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setAfterSaleItem(item)}
                              disabled={busyAny}
                            >
                              申请售后
                            </Button>
                          ) : null}
                          {canReview ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setReviewItem(item)}
                              leftIcon={<Icon name="star" size={14} />}
                            >
                              评价
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 金额明细 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="calculator" size={17} className="text-brand-500" />
              金额明细
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-500">
                  商品总额
                  {extraDiscountCents > 0 ? (
                    <p className="mt-0.5 text-[11px] leading-4 text-ink-400">
                      已含活动/会员优惠 {formatMoney(centsToYuan(extraDiscountCents))}
                    </p>
                  ) : null}
                </dt>
                <dd className="font-medium text-ink-800 tabular-nums">
                  {formatMoney(order.goodsAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-500">运费</dt>
                <dd className="font-medium tabular-nums">
                  {safeCents(order.freightAmount) > 0 ? (
                    <span className="text-ink-800">{formatMoney(order.freightAmount)}</span>
                  ) : (
                    <span className="text-success-600">免运费</span>
                  )}
                </dd>
              </div>
              {couponCents > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-500">优惠券抵扣</dt>
                  <dd className="font-medium text-brand-600 tabular-nums">
                    -{formatMoney(order.couponAmount)}
                  </dd>
                </div>
              ) : null}
              {pointCents > 0 || order.pointsUsed > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-500">
                    积分抵扣
                    {order.pointsUsed > 0 ? (
                      <span className="ml-1 text-xs text-ink-400">（{order.pointsUsed} 积分）</span>
                    ) : null}
                  </dt>
                  <dd className="font-medium text-brand-600 tabular-nums">
                    -{formatMoney(order.pointAmount)}
                  </dd>
                </div>
              ) : null}
              {safeCents(order.refundedAmount) > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-500">已退款金额</dt>
                  <dd className="font-medium text-danger-600 tabular-nums">
                    -{formatMoney(order.refundedAmount)}
                  </dd>
                </div>
              ) : null}
            </dl>
            <div className="my-3.5 h-px bg-ink-100" aria-hidden="true" />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink-800">应付金额</span>
              <PriceText price={order.payAmount} size="lg" />
            </div>
          </section>

          {/* 物流信息 */}
          {logisticsVisible ? (
            <section
              id="order-logistics"
              className="scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5"
            >
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="truck" size={17} className="text-brand-500" />
                物流信息
              </h2>

              {order.deliveries.length === 0 ? (
                <p className="mt-3 rounded-xl bg-ink-50 px-3.5 py-3 text-sm text-ink-500">
                  {status === 1
                    ? '商家正在备货中，发货后可在此查看快递单号与物流轨迹。'
                    : '暂无物流信息，请稍后刷新查看。'}
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {order.deliveries.map((delivery, index) => (
                    <div
                      key={delivery.id}
                      className="rounded-xl border border-ink-200/80 bg-ink-50/50 px-4 py-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                            <Icon name="truck" size={15} />
                          </span>
                          <span className="text-sm font-semibold text-ink-900">
                            {delivery.companyName || '快递公司'}
                          </span>
                          {index === 0 ? (
                            <Tag tone="info" variant="soft" size="sm">
                              最新发货
                            </Tag>
                          ) : null}
                        </div>
                        {delivery.deliveredAt ? (
                          <span className="text-xs text-ink-500 tabular-nums">
                            {formatDateTime(delivery.deliveredAt)}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="rounded-lg border border-ink-200 bg-surface px-2.5 py-1 font-mono text-xs font-semibold tracking-wide text-ink-800">
                          {delivery.trackingNo || '—'}
                        </span>
                        {delivery.trackingNo ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyTracking(delivery.trackingNo)}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                          >
                            <Icon name="copy" size={13} />
                            复制单号
                          </button>
                        ) : null}
                      </div>
                      {delivery.remark ? (
                        <p className="mt-1.5 text-xs leading-5 text-ink-500">
                          发货备注：{delivery.remark}
                        </p>
                      ) : null}
                      {delivery.modifyReason ? (
                        <p className="mt-1 text-xs leading-5 text-warning-600">
                          单号修改原因：{delivery.modifyReason}
                          {delivery.modifiedAt ? `（${formatDateTime(delivery.modifiedAt)}）` : ''}
                        </p>
                      ) : null}
                    </div>
                  ))}

                  <div className="pt-1">
                    {logisticsQuery.isPending ? (
                      <div className="flex items-center gap-2 py-3 text-xs text-ink-500" role="status">
                        <Spinner size="sm" className="text-brand-500" />
                        正在查询物流轨迹…
                      </div>
                    ) : logisticsQuery.isError ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700">
                        <span>物流轨迹加载失败：{getErrorMessage(logisticsQuery.error)}</span>
                        <button
                          type="button"
                          onClick={() => void logisticsQuery.refetch()}
                          className="font-semibold underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
                        >
                          重试
                        </button>
                      </div>
                    ) : logisticsQuery.data?.traces && logisticsQuery.data.traces.length > 0 ? (
                      <>
                        {logisticsQuery.data.state ? (
                          <p className="mb-2.5 text-xs text-ink-500">
                            物流状态：
                            <span className="font-medium text-ink-800">
                              {logisticsQuery.data.state}
                            </span>
                          </p>
                        ) : null}
                        <LogisticsTimeline traces={logisticsQuery.data.traces} />
                      </>
                    ) : (
                      <p className="text-xs text-ink-500">
                        暂未查询到物流轨迹，物流公司可能尚未揽收，请稍后再试。
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* 本订单售后 */}
          <section
            id="order-aftersales"
            className="scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="undo" size={17} className="text-brand-500" />
                本订单售后
                {orderAfterSales.length > 0 ? (
                  <span className="text-xs font-normal text-ink-500">
                    共 {orderAfterSales.length} 条
                  </span>
                ) : null}
              </h2>
              <Link
                href="/after-sales"
                className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                全部售后
                <Icon name="chevron-right" size={13} />
              </Link>
            </div>

            {afterSalesQuery.isPending ? (
              <div className="mt-3 space-y-2.5" role="status" aria-label="售后记录加载中">
                {[0, 1].map((row) => (
                  <div key={row} className="rounded-xl border border-ink-200 p-3.5">
                    <div className="flex justify-between gap-3">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-5 w-16" radius="full" />
                    </div>
                    <Skeleton className="mt-2.5 h-3 w-2/3" />
                  </div>
                ))}
              </div>
            ) : afterSalesQuery.isError ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700">
                <span>售后记录加载失败：{getErrorMessage(afterSalesQuery.error)}</span>
                <button
                  type="button"
                  onClick={() => void afterSalesQuery.refetch()}
                  className="font-semibold underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
                >
                  重试
                </button>
              </div>
            ) : orderAfterSales.length === 0 ? (
              <p className="mt-3 rounded-xl bg-ink-50 px-3.5 py-3 text-sm text-ink-500">
                本订单暂无售后记录
                {status === 1 || status === 2 || status === 3
                  ? '，如商品有问题，可在上方商品处点击「申请售后」。'
                  : '。'}
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {orderAfterSales.map((record) => {
                  const typeMeta = getAfterSaleTypeMeta(record.type);
                  return (
                    <li key={record.afterSaleNo}>
                      <Link
                        href={`/after-sales/${record.afterSaleNo}`}
                        className="block rounded-xl border border-ink-200/80 bg-surface p-3.5 transition-colors hover:border-brand-300 hover:bg-brand-50/30 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink-800">
                              {record.afterSaleNo}
                            </span>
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
                        </div>
                        <div className="mt-2 flex items-center gap-2.5">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-ink-100">
                            {record.imageUrl ? (
                              <img
                                src={record.imageUrl}
                                alt={record.productName}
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
                            <p className="truncate text-sm font-medium text-ink-800">
                              {record.productName}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-500">
                              数量 {record.quantity} 件 · 申请金额{' '}
                              {formatMoney(record.applyAmount)}
                              {safeCents(record.refundAmount) > 0
                                ? ` · 已退 ${formatMoney(record.refundAmount)}`
                                : ''}
                            </p>
                          </div>
                          <Icon name="chevron-right" size={16} className="shrink-0 text-ink-300" />
                        </div>
                        <p className="mt-2 text-[11px] text-ink-400">
                          申请时间：{formatDateTime(record.createdAt)}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* 右侧信息栏 */}
        <aside className="space-y-4">
          {/* 订单信息 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="receipt" size={17} className="text-brand-500" />
              订单信息
            </h2>
            <dl className="mt-3 space-y-2.5">
              <InfoRow label="订单编号">
                <button
                  type="button"
                  onClick={() => void handleCopyOrderNo()}
                  className="inline-flex items-center gap-1 rounded font-mono text-xs font-semibold text-ink-800 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  {order.orderNo}
                  <Icon name={copiedOrderNo ? 'check' : 'copy'} size={12} className="text-ink-400" />
                </button>
              </InfoRow>
              <InfoRow label="下单时间">
                <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>
              </InfoRow>
              <InfoRow label="订单来源">
                {ORDER_SOURCE_LABELS[order.source] ?? `未知来源（${order.source}）`}
              </InfoRow>
              {order.payDeadline ? (
                <InfoRow label="支付截止">
                  <span className="tabular-nums">{formatDateTime(order.payDeadline)}</span>
                </InfoRow>
              ) : null}
              {order.paidAt ? (
                <InfoRow label="支付时间">
                  <span className="tabular-nums">{formatDateTime(order.paidAt)}</span>
                </InfoRow>
              ) : null}
              {order.deliveredAt ? (
                <InfoRow label="发货时间">
                  <span className="tabular-nums">{formatDateTime(order.deliveredAt)}</span>
                </InfoRow>
              ) : null}
              {order.receivedAt ? (
                <InfoRow label="收货时间">
                  <span className="tabular-nums">{formatDateTime(order.receivedAt)}</span>
                </InfoRow>
              ) : null}
              {order.finishedAt ? (
                <InfoRow label="完成时间">
                  <span className="tabular-nums">{formatDateTime(order.finishedAt)}</span>
                </InfoRow>
              ) : null}
              {order.cancelledAt ? (
                <InfoRow label="取消时间">
                  <span className="tabular-nums">{formatDateTime(order.cancelledAt)}</span>
                </InfoRow>
              ) : null}
              {status === 2 && order.autoConfirmAt ? (
                <InfoRow label="自动确认">
                  <span className="tabular-nums">{formatDateTime(order.autoConfirmAt)}</span>
                </InfoRow>
              ) : null}
              {order.extendCount > 0 ? (
                <InfoRow label="延长收货">已延长 {order.extendCount} 次</InfoRow>
              ) : null}
              {order.cancelReason ? (
                <InfoRow label="取消原因">
                  <span className="break-words text-ink-600">{order.cancelReason}</span>
                </InfoRow>
              ) : null}
              {order.buyerRemark ? (
                <InfoRow label="买家备注">
                  <span className="break-words text-ink-600">{order.buyerRemark}</span>
                </InfoRow>
              ) : null}
            </dl>
          </section>

          {/* 支付信息 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="credit-card" size={17} className="text-brand-500" />
              支付信息
            </h2>
            {order.payment ? (
              <dl className="mt-3 space-y-2.5">
                <InfoRow label="支付单号">
                  <span className="font-mono text-xs font-semibold break-all text-ink-800">
                    {order.payment.paymentNo}
                  </span>
                </InfoRow>
                <InfoRow label="支付方式">
                  {PAYMENT_CHANNEL_LABELS[order.payment.channel] ??
                    `渠道 ${order.payment.channel}`}
                </InfoRow>
                <InfoRow label="支付状态">
                  <StatusBadge map={PAYMENT_STATUS} value={order.payment.status} size="sm" />
                </InfoRow>
                <InfoRow label="支付金额">
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {formatMoney(order.payment.amount)}
                  </span>
                </InfoRow>
                {safeCents(order.payment.refundedAmount) > 0 ? (
                  <InfoRow label="已退款">
                    <span className="text-danger-600 tabular-nums">
                      {formatMoney(order.payment.refundedAmount)}
                    </span>
                  </InfoRow>
                ) : null}
                {order.payment.transactionNo ? (
                  <InfoRow label="渠道交易号">
                    <span className="font-mono text-xs break-all text-ink-700">
                      {order.payment.transactionNo}
                    </span>
                  </InfoRow>
                ) : null}
                {order.payment.paidAt ? (
                  <InfoRow label="支付时间">
                    <span className="tabular-nums">{formatDateTime(order.payment.paidAt)}</span>
                  </InfoRow>
                ) : null}
                {order.payment.createdAt ? (
                  <InfoRow label="创建时间">
                    <span className="tabular-nums">{formatDateTime(order.payment.createdAt)}</span>
                  </InfoRow>
                ) : null}
              </dl>
            ) : (
              <div className="mt-3 rounded-xl bg-ink-50 px-3.5 py-3 text-sm text-ink-500">
                <p>暂无支付信息</p>
                {status === 0 ? (
                  <Button
                    size="sm"
                    className="mt-2.5"
                    disabled={busyAny}
                    onClick={() => router.push(`/pay/${encodeURIComponent(orderNo)}`)}
                  >
                    去支付
                  </Button>
                ) : null}
              </div>
            )}
          </section>

          {/* 发票 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="file-text" size={17} className="text-brand-500" />
                发票
              </h2>
              {order.invoice ? (
                <StatusBadge map={INVOICE_STATUS_META} value={order.invoice.status} size="sm" />
              ) : null}
            </div>

            {order.invoice ? (
              <dl className="mt-3 space-y-2.5">
                <InfoRow label="发票单号">
                  <span className="font-mono text-xs font-semibold break-all text-ink-800">
                    {order.invoice.invoiceNo}
                  </span>
                </InfoRow>
                <InfoRow label="发票类型">
                  {INVOICE_TYPE_LABELS[order.invoice.type] ?? `类型 ${order.invoice.type}`}
                </InfoRow>
                <InfoRow label="发票抬头">
                  <span className="break-words">{order.invoice.title}</span>
                </InfoRow>
                {order.invoice.type === 2 && order.invoice.taxNo ? (
                  <InfoRow label="企业税号">
                    <span className="font-mono text-xs break-all">{order.invoice.taxNo}</span>
                  </InfoRow>
                ) : null}
                <InfoRow label="接收邮箱">
                  <span className="break-all">{order.invoice.email}</span>
                </InfoRow>
                <InfoRow label="开票金额">
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {formatMoney(order.invoice.amount)}
                  </span>
                </InfoRow>
                <InfoRow label="发票内容">{order.invoice.content || '商品明细'}</InfoRow>
                <InfoRow label="申请时间">
                  <span className="tabular-nums">{formatDateTime(order.invoice.createdAt)}</span>
                </InfoRow>
                {order.invoice.invoicedAt ? (
                  <InfoRow label="开票时间">
                    <span className="tabular-nums">{formatDateTime(order.invoice.invoicedAt)}</span>
                  </InfoRow>
                ) : null}
                {order.invoice.redFlushedAt ? (
                  <InfoRow label="红冲时间">
                    <span className="tabular-nums">
                      {formatDateTime(order.invoice.redFlushedAt)}
                    </span>
                  </InfoRow>
                ) : null}
                {order.invoice.remark ? (
                  <InfoRow label="备注">
                    <span className="break-words text-ink-600">{order.invoice.remark}</span>
                  </InfoRow>
                ) : null}
              </dl>
            ) : canApplyInvoice ? (
              <div className="mt-3 rounded-xl bg-ink-50 px-3.5 py-3">
                <p className="text-sm text-ink-600">
                  订单已完成，尚未申请发票。可申请电子发票，开具后将发送至所填邮箱。
                </p>
                <Button
                  size="sm"
                  className="mt-2.5"
                  onClick={() => setInvoiceModalOpen(true)}
                  leftIcon={<Icon name="file-text" size={14} />}
                >
                  申请发票
                </Button>
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-ink-50 px-3.5 py-3 text-sm text-ink-500">
                <p>
                  {order.invoiceType === 1
                    ? '下单时已选择个人发票'
                    : order.invoiceType === 2
                      ? '下单时已选择企业发票'
                      : '未申请发票'}
                </p>
                <p className="mt-1 text-xs leading-5 text-ink-400">
                  {status === 3
                    ? '当前订单暂不可申请发票，如有疑问请联系客服。'
                    : '订单完成后可在此申请开具电子发票。'}
                </p>
              </div>
            )}
          </section>

          {/* 状态流水 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="history" size={17} className="text-brand-500" />
              状态流水
            </h2>
            {order.statusLogs.length === 0 ? (
              <p className="mt-3 text-sm text-ink-500">暂无状态记录</p>
            ) : (
              <ol className="mt-4" aria-label="订单状态流水">
                {[...order.statusLogs]
                  .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
                  .map((log, index, list) => {
                    const latest = index === list.length - 1;
                    const isLast = index === list.length - 1;
                    return (
                      <li key={`${log.createdAt}-${index}`} className={cn('relative flex gap-3', !isLast && 'pb-4')}>
                        {!isLast ? (
                          <span
                            aria-hidden="true"
                            className="absolute top-[16px] bottom-0 left-[6px] w-px bg-ink-200"
                          />
                        ) : null}
                        <span
                          aria-hidden="true"
                          className={cn(
                            'relative z-10 mt-1 inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-full',
                            latest ? 'bg-brand-500 ring-4 ring-brand-100' : 'bg-ink-300',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-medium text-ink-900">{log.action}</span>
                            {log.fromStatus !== log.toStatus ? (
                              <span className="text-[11px] text-ink-500">
                                {orderStatusLabel(log.fromStatus)} → {orderStatusLabel(log.toStatus)}
                              </span>
                            ) : null}
                            {latest ? (
                              <Tag tone="brand" variant="soft" size="sm">
                                最新
                              </Tag>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs leading-5 text-ink-400">
                            <span className="tabular-nums">{formatDateTime(log.createdAt)}</span>
                            {log.operatorName || getOperatorTypeLabel(log.operatorType)
                              ? ` · ${log.operatorName || getOperatorTypeLabel(log.operatorType)}`
                              : ''}
                          </p>
                          {log.reason ? (
                            <p className="mt-1 text-xs leading-5 break-words text-ink-500">
                              原因：{log.reason}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
              </ol>
            )}
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        title={confirmAction === 'cancel' ? '确认取消订单？' : '确认已收到商品？'}
        description={
          confirmAction === 'cancel'
            ? '取消后订单将关闭，占用的库存、优惠券与积分会原路释放，且不可恢复。'
            : '确认收货后订单将完成，积分将随后发放；请确保已收到并检查商品。'
        }
        confirmText={confirmAction === 'cancel' ? '取消订单' : '确认收货'}
        cancelText={confirmAction === 'cancel' ? '再想想' : '取消'}
        tone={confirmAction === 'cancel' ? 'danger' : 'default'}
        onConfirm={handleConfirmDialog}
      >
        <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-sm">
          <p className="font-medium text-ink-900">订单号：{order.orderNo}</p>
          <p className="mt-1 text-xs text-ink-500">
            共 {totalQuantity} 件商品，应付 {formatMoney(order.payAmount)}
          </p>
        </div>
      </ConfirmDialog>

      <ReviewCreateModal
        open={reviewItem !== null}
        orderNo={order.orderNo}
        item={reviewItem}
        onClose={() => setReviewItem(null)}
      />

      <AfterSaleApplyModal
        open={afterSaleItem !== null}
        order={order}
        item={afterSaleItem}
        onClose={() => setAfterSaleItem(null)}
      />

      <InvoiceApplyModal
        open={invoiceModalOpen}
        orderNo={order.orderNo}
        amount={order.payAmount}
        onClose={() => setInvoiceModalOpen(false)}
      />
    </div>
  );
}

export default OrderDetailClient;
