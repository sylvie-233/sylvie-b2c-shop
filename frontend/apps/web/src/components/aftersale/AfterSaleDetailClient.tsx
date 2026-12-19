'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, apiCall } from '@sylvie/api-client';
import {
  AFTER_SALE_STATUS,
  ORDER_STATUS,
  cn,
  formatDateTime,
  formatMoney,
  yuanToCents,
} from '@sylvie/shared';
import {
  Button,
  ConfirmDialog,
  Icon,
  Skeleton,
  StatusBadge,
  Tag,
  useToast,
  type IconName,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import {
  copyText,
  getAfterSaleTypeMeta,
  getOperatorTypeLabel,
} from '@/components/orders/order-utils';
import { AppealModal } from './AppealModal';
import { ShipBackModal } from './ShipBackModal';

type AfterSaleDetailDto = ApiSchemas['AfterSaleDetailDto'];

const AFTER_SALE_NOT_FOUND_CODE = 60001;
const AFTER_SALE_NOT_ALLOWED_CODE = 60005;

const STATUS_HERO: Record<
  number,
  { icon: IconName; bg: string; border: string; iconBg: string; iconColor: string }
> = {
  0: {
    icon: 'clock',
    bg: 'from-warning-50 to-surface',
    border: 'border-warning-200',
    iconBg: 'bg-warning-100',
    iconColor: 'text-warning-600',
  },
  1: {
    icon: 'package',
    bg: 'from-info-50 to-surface',
    border: 'border-info-200',
    iconBg: 'bg-info-100',
    iconColor: 'text-info-600',
  },
  2: {
    icon: 'truck',
    bg: 'from-brand-50 to-surface',
    border: 'border-brand-200',
    iconBg: 'bg-brand-100',
    iconColor: 'text-brand-600',
  },
  3: {
    icon: 'wallet',
    bg: 'from-info-50 to-surface',
    border: 'border-info-200',
    iconBg: 'bg-info-100',
    iconColor: 'text-info-600',
  },
  4: {
    icon: 'truck',
    bg: 'from-brand-50 to-surface',
    border: 'border-brand-200',
    iconBg: 'bg-brand-100',
    iconColor: 'text-brand-600',
  },
  5: {
    icon: 'check-circle',
    bg: 'from-success-50 to-surface',
    border: 'border-success-200',
    iconBg: 'bg-success-100',
    iconColor: 'text-success-600',
  },
  6: {
    icon: 'x-circle',
    bg: 'from-danger-50 to-surface',
    border: 'border-danger-200',
    iconBg: 'bg-danger-100',
    iconColor: 'text-danger-600',
  },
  7: {
    icon: 'x-circle',
    bg: 'from-ink-100 to-surface',
    border: 'border-ink-200',
    iconBg: 'bg-ink-200',
    iconColor: 'text-ink-500',
  },
};

interface StepItem {
  label: string;
  state: 'done' | 'current' | 'pending' | 'danger' | 'neutral';
}

function safeCents(value: string): number {
  try {
    return Math.max(0, yuanToCents(value));
  } catch {
    return 0;
  }
}

function afterSaleStatusLabel(status: number | null | undefined): string {
  if (status === null || status === undefined) return '未知';
  const meta = AFTER_SALE_STATUS[status as keyof typeof AFTER_SALE_STATUS];
  return meta?.label ?? String(status);
}


function statusDescription(detail: AfterSaleDetailDto): string {
  switch (detail.status) {
    case 0:
      return '售后申请已提交，商家将在 72 小时内审核，请耐心等待。';
    case 1:
      return detail.type === 0
        ? '商家已同意售后申请，正在为您处理退款。'
        : '商家已同意售后申请，请在规定时间内寄回商品并填写退回物流单号。';
    case 2:
      return '商品已寄回，等待商家收货确认。商家确认收货后将为您处理退款或换货。';
    case 3:
      return '商家已确认收货，退款处理中，请留意原支付渠道到账通知。';
    case 4:
      return '商家已为您重新发货，请注意查收换货商品。';
    case 5:
      return detail.type === 2
        ? '换货已完成，感谢您的理解与支持。'
        : '售后已完成，退款将原路退回，请留意到账通知。';
    case 6:
      return '商家拒绝了本次售后申请，您可以在下方查看拒绝原因；如有异议可申请一次申诉。';
    case 7:
      return '售后单已关闭，订单将恢复至申请售后前的状态。';
    default:
      return '';
  }
}

function buildSteps(detail: AfterSaleDetailDto): StepItem[] {
  const status = detail.status;
  if (status === 6) {
    return [
      { label: '提交申请', state: 'done' },
      { label: '商家审核', state: 'done' },
      { label: '已拒绝', state: 'danger' },
    ];
  }
  if (status === 7) {
    return [
      { label: '提交申请', state: 'done' },
      { label: '已关闭', state: 'neutral' },
    ];
  }

  let labels: string[];
  if (detail.type === 0) {
    labels = ['提交申请', '审核', '退款处理', '完成'];
  } else if (detail.type === 1) {
    labels = ['提交申请', '审核', '寄回商品', '退款处理', '完成'];
  } else {
    labels = ['提交申请', '审核', '寄回商品', '换货发货', '完成'];
  }

  let currentIndex: number;
  if (detail.type === 0) {
    currentIndex = status === 0 ? 1 : status === 3 ? 2 : status === 5 ? 3 : 1;
  } else {
    currentIndex =
      status === 0 ? 1 : status === 1 ? 2 : status === 2 ? 3 : status === 3 || status === 4 ? 3 : status === 5 ? 4 : 1;
  }

  return labels.map((label, index) => {
    if (status === 5) return { label, state: 'done' };
    if (index < currentIndex) return { label, state: 'done' };
    if (index === currentIndex) return { label, state: 'current' };
    return { label, state: 'pending' };
  });
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right text-ink-800">{children}</dd>
    </div>
  );
}

