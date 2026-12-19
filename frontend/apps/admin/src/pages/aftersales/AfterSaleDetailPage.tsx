import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  Icon,
  Modal,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
} from '@sylvie/ui';
import {
  AFTER_SALE_STATUS,
  ORDER_STATUS,
  formatDateTime,
  formatMoney,
  getAfterSaleStatusMeta,
} from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { AfterSaleProgress } from './components/AfterSaleProgress';
import { AuditModal } from './components/AuditModal';
import { ConfirmReceiptModal } from './components/ConfirmReceiptModal';
import { ExchangeDeliverModal } from './components/ExchangeDeliverModal';
import { RefundModal } from './components/RefundModal';
import {
  describeRemainingHours,
  getAfterSaleTypeMeta,
  getOperatorTypeLabel,
  isPositiveAmount,
} from './components/afterSaleMeta';

type AfterSaleDetailDto = components['schemas']['AfterSaleDetailDto'];

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-xs leading-5 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm leading-5 break-words text-ink-800">{children}</dd>
    </div>
  );
}

function isFailureAction(action: string): boolean {
  return action.includes('退款失败') || action.includes('售后完成失败');
}

function AfterSaleDetailSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载售后详情">
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-6 w-16" radius="lg" />
            <Skeleton className="h-6 w-20" radius="lg" />
            <Skeleton className="ml-auto h-4 w-40" />
          </div>
          <div className="flex items-center justify-between gap-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex flex-1 flex-col items-center gap-2">
                <Skeleton className="h-7 w-7" radius="full" />
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-3 w-20" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-3">
                <Skeleton className="h-16 w-16 shrink-0" radius="xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
              <Skeleton className="h-16 w-full" radius="xl" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-20 w-full" radius="xl" />
            </CardContent>
          </Card>
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="flex justify-between gap-3">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function AfterSaleDetailError({
  message,
  code,
  onRetry,
  retrying,
  onBack,
}: {
  message: string;
  code?: number;
  onRetry?: () => void;
  retrying?: boolean;
  onBack: () => void;
}) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">售后详情加载失败</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button
              leftIcon={<Icon name="refresh" size={15} />}
              loading={Boolean(retrying)}
              onClick={onRetry}
            >
              重试
            </Button>
          ) : null}
          <Button
            variant="outline"
            leftIcon={<Icon name="arrow-left" size={15} />}
            onClick={onBack}
          >
            返回售后列表
          </Button>
        </div>
      </div>
    </Card>
  );
}

function FailureLogAlert({
  action,
  remark,
  createdAt,
  onRetry,
}: {
  action: string;
  remark: string;
  createdAt: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700"
    >
      <div className="flex min-w-0 items-start gap-2">
        <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">上次退款执行失败（{action || '退款失败'}）</p>
          <p className="mt-1 break-words">{remark || '未返回具体失败原因'}</p>
          <p className="mt-1 text-[11px] text-danger-600/80">{formatDateTime(createdAt)}</p>
        </div>
      </div>
      {onRetry ? (
        <Button size="sm" leftIcon={<Icon name="refresh" size={13} />} onClick={onRetry}>
          重试退款
        </Button>
      ) : null}
    </div>
  );
}