function StatusSteps({ steps }: { steps: StepItem[] }) {
  return (
    <ol
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      aria-label="售后处理进度"
    >
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const circleClass =
          step.state === 'done'
            ? 'bg-success-500 text-white'
            : step.state === 'current'
              ? 'bg-brand-500 text-white ring-4 ring-brand-100'
              : step.state === 'danger'
                ? 'bg-danger-500 text-white'
                : step.state === 'neutral'
                  ? 'bg-ink-400 text-white'
                  : 'bg-ink-100 text-ink-400';
        return (
          <li
            key={`${step.label}-${index}`}
            className="relative flex flex-col items-center text-center"
          >
            {!isLast ? (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-3 left-1/2 h-0.5 w-full',
                  step.state === 'done' ? 'bg-success-500' : 'bg-ink-200',
                )}
              />
            ) : null}
            <span
              className={cn(
                'relative z-10 inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold',
                circleClass,
              )}
            >
              {step.state === 'done' ? (
                <Icon name="check" size={13} strokeWidth={3} />
              ) : step.state === 'danger' ? (
                <Icon name="x" size={13} strokeWidth={3} />
              ) : step.state === 'neutral' ? (
                <Icon name="minus" size={13} strokeWidth={3} />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={cn(
                'mt-1.5 text-[11px] leading-4 sm:text-xs',
                step.state === 'current'
                  ? 'font-semibold text-brand-700'
                  : step.state === 'done'
                    ? 'text-ink-700'
                    : step.state === 'danger'
                      ? 'text-danger-700'
                      : 'text-ink-400',
              )}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function AfterSaleDetailSkeleton() {
  return (
    <div
      className="shop-container py-5 pb-28 md:py-8 md:pb-12"
      role="status"
      aria-live="polite"
      aria-label="售后详情加载中"
    >
      <Skeleton className="h-4 w-40" />
      <div className="mt-4 rounded-2xl border border-ink-200/70 bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-4">
          <Skeleton className="h-14 w-14" radius="xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
      </div>
      <div className="mt-4 rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
        <Skeleton className="h-4 w-24" />
        <div className="mt-5 flex items-center justify-between gap-3">
          {[0, 1, 2, 3].map((step) => (
            <div key={step} className="flex flex-1 flex-col items-center gap-2">
              <Skeleton className="h-6 w-6" radius="full" />
              <Skeleton className="h-3 w-14" />
            </div>
          ))}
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
        <div className="rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs">
          <Skeleton className="h-4 w-24" />
          <div className="mt-4 space-y-4">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex gap-3">
                <Skeleton className="h-3 w-3" radius="full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">正在加载售后详情…</span>
    </div>
  );
}

export function AfterSaleDetailClient() {
  const params = useParams<{ no: string }>();
  const rawNo = params?.no;
  const afterSaleNo = typeof rawNo === 'string' ? rawNo : (rawNo?.[0] ?? '');
  const queryClient = useQueryClient();
  const toast = useToast();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [shipBackOpen, setShipBackOpen] = useState(false);
  const [appealOpen, setAppealOpen] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.afterSale(afterSaleNo),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/after-sales/{no}', {
          params: { path: { no: afterSaleNo } },
        }),
      ),
    enabled: Boolean(afterSaleNo),
    staleTime: 0,
  });
  const detail = detailQuery.data;

  const applyUpdated = (next: AfterSaleDetailDto) => {
    queryClient.setQueryData(queryKeys.afterSale(afterSaleNo), next);
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['after-sales'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.order(next.orderNo) }),
      queryClient.invalidateQueries({ queryKey: ['orders'] }),
      queryClient.invalidateQueries({ queryKey: ['order-counts'] }),
    ]);
  };

  const handleCancel = async (): Promise<void> => {
    try {
      const next = await apiCall(
        portalClient.POST('/api/portal/after-sales/{no}/cancel', {
          params: { path: { no: afterSaleNo } },
          body: { reason: '用户取消' },
        }),
      );
      toast.success('售后申请已取消');
      applyUpdated(next);
    } catch (error) {
      toast.error(getErrorMessage(error));
      throw error;
    }
  };

  const handleCopyTracking = async (trackingNo: string) => {
    if (!trackingNo) return;
    const ok = await copyText(trackingNo);
    if (ok) {
      setCopiedTracking(trackingNo);
      toast.success('运单号已复制');
      window.setTimeout(() => setCopiedTracking((prev) => (prev === trackingNo ? null : prev)), 1600);
    } else {
      toast.error('复制失败，请手动复制');
    }
  };

  if (!afterSaleNo) {
    return (
      <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="undo"
            title="售后单号缺失"
            description="请从「售后 / 退款」列表中进入售后详情。"
            actionLabel="返回售后列表"
            actionHref="/after-sales"
          />
        </div>
      </div>
    );
  }

  if (detailQuery.isPending && !detail) {
    return <AfterSaleDetailSkeleton />;
  }

  if (detailQuery.isError && !detail) {
    const notFound =
      detailQuery.error instanceof ApiError &&
      (detailQuery.error.code === AFTER_SALE_NOT_FOUND_CODE ||
        detailQuery.error.code === AFTER_SALE_NOT_ALLOWED_CODE);
    if (notFound) {
      return (
        <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
          <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
            <EmptyBlock
              icon="undo"
              title="售后单不存在或无权查看"
              description="该售后单可能已被删除，或不属于当前登录账号。"
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/after-sales"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    返回售后列表
                  </Link>
                  <Link
                    href="/orders"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    查看我的订单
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
          <h2 className="mt-4 text-lg font-semibold text-ink-900">售后详情加载失败</h2>
          <p className="mt-1.5 text-sm text-ink-500">{getErrorMessage(detailQuery.error)}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button
              onClick={() => void detailQuery.refetch()}
              loading={detailQuery.isFetching}
              leftIcon={<Icon name="refresh" size={15} />}
            >
              重新加载
            </Button>
            <Link
              href="/after-sales"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              返回售后列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return <AfterSaleDetailSkeleton />;
  }

  const status = detail.status;
  const hero = STATUS_HERO[status] ?? STATUS_HERO[0]!;
  const typeMeta = getAfterSaleTypeMeta(detail.type);
  const steps = buildSteps(detail);
  const isReturnOrExchange = detail.type === 1 || detail.type === 2;
  const canCancel = status === 0 || status === 1;
  const canShipBack =
    isReturnOrExchange && status === 1 && !detail.returnTrackingNo;
  const canAppeal = status === 6 && detail.appealStatus === 0;

  const approvedCents = safeCents(detail.approvedAmount);
  const refundCents = safeCents(detail.refundAmount);

  const remainingText = (() => {
    if (status !== 0) return null;
    if (detail.overdue) return '审核已超时，系统将自动处理';
    if (Number.isFinite(detail.remainingHours) && detail.remainingHours > 0) {
      const hours = detail.remainingHours;
      return hours < 1
        ? '剩余审核时间不足 1 小时'
        : `剩余审核时间约 ${hours.toFixed(1)} 小时`;
    }
    return null;
  })();

  return (
    <div className="shop-container py-5 pb-28 md:py-8 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="面包屑" className="flex items-center gap-1 text-xs text-ink-400">
          <Link href="/" className="transition-colors hover:text-brand-600">
            首页
          </Link>
          <Icon name="chevron-right" size={12} />
          <Link href="/after-sales" className="transition-colors hover:text-brand-600">
            售后 / 退款
          </Link>
          <Icon name="chevron-right" size={12} />
          <span className="text-ink-600">售后详情</span>
        </nav>
        <Link
          href="/after-sales"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-3.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          <Icon name="arrow-left" size={15} />
          返回售后列表
        </Link>
      </div>

      {/* 状态头 */}
      <section
        className={cn(
          'mt-4 rounded-2xl border bg-gradient-to-br p-5 shadow-xs sm:p-6',
          hero.border,
          hero.bg,
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className={cn(
                'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-xs sm:h-14 sm:w-14',
                hero.iconBg,
                hero.iconColor,
              )}
            >
              <Icon name={hero.icon} size={26} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
                  {afterSaleStatusLabel(status)}
                </h1>
                <StatusBadge map={AFTER_SALE_STATUS} value={status} size="sm" />
                <Tag tone={typeMeta.tone} variant="soft" size="sm">
                  {typeMeta.label}
                </Tag>
                {detail.appealStatus === 1 ? (
                  <Tag tone="warning" variant="soft" size="sm">
                    已申诉
                  </Tag>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm leading-6 text-ink-600">{statusDescription(detail)}</p>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                <span>
                  售后单号：
                  <span className="font-mono font-semibold text-ink-800">{detail.afterSaleNo}</span>
                </span>
                <span aria-hidden="true" className="hidden h-3 w-px bg-ink-300 sm:block" />
                <span className="tabular-nums">申请时间：{formatDateTime(detail.createdAt)}</span>
                {detail.finishedAt ? (
                  <span className="tabular-nums">完成时间：{formatDateTime(detail.finishedAt)}</span>
                ) : null}
              </div>

              {remainingText ? (
                <p
                  className={cn(
                    'mt-2 text-xs leading-5',
                    detail.overdue ? 'font-medium text-danger-600' : 'text-ink-500',
                  )}
                >
                  {remainingText}
                </p>
              ) : null}

              {status === 6 && detail.rejectReason ? (
                <p className="mt-2 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs leading-5 text-danger-700">
                  拒绝原因：{detail.rejectReason}
                </p>
              ) : null}

              {status === 7 && detail.closeReason ? (
                <p className="mt-2 rounded-lg border border-ink-200 bg-surface/80 px-3 py-2 text-xs leading-5 text-ink-600">
                  关闭原因：{detail.closeReason}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              {canCancel ? (
                <Button variant="outline" onClick={() => setCancelOpen(true)}>
                  取消售后
                </Button>
              ) : null}
              {canShipBack ? (
                <Button
                  onClick={() => setShipBackOpen(true)}
                  leftIcon={<Icon name="truck" size={15} />}
                >
                  填写寄回物流
                </Button>
              ) : null}
              {canAppeal ? (
                <Button
                  onClick={() => setAppealOpen(true)}
                  leftIcon={<Icon name="message-square" size={15} />}
                >
                  申请申诉
                </Button>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="sm"
              loading={detailQuery.isFetching}
              onClick={() => void detailQuery.refetch()}
              leftIcon={!detailQuery.isFetching ? <Icon name="refresh" size={14} /> : undefined}
              className="self-start sm:self-end"
            >
              刷新状态
            </Button>
          </div>
        </div>
      </section>

      {detailQuery.isError ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-2.5 text-xs text-warning-700"
        >
          <span className="flex items-center gap-1.5">
            <Icon name="alert-circle" size={14} />
            详情刷新失败：{getErrorMessage(detailQuery.error)}
          </span>
          <button
            type="button"
            onClick={() => void detailQuery.refetch()}
            className="font-semibold underline underline-offset-2 hover:text-warning-700 focus-visible:outline-none"
          >
            重试
          </button>
        </div>
      ) : null}

      {/* 处理进度 */}
      <section className="mt-4 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
          <Icon name="list" size={17} className="text-brand-500" />
          处理进度
        </h2>
        <div className="mt-4">
          <StatusSteps steps={steps} />
        </div>
      </section>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* 商品与订单 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="package" size={17} className="text-brand-500" />
              商品与订单
            </h2>

            <div className="mt-3 flex gap-3 rounded-xl border border-ink-200/80 bg-ink-50/50 p-3.5">
              <Link
                href={`/product/${detail.item.productId}`}
                className="block h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-ink-100 sm:h-20 sm:w-20"
                aria-label={`查看商品 ${detail.item.productName}`}
              >
                {detail.item.imageUrl ? (
                  <img
                    src={detail.item.imageUrl}
                    alt={detail.item.productName}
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
                <Link
                  href={`/product/${detail.item.productId}`}
                  className="line-clamp-2 text-sm leading-5 font-semibold text-ink-900 transition-colors hover:text-brand-600"
                >
                  {detail.item.productName}
                </Link>
                {detail.item.skuName ? (
                  <p className="mt-1 inline-flex max-w-full items-center truncate rounded-md bg-ink-100 px-2 py-0.5 text-[11px] leading-4 text-ink-600">
                    {detail.item.skuName}
                  </p>
                ) : null}
                <p className="mt-1.5 text-xs text-ink-500">
                  单价 {formatMoney(detail.item.price)} · 购买数量 {detail.item.quantity} 件 · 实付{' '}
                  <span className="font-medium text-ink-800">
                    {formatMoney(detail.item.payAmount)}
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200/80 bg-surface px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-xs text-ink-500">关联订单</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/orders/${encodeURIComponent(detail.order.orderNo)}`}
                    className="font-mono text-xs font-semibold text-ink-900 underline-offset-2 transition-colors hover:text-brand-600 hover:underline"
                  >
                    {detail.order.orderNo}
                  </Link>
                  <StatusBadge map={ORDER_STATUS} value={detail.order.orderStatus} size="sm" />
                  <span className="text-xs text-ink-500">
                    实付 {formatMoney(detail.order.payAmount)}
                  </span>
                </div>
              </div>
              <Link
                href={`/orders/${encodeURIComponent(detail.order.orderNo)}`}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-50 px-3 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                查看订单详情
                <Icon name="chevron-right" size={13} />
              </Link>
            </div>
          </section>

          {/* 申请信息 */}
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="file-text" size={17} className="text-brand-500" />
              申请信息
            </h2>
            <dl className="mt-3 space-y-2.5">
              <InfoRow label="售后单号">
                <span className="font-mono text-xs font-semibold text-ink-800">
                  {detail.afterSaleNo}
                </span>
              </InfoRow>
              <InfoRow label="售后类型">
                <Tag tone={typeMeta.tone} variant="soft" size="sm">
                  {typeMeta.label}
                </Tag>
              </InfoRow>
              <InfoRow label="当前状态">
                <StatusBadge map={AFTER_SALE_STATUS} value={status} size="sm" />
              </InfoRow>
              <InfoRow label="售后原因">{detail.reasonText || detail.reasonCode || '—'}</InfoRow>
              <InfoRow label="申请数量">{detail.quantity} 件</InfoRow>
              <InfoRow label={detail.type === 2 ? '退款金额' : '申请金额'}>
                {detail.type === 2 ? (
                  <span className="text-ink-500">换货（无需退款）</span>
                ) : (
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {formatMoney(detail.applyAmount)}
                  </span>
                )}
              </InfoRow>
              {detail.type !== 2 && approvedCents > 0 ? (
                <InfoRow label="审核金额">
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {formatMoney(detail.approvedAmount)}
                  </span>
                </InfoRow>
              ) : null}
              {detail.type !== 2 && refundCents > 0 ? (
                <InfoRow label="退款金额">
                  <span className="font-semibold text-brand-600 tabular-nums">
                    {formatMoney(detail.refundAmount)}
                  </span>
                </InfoRow>
              ) : null}
              {detail.refundNo ? (
                <InfoRow label="退款单号">
                  <span className="font-mono text-xs font-semibold break-all text-ink-800">
                    {detail.refundNo}
                  </span>
                </InfoRow>
              ) : null}
              <InfoRow label="申请时间">
                <span className="tabular-nums">{formatDateTime(detail.createdAt)}</span>
              </InfoRow>
              {detail.auditedAt ? (
                <InfoRow label="审核时间">
                  <span className="tabular-nums">{formatDateTime(detail.auditedAt)}</span>
                </InfoRow>
              ) : null}
              {detail.receivedAt ? (
                <InfoRow label="收货时间">
                  <span className="tabular-nums">{formatDateTime(detail.receivedAt)}</span>
                </InfoRow>
              ) : null}
              {detail.finishedAt ? (
                <InfoRow label="完成时间">
                  <span className="tabular-nums">{formatDateTime(detail.finishedAt)}</span>
                </InfoRow>
              ) : null}
            </dl>

            {status === 6 && detail.rejectReason ? (
              <div className="mt-4 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3">
                <p className="text-xs font-semibold text-danger-700">商家拒绝原因</p>
                <p className="mt-1 text-sm leading-6 break-words text-danger-700">
                  {detail.rejectReason}
                </p>
                {detail.auditedAt ? (
                  <p className="mt-1 text-[11px] text-danger-600/80 tabular-nums">
                    审核时间：{formatDateTime(detail.auditedAt)}
                  </p>
                ) : null}
              </div>
            ) : null}

            {status === 7 && detail.closeReason ? (
              <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3">
                <p className="text-xs font-semibold text-ink-700">关闭原因</p>
                <p className="mt-1 text-sm leading-6 break-words text-ink-600">
                  {detail.closeReason}
                </p>
              </div>
            ) : null}

            {detail.appealStatus === 1 ? (
              <div className="mt-4 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-warning-700">申诉记录</p>
                  {detail.appealAt ? (
                    <span className="text-[11px] text-warning-700 tabular-nums">
                      申诉时间：{formatDateTime(detail.appealAt)}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-sm leading-6 break-words text-ink-800">
                  {detail.appealText || '—'}
                </p>
                {status === 0 ? (
                  <p className="mt-1.5 text-[11px] leading-4 text-warning-700">
                    申诉已提交，售后单已重新进入待审核。
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-4">
              <h3 className="text-xs font-semibold text-ink-700">问题描述</h3>
              {detail.description ? (
                <p className="mt-1.5 rounded-xl bg-ink-50 px-3.5 py-3 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
                  {detail.description}
                </p>
              ) : (
                <p className="mt-1.5 rounded-xl bg-ink-50 px-3.5 py-3 text-sm text-ink-400">
                  未填写问题描述
                </p>
              )}
            </div>

            <div className="mt-4">
              <h3 className="text-xs font-semibold text-ink-700">
                凭证图片
                {detail.images.length > 0 ? (
                  <span className="ml-1 font-normal text-ink-400">
                    （{detail.images.length} 张）
                  </span>
                ) : null}
              </h3>
              {detail.images.length > 0 ? (
                <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {detail.images.map((url, index) => (
                    <a
                      key={`${url}-${index}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="group relative block aspect-square overflow-hidden rounded-xl border border-ink-200 bg-ink-100 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      aria-label={`查看凭证图片 ${index + 1}`}
                    >
                      <img
                        src={url}
                        alt={`售后凭证 ${index + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-sm text-ink-400">未上传凭证图片</p>
              )}
            </div>
          </section>

          {/* 退货 / 换货物流 */}
          {isReturnOrExchange ? (
            <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Icon name="truck" size={17} className="text-brand-500" />
                {detail.type === 2 ? '退货 / 换货物流' : '退货物流'}
              </h2>

              <div className="mt-3 rounded-xl border border-ink-200/80 bg-ink-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                    <Icon name="arrow-left" size={15} className="text-brand-500" />
                    退回物流
                  </h3>
                  {detail.returnShippedAt ? (
                    <span className="text-xs text-ink-500 tabular-nums">
                      寄回时间：{formatDateTime(detail.returnShippedAt)}
                    </span>
                  ) : null}
                </div>

                {detail.returnTrackingNo ? (
                  <dl className="mt-3 space-y-2">
                    <InfoRow label="快递公司">{detail.returnCompanyName || '—'}</InfoRow>
                    <InfoRow label="运单号">
                      <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <span className="rounded-md border border-ink-200 bg-surface px-2 py-0.5 font-mono text-xs font-semibold break-all text-ink-800">
                          {detail.returnTrackingNo}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyTracking(detail.returnTrackingNo)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                        >
                          <Icon
                            name={copiedTracking === detail.returnTrackingNo ? 'check' : 'copy'}
                            size={13}
                          />
                          复制
                        </button>
                      </span>
                    </InfoRow>
                  </dl>
                ) : status === 1 ? (
                  <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs leading-5 text-warning-700">
                    <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
                    尚未填写寄回物流，请点击上方「填写寄回物流」提交快递公司与运单号。
                  </p>
                ) : (
                  <p className="mt-3 text-xs leading-5 text-ink-500">暂无退回物流信息。</p>
                )}
              </div>

              {detail.type === 2 ? (
                <div className="mt-3 rounded-xl border border-ink-200/80 bg-ink-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                      <Icon name="rotate-ccw" size={15} className="text-brand-500" />
                      换货发货物流
                    </h3>
                    {detail.exchangeDeliveredAt ? (
                      <span className="text-xs text-ink-500 tabular-nums">
                        发货时间：{formatDateTime(detail.exchangeDeliveredAt)}
                      </span>
                    ) : null}
                  </div>

                  {detail.exchangeTrackingNo ? (
                    <dl className="mt-3 space-y-2">
                      <InfoRow label="快递公司">{detail.exchangeCompanyName || '—'}</InfoRow>
                      <InfoRow label="运单号">
                        <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <span className="rounded-md border border-ink-200 bg-surface px-2 py-0.5 font-mono text-xs font-semibold break-all text-ink-800">
                            {detail.exchangeTrackingNo}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyTracking(detail.exchangeTrackingNo)}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                          >
                            <Icon
                              name={copiedTracking === detail.exchangeTrackingNo ? 'check' : 'copy'}
                              size={13}
                            />
                            复制
                          </button>
                        </span>
                      </InfoRow>
                    </dl>
                  ) : status === 4 || status === 5 ? (
                    <p className="mt-3 text-xs leading-5 text-ink-500">
                      {status === 4
                        ? '商家正在安排换货发货，发货后将在此展示物流信息。'
                        : '暂无换货发货物流信息。'}
                    </p>
                  ) : (
                    <p className="mt-3 text-xs leading-5 text-ink-500">
                      商家收到退回商品并确认后，将为您重新发货。
                    </p>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* 状态流水 */}
        <aside>
          <section className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5 lg:sticky lg:top-24">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Icon name="history" size={17} className="text-brand-500" />
              状态流水
            </h2>
            {detail.logs.length === 0 ? (
              <p className="mt-3 text-sm text-ink-500">暂无状态记录</p>
            ) : (
              <ol className="mt-4" aria-label="售后状态流水">
                {[...detail.logs]
                  .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
                  .map((log, index, list) => {
                    const latest = index === list.length - 1;
                    const isLast = index === list.length - 1;
                    return (
                      <li
                        key={`${log.createdAt}-${index}`}
                        className={cn('relative flex gap-3', !isLast && 'pb-4')}
                      >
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
                                {afterSaleStatusLabel(log.fromStatus)} →{' '}
                                {afterSaleStatusLabel(log.toStatus)}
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
                          {log.remark ? (
                            <p className="mt-1 text-xs leading-5 break-words text-ink-500">
                              {log.remark}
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
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="确认取消售后申请？"
        description="取消后售后单将关闭，订单将恢复至申请售后前的状态；如仍有问题可重新发起申请。"
        confirmText="取消售后"
        cancelText="再想想"
        tone="danger"
        onConfirm={handleCancel}
      >
        <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-sm">
          <p className="font-medium text-ink-900">售后单号：{detail.afterSaleNo}</p>
          <p className="mt-1 text-xs text-ink-500">
            商品：{detail.item.productName} × {detail.quantity}
          </p>
        </div>
      </ConfirmDialog>

      <ShipBackModal
        open={shipBackOpen}
        afterSaleNo={detail.afterSaleNo}
        onClose={() => setShipBackOpen(false)}
        onSuccess={applyUpdated}
      />

      <AppealModal
        open={appealOpen}
        afterSaleNo={detail.afterSaleNo}
        rejectReason={detail.rejectReason}
        onClose={() => setAppealOpen(false)}
        onSuccess={applyUpdated}
      />
    </div>
  );
}

export default AfterSaleDetailClient;