/** 售后详情：状态与进度、商品/订单、申请与凭证预览、金额、物流、处理记录及按状态与权限开放的操作。 */
export default function AfterSaleDetailPage() {
  const { no = '' } = useParams<{ no: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();

  const [auditOpen, setAuditOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const canViewOrder = hasPerm('order:view');
  const detailKey = useMemo(() => ['admin', 'after-sales', 'detail', no] as const, [no]);

  const query = useQuery({
    queryKey: detailKey,
    queryFn: () =>
      apiCall<AfterSaleDetailDto>(
        adminClient.GET('/api/admin/after-sales/{no}', { params: { path: { no } } }),
      ),
    enabled: Boolean(no),
  });

  const handleUpdated = useCallback(
    (updated: AfterSaleDetailDto) => {
      queryClient.setQueryData(['admin', 'after-sales', 'detail', no], updated);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'after-sales', 'list'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'after-sales', 'stats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'after-sales', 'by-order'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
    [no, queryClient],
  );

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('售后信息已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新售后信息失败'));
    }
  };

  const goBack = () => navigate('/after-sales/list');

  if (!no) {
    return (
      <div className="space-y-5">
        <PageHeader title="售后详情" description="查看售后凭证、处理记录与退款信息" />
        <AfterSaleDetailError message="缺少售后单号，无法加载售后详情" onBack={goBack} />
      </div>
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="售后详情"
          description={`售后单号 ${no}`}
          actions={
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={15} />}
              onClick={goBack}
            >
              返回售后列表
            </Button>
          }
        />
        <AfterSaleDetailSkeleton />
      </div>
    );
  }

  const detail = query.data;
  if (!detail) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="售后详情"
          description={`售后单号 ${no}`}
          actions={
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={15} />}
              onClick={goBack}
            >
              返回售后列表
            </Button>
          }
        />
        <AfterSaleDetailError
          message={getErrorMessage(query.error, '售后单不存在或已被删除')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
          onBack={goBack}
        />
      </div>
    );
  }

  const typeMeta = getAfterSaleTypeMeta(detail.type);
  const failureLog = [...detail.logs].reverse().find((log) => isFailureAction(log.action));
  const remainingOverdue = detail.overdue || detail.remainingHours <= 0;
  const remainingTight = !remainingOverdue && detail.remainingHours <= 24;

  const canAudit = hasPerm('aftersale:audit') && detail.status === 0;
  const canReceive = hasPerm('aftersale:receive') && detail.status === 2;
  const canRefund = hasPerm('aftersale:refund') && detail.status === 3 && detail.type !== 2;
  const canExchange = hasPerm('aftersale:exchange') && detail.type === 2 && detail.status === 4;

  const headerActions = (
    <>
      {canAudit ? (
        <Button
          leftIcon={<Icon name="clipboard-check" size={15} />}
          onClick={() => setAuditOpen(true)}
        >
          审核售后
        </Button>
      ) : null}
      {canReceive ? (
        <Button leftIcon={<Icon name="package" size={15} />} onClick={() => setReceiptOpen(true)}>
          确认收货
        </Button>
      ) : null}
      {canRefund ? (
        <Button leftIcon={<Icon name="wallet" size={15} />} onClick={() => setRefundOpen(true)}>
          {failureLog ? '重试退款' : '执行退款'}
        </Button>
      ) : null}
      {canExchange ? (
        <Button leftIcon={<Icon name="truck" size={15} />} onClick={() => setExchangeOpen(true)}>
          换货发货
        </Button>
      ) : null}
      <Button
        variant="outline"
        leftIcon={<Icon name="refresh" size={15} />}
        loading={query.isFetching}
        onClick={() => void handleRefresh()}
      >
        刷新
      </Button>
      <Button variant="outline" leftIcon={<Icon name="arrow-left" size={15} />} onClick={goBack}>
        返回列表
      </Button>
    </>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="售后详情"
        description={`售后单号 ${detail.afterSaleNo} · 订单号 ${detail.orderNo}`}
        actions={headerActions}
      />

      {query.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon name="alert-circle" size={14} className="shrink-0" />
            <span className="break-words">刷新失败：{getErrorMessage(query.error)}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            loading={query.isFetching}
            onClick={() => void handleRefresh()}
          >
            重试
          </Button>
        </div>
      ) : null}

      {/* 状态头与进度 */}
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge map={AFTER_SALE_STATUS} value={detail.status} size="md" />
            <Tag tone={typeMeta.tone} variant="soft" icon="rotate-ccw">
              {typeMeta.label}
            </Tag>
            {detail.appealStatus === 1 ? (
              <Tag tone="warning" variant="soft" icon="alert-circle">
                用户已申诉
              </Tag>
            ) : null}
            {detail.status === 0 ? (
              remainingOverdue ? (
                <Tag tone="danger" variant="soft" icon="clock">
                  审核已超时
                </Tag>
              ) : (
                <Tag tone={remainingTight ? 'warning' : 'info'} variant="soft" icon="clock">
                  {describeRemainingHours(detail.remainingHours, false)}
                </Tag>
              )
            ) : null}
            <span className="ml-auto text-xs text-ink-500">
              申请时间 {formatDateTime(detail.createdAt) || '—'}
            </span>
          </div>

          <AfterSaleProgress detail={detail} />

          {detail.status === 0 && detail.appealStatus === 1 ? (
            <div
              role="note"
              className="flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-xs leading-5 text-warning-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">用户已对拒绝结果发起申诉，售后单已重新进入待审核</p>
                {detail.appealText ? (
                  <p className="mt-1 break-words">申诉原因：{detail.appealText}</p>
                ) : null}
                {detail.appealAt ? (
                  <p className="mt-1 text-[11px] text-warning-600/80">
                    申诉时间：{formatDateTime(detail.appealAt)}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {detail.status === 0 && remainingOverdue ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                审核已超时 {Math.abs(detail.remainingHours).toFixed(1)}{' '}
                小时，请尽快处理；超时未审核系统将按规则自动同意。
              </span>
            </div>
          ) : null}

          {detail.status === 6 ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700"
            >
              <Icon name="x-circle" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">
                <span className="font-medium">已拒绝售后申请：</span>
                {detail.rejectReason || '未填写拒绝原因'}
                {detail.auditedAt ? `（审核时间 ${formatDateTime(detail.auditedAt)}）` : ''}
              </span>
            </div>
          ) : null}

          {detail.status === 7 ? (
            <div className="flex items-start gap-2 rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-xs leading-5 text-ink-600">
              <Icon name="info" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">
                <span className="font-medium text-ink-800">售后已关闭：</span>
                {detail.closeReason || '未填写关闭原因'}
              </span>
            </div>
          ) : null}

          {detail.status === 3 ? (
            failureLog ? (
              <FailureLogAlert
                action={failureLog.action}
                remark={failureLog.remark}
                createdAt={failureLog.createdAt}
                onRetry={canRefund ? () => setRefundOpen(true) : undefined}
              />
            ) : (
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-xs leading-5 text-info-700"
              >
                <Icon name="info" size={15} className="mt-0.5 shrink-0" />
                <span className="min-w-0">
                  退款处理中。如退款长时间未完成，可点击「执行退款」按审核金额手动发起或重试退款。
                </span>
              </div>
            )
          ) : null}

          {detail.type === 2 && detail.status === 4 ? (
            <div
              role="note"
              className="flex items-start gap-2 rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-xs leading-5 text-info-700"
            >
              <Icon name="info" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                已确认收到退回商品，请安排换货商品重新发出并填写换货物流单号。
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* 主列 */}
        <div className="min-w-0 space-y-5 xl:col-span-2">
          {/* 商品与订单 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>商品与订单</CardTitle>
                <CardDescription className="mt-1">售后关联的商品与订单摘要</CardDescription>
              </div>
              {canViewOrder ? (
                <Link
                  to={`/orders/${detail.orderNo}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  查看订单
                  <Icon name="arrow-right" size={13} />
                </Link>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
                  {detail.item.imageUrl ? (
                    <img
                      src={detail.item.imageUrl}
                      alt={detail.item.productName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-ink-400">
                      <Icon name="package" size={22} />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink-900">{detail.item.productName}</p>
                  <p className="mt-1 text-xs text-ink-500">规格：{detail.item.skuName || '默认'}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
                    <span>
                      成交单价{' '}
                      <span className="font-medium text-ink-700 tabular-nums">
                        {formatMoney(detail.item.price)}
                      </span>
                    </span>
                    <span>
                      购买数量{' '}
                      <span className="font-medium text-ink-700 tabular-nums">
                        × {detail.item.quantity}
                      </span>
                    </span>
                    <span>
                      订单项实付{' '}
                      <span className="font-medium text-ink-700 tabular-nums">
                        {formatMoney(detail.item.payAmount)}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-ink-500">订单号</span>
                    {canViewOrder ? (
                      <Link
                        to={`/orders/${detail.orderNo}`}
                        className="rounded-sm font-mono font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        {detail.orderNo}
                      </Link>
                    ) : (
                      <span className="font-mono text-ink-800">{detail.orderNo}</span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-ink-500">订单状态</span>
                    <StatusBadge map={ORDER_STATUS} value={detail.order.orderStatus} size="sm" />
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-ink-500">订单实付</span>
                    <span className="font-medium text-ink-900 tabular-nums">
                      {formatMoney(detail.order.payAmount)}
                    </span>
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 申请信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>申请信息</CardTitle>
                <CardDescription className="mt-1">买家提交的售后原因、描述与凭证</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                凭证 {detail.images.length} 张
              </Tag>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="divide-y divide-ink-100">
                <InfoRow label="售后类型">
                  <Tag tone={typeMeta.tone} variant="soft" size="sm">
                    {typeMeta.label}
                  </Tag>
                </InfoRow>
                <InfoRow label="售后原因">
                  <span>
                    {detail.reasonText || '—'}
                    {detail.reasonCode ? (
                      <span className="ml-1.5 font-mono text-xs text-ink-400">
                        ({detail.reasonCode})
                      </span>
                    ) : null}
                  </span>
                </InfoRow>
                <InfoRow label="申请数量">
                  <span className="tabular-nums">× {detail.quantity}</span>
                </InfoRow>
                <InfoRow label="问题描述">
                  <span
                    className={cn('whitespace-pre-wrap', !detail.description && 'text-ink-400')}
                  >
                    {detail.description || '买家未填写问题描述'}
                  </span>
                </InfoRow>
                {detail.rejectReason ? (
                  <InfoRow label="拒绝原因">
                    <span className="text-danger-700">{detail.rejectReason}</span>
                  </InfoRow>
                ) : null}
                {detail.closeReason ? (
                  <InfoRow label="关闭 / 退回原因">{detail.closeReason}</InfoRow>
                ) : null}
              </dl>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-500">凭证图片</p>
                  <span className="text-[11px] text-ink-400">点击图片可放大预览</span>
                </div>
                {detail.images.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-ink-200 bg-surface-subtle px-3.5 py-4 text-center text-xs text-ink-400">
                    买家未上传凭证图片
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                    {detail.images.map((url, index) => (
                      <button
                        key={`${url}-${index}`}
                        type="button"
                        onClick={() => setPreviewImage(url)}
                        aria-label={`预览凭证图片 ${index + 1}`}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-ink-200 bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        <img
                          src={url}
                          alt={`凭证图片 ${index + 1}`}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-white opacity-0 transition-all group-hover:bg-ink-950/30 group-hover:opacity-100">
                          <Icon name="eye" size={20} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 物流信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>物流信息</CardTitle>
                <CardDescription className="mt-1">买家退回物流与商家换货发货记录</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {detail.type === 0 ? (
                <Empty
                  size="sm"
                  icon="package"
                  title="无需寄回商品"
                  description="仅退款售后不涉及商品退回，无物流信息"
                />
              ) : (
                <div
                  className={cn('grid grid-cols-1 gap-4', detail.type === 2 && 'sm:grid-cols-2')}
                >
                  <div className="rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
                    <p className="text-xs font-medium text-ink-500">买家退回物流</p>
                    {detail.returnCompanyName || detail.returnTrackingNo ? (
                      <>
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
                          <Tag tone="info" variant="soft" size="sm" icon="truck">
                            {detail.returnCompanyName || '未知快递'}
                          </Tag>
                          <span className="font-mono text-[13px] font-medium text-ink-900 select-all">
                            {detail.returnTrackingNo || '—'}
                          </span>
                        </p>
                        <p className="mt-1.5 text-xs text-ink-500">
                          寄回时间：{formatDateTime(detail.returnShippedAt) || '—'}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1.5 text-xs leading-5 text-ink-400">
                        {detail.status === 1 ? '等待买家寄回商品' : '买家尚未填写寄回物流信息'}
                      </p>
                    )}
                  </div>
                  {detail.type === 2 ? (
                    <div className="rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
                      <p className="text-xs font-medium text-ink-500">商家换货物流</p>
                      {detail.exchangeCompanyName || detail.exchangeTrackingNo ? (
                        <>
                          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
                            <Tag tone="brand" variant="soft" size="sm" icon="truck">
                              {detail.exchangeCompanyName || '未知快递'}
                            </Tag>
                            <span className="font-mono text-[13px] font-medium text-ink-900 select-all">
                              {detail.exchangeTrackingNo || '—'}
                            </span>
                          </p>
                          <p className="mt-1.5 text-xs text-ink-500">
                            换货发货时间：{formatDateTime(detail.exchangeDeliveredAt) || '—'}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs leading-5 text-ink-400">
                          {detail.status === 4
                            ? '已收到退回商品，等待安排换货发货'
                            : '尚未换货发货'}
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 处理记录 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>处理记录</CardTitle>
                <CardDescription className="mt-1">售后状态变更与操作日志时间轴</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                共 {detail.logs.length} 条
              </Tag>
            </CardHeader>
            <CardContent>
              {detail.logs.length === 0 ? (
                <Empty
                  size="sm"
                  icon="history"
                  title="暂无处理记录"
                  description="售后单尚未产生操作记录"
                />
              ) : (
                <ol className="relative">
                  {detail.logs.map((log, index) => {
                    const isLast = index === detail.logs.length - 1;
                    const sameStatus = log.fromStatus === log.toStatus;
                    const failed = isFailureAction(log.action);
                    const dotColor = failed
                      ? '#dc2626'
                      : getAfterSaleStatusMeta(log.toStatus).color;
                    return (
                      <li
                        key={`${log.createdAt}-${index}`}
                        className="relative flex gap-3 pb-5 last:pb-0"
                      >
                        {!isLast ? (
                          <span
                            aria-hidden="true"
                            className="absolute top-4 bottom-0 left-[5px] w-px bg-ink-200"
                          />
                        ) : null}
                        <span
                          aria-hidden="true"
                          className="relative z-10 mt-1.5 h-3 w-3 shrink-0 rounded-full ring-4 ring-surface"
                          style={{ backgroundColor: dotColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 text-sm font-medium',
                                  failed ? 'text-danger-700' : 'text-ink-900',
                                )}
                              >
                                {failed ? <Icon name="alert-circle" size={14} /> : null}
                                {log.action}
                              </span>
                              <Tag tone="neutral" variant="soft" size="sm">
                                {getOperatorTypeLabel(log.operatorType)}
                              </Tag>
                              {log.operatorName ? (
                                <span className="text-xs text-ink-500">{log.operatorName}</span>
                              ) : null}
                            </div>
                            <span className="text-xs text-ink-400 tabular-nums">
                              {formatDateTime(log.createdAt)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {sameStatus ? (
                              <StatusBadge map={AFTER_SALE_STATUS} value={log.toStatus} size="sm" />
                            ) : (
                              <>
                                <StatusBadge
                                  map={AFTER_SALE_STATUS}
                                  value={log.fromStatus}
                                  size="sm"
                                />
                                <Icon name="arrow-right" size={12} className="text-ink-300" />
                                <StatusBadge
                                  map={AFTER_SALE_STATUS}
                                  value={log.toStatus}
                                  size="sm"
                                />
                              </>
                            )}
                            {log.remark ? (
                              <span
                                className={cn(
                                  'text-xs leading-5 break-words',
                                  failed ? 'font-medium text-danger-700' : 'text-ink-500',
                                )}
                              >
                                {log.remark}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 侧列 */}
        <div className="min-w-0 space-y-5">
          {/* 金额信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>金额信息</CardTitle>
                <CardDescription className="mt-1">申请、审核与实际退款金额</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-ink-100">
                <InfoRow label="申请金额">
                  <span className="tabular-nums">{formatMoney(detail.applyAmount)}</span>
                </InfoRow>
                <InfoRow label="审核金额">
                  {detail.status !== 6 && detail.auditedAt ? (
                    <span className="tabular-nums">{formatMoney(detail.approvedAmount)}</span>
                  ) : (
                    <span className="text-ink-400">{detail.status === 0 ? '待审核' : '—'}</span>
                  )}
                </InfoRow>
                <InfoRow label="实际退款金额">
                  {isPositiveAmount(detail.refundAmount) ? (
                    <span className="font-medium text-success-700 tabular-nums">
                      {formatMoney(detail.refundAmount)}
                    </span>
                  ) : (
                    <span className="text-ink-400">—</span>
                  )}
                </InfoRow>
                <InfoRow label="退款单号">
                  <span className="font-mono text-[13px] break-all">{detail.refundNo || '—'}</span>
                </InfoRow>
              </dl>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink-100 pt-3.5">
                <span className="text-sm font-medium text-ink-800">订单实付金额</span>
                <span className="text-lg font-semibold text-brand-600 tabular-nums">
                  {formatMoney(detail.order.payAmount)}
                </span>
              </div>
              {detail.type === 2 ? (
                <p className="mt-2.5 text-[11px] leading-4 text-ink-400">
                  换货类型不涉及退款金额，审核金额固定为 0。
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* 订单与时间 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>订单与时间</CardTitle>
                <CardDescription className="mt-1">关联订单与售后关键节点</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-ink-100">
                <InfoRow label="订单号">
                  {canViewOrder ? (
                    <Link
                      to={`/orders/${detail.orderNo}`}
                      className="rounded-sm font-mono text-[13px] font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      {detail.orderNo}
                    </Link>
                  ) : (
                    <span className="font-mono text-[13px]">{detail.orderNo}</span>
                  )}
                </InfoRow>
                <InfoRow label="订单状态">
                  <StatusBadge map={ORDER_STATUS} value={detail.order.orderStatus} size="sm" />
                </InfoRow>
                <InfoRow label="订单实付">
                  <span className="tabular-nums">{formatMoney(detail.order.payAmount)}</span>
                </InfoRow>
                <InfoRow label="申请时间">{formatDateTime(detail.createdAt) || '—'}</InfoRow>
                <InfoRow label="审核时间">{formatDateTime(detail.auditedAt) || '—'}</InfoRow>
                {detail.type !== 0 ? (
                  <InfoRow label="买家寄回时间">
                    {formatDateTime(detail.returnShippedAt) || '—'}
                  </InfoRow>
                ) : null}
                {detail.type !== 0 ? (
                  <InfoRow label="确认收货时间">{formatDateTime(detail.receivedAt) || '—'}</InfoRow>
                ) : null}
                {detail.type === 2 ? (
                  <InfoRow label="换货发货时间">
                    {formatDateTime(detail.exchangeDeliveredAt) || '—'}
                  </InfoRow>
                ) : null}
                <InfoRow label="完成时间">{formatDateTime(detail.finishedAt) || '—'}</InfoRow>
                <InfoRow label="审核管理员">
                  {detail.auditedBy > 0 ? `管理员 #${detail.auditedBy}` : '—'}
                </InfoRow>
                <InfoRow label="剩余审核时限">
                  {detail.status === 0 ? (
                    remainingOverdue ? (
                      <span className="font-semibold text-danger-600">
                        {describeRemainingHours(detail.remainingHours, true)}
                      </span>
                    ) : (
                      <span className={remainingTight ? 'font-medium text-warning-700' : ''}>
                        {describeRemainingHours(detail.remainingHours, false)}
                      </span>
                    )
                  ) : (
                    <span className="text-ink-400">—</span>
                  )}
                </InfoRow>
              </dl>
            </CardContent>
          </Card>

          {/* 申诉信息 */}
          {detail.appealStatus === 1 || detail.appealText || detail.appealAt ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>申诉信息</CardTitle>
                  <CardDescription className="mt-1">买家对拒绝结果的申诉记录</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-ink-100">
                  <InfoRow label="申诉状态">
                    <Tag
                      tone={detail.appealStatus === 1 ? 'warning' : 'neutral'}
                      variant="soft"
                      size="sm"
                    >
                      {detail.appealStatus === 1 ? '已申诉' : '未申诉'}
                    </Tag>
                  </InfoRow>
                  {detail.appealAt ? (
                    <InfoRow label="申诉时间">{formatDateTime(detail.appealAt)}</InfoRow>
                  ) : null}
                  {detail.appealText ? (
                    <InfoRow label="申诉内容">
                      <span className="whitespace-pre-wrap">{detail.appealText}</span>
                    </InfoRow>
                  ) : null}
                </dl>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {auditOpen ? (
        <AuditModal detail={detail} onClose={() => setAuditOpen(false)} onUpdated={handleUpdated} />
      ) : null}
      {receiptOpen ? (
        <ConfirmReceiptModal
          detail={detail}
          onClose={() => setReceiptOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {refundOpen ? (
        <RefundModal
          detail={detail}
          onClose={() => setRefundOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {exchangeOpen ? (
        <ExchangeDeliverModal
          detail={detail}
          onClose={() => setExchangeOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}

      {previewImage ? (
        <Modal
          open
          onClose={() => setPreviewImage(null)}
          title="凭证图片预览"
          size="xl"
          footer={
            <Button variant="outline" onClick={() => setPreviewImage(null)}>
              关闭
            </Button>
          }
        >
          <div className="flex items-center justify-center rounded-xl bg-ink-50 p-2">
            <img
              src={previewImage}
              alt="售后凭证图片"
              className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain"
            />
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
