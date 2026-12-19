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
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
} from '@sylvie/ui';
import {
  DELIVERY_STATUS,
  ORDER_STATUS,
  PAYMENT_STATUS,
  PAY_STATUS,
  AFTER_SALE_STATUS,
  formatDateTime,
  formatMoney,
  getOrderStatusMeta,
  type Tone,
} from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { getAfterSaleTypeMeta } from '../aftersales/components/afterSaleMeta';
import { AddressModal } from './components/AddressModal';
import { CloseOrderDialog } from './components/CloseOrderDialog';
import { DeliverModal } from './components/DeliverModal';
import { OrderProgress } from './components/OrderProgress';
import { PriceModal } from './components/PriceModal';
import { RemarkModal } from './components/RemarkModal';
import { UpdateTrackingModal } from './components/UpdateTrackingModal';
import {
  getInvoiceTypeLabel,
  getOperatorTypeLabel,
  getOrderSourceLabel,
  getPayMethodMeta,
  isAbnormalOrder,
  isPositiveAmount,
  isSameAmount,
  type AdminOrderDetailDto,
} from './components/orderMeta';

type PageAdminAfterSaleItemDto = components['schemas']['PageAdminAfterSaleItemDto'];
type AdminAfterSaleItemDto = components['schemas']['AdminAfterSaleItemDto'];

const INVOICE_STATUS_META: Record<number, { label: string; tone: Tone }> = {
  0: { label: '待开票', tone: 'warning' },
  1: { label: '已开票', tone: 'success' },
  2: { label: '已红冲', tone: 'danger' },
};

const PAYMENT_TRADE_TYPE_LABELS: Record<number, string> = {
  0: 'H5/Web',
  1: 'JSAPI',
  2: 'NATIVE',
  3: 'APP',
};

const TRACKING_UPDATE_WINDOW_MS = 24 * 60 * 60 * 1000;

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-xs leading-5 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm leading-5 break-words text-ink-800">{children}</dd>
    </div>
  );
}

function OrderDetailSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载订单详情">
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-6 w-16" radius="lg" />
            <Skeleton className="h-6 w-16" radius="lg" />
            <Skeleton className="h-6 w-16" radius="lg" />
            <Skeleton className="ml-auto h-4 w-40" />
          </div>
          <div className="flex items-center justify-between gap-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex flex-1 flex-col items-center gap-2">
                <Skeleton className="h-7 w-7" radius="full" />
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-24" />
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
              {Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="flex gap-3">
                  <Skeleton className="h-16 w-16 shrink-0" radius="xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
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

function OrderDetailError({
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
        <h2 className="mt-4 text-base font-semibold text-ink-900">订单详情加载失败</h2>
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
            返回订单列表
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** 订单详情：状态进度、商品/金额明细、收货与备注、支付/发票/物流/售后与状态流水，以及按状态与权限开放的操作。 */
export default function OrderDetailPage() {
  const { no = '' } = useParams<{ no: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();

  const [priceOpen, setPriceOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [remarkOpen, setRemarkOpen] = useState(false);

  const canViewAfterSale = hasPerm('aftersale:view');
  const canViewMember = hasPerm('member:view');

  const detailKey = useMemo(() => ['admin', 'orders', 'detail', no] as const, [no]);

  const query = useQuery({
    queryKey: detailKey,
    queryFn: () =>
      apiCall<AdminOrderDetailDto>(
        adminClient.GET('/api/admin/orders/{no}', { params: { path: { no } } }),
      ),
    enabled: Boolean(no),
  });

  const aftersalesQuery = useQuery({
    queryKey: ['admin', 'after-sales', 'by-order', no],
    queryFn: () =>
      apiCall<PageAdminAfterSaleItemDto>(
        adminClient.GET('/api/admin/after-sales', {
          params: { query: { orderNo: no, page: 1, size: 20 } },
        }),
      ),
    enabled: Boolean(no) && canViewAfterSale,
  });

  const handleUpdated = useCallback(
    (detail: AdminOrderDetailDto) => {
      queryClient.setQueryData(['admin', 'orders', 'detail', no], detail);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders', 'list'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders', 'abnormal'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'after-sales'] });
    },
    [no, queryClient],
  );

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('订单信息已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新订单信息失败'));
    }
  };

  const goBack = () => navigate('/orders/list');

  if (!no) {
    return (
      <div className="space-y-5">
        <PageHeader title="订单详情" description="查看订单商品、支付、履约与操作记录" />
        <OrderDetailError message="缺少订单号，无法加载订单详情" onBack={goBack} />
      </div>
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="订单详情"
          description={`订单号 ${no}`}
          actions={
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={15} />}
              onClick={goBack}
            >
              返回订单列表
            </Button>
          }
        />
        <OrderDetailSkeleton />
      </div>
    );
  }

  const order = query.data;
  if (!order) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="订单详情"
          description={`订单号 ${no}`}
          actions={
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={15} />}
              onClick={goBack}
            >
              返回订单列表
            </Button>
          }
        />
        <OrderDetailError
          message={getErrorMessage(query.error, '订单不存在或已被删除')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
          onBack={goBack}
        />
      </div>
    );
  }

  const canPrice = hasPerm('order:price') && order.orderStatus === 0 && order.payStatus === 0;
  const canClose = hasPerm('order:close') && order.orderStatus === 0 && order.payStatus === 0;
  const canAddress = hasPerm('order:address') && order.orderStatus === 1;
  const canDeliver = hasPerm('order:deliver') && order.orderStatus === 1;
  const canRemark = hasPerm('order:remark');

  const latestDelivery =
    order.deliveries.length > 0 ? order.deliveries[order.deliveries.length - 1] : null;
  const deliveredAtMs = order.deliveredAt ? new Date(order.deliveredAt).getTime() : Number.NaN;
  const withinTrackingWindow =
    Number.isFinite(deliveredAtMs) && Date.now() - deliveredAtMs <= TRACKING_UPDATE_WINDOW_MS;
  const canUpdateTracking =
    hasPerm('order:deliver') &&
    order.deliveryStatus !== 0 &&
    Boolean(latestDelivery) &&
    withinTrackingWindow;

  const abnormal = isAbnormalOrder(order);
  const payMethodMeta = getPayMethodMeta(order.payMethod);
  const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const afterSales = aftersalesQuery.data?.list ?? [];

  const headerActions = (
    <>
      {canPrice ? (
        <Button
          variant="outline"
          leftIcon={<Icon name="calculator" size={15} />}
          onClick={() => setPriceOpen(true)}
        >
          改价
        </Button>
      ) : null}
      {canAddress ? (
        <Button
          variant="outline"
          leftIcon={<Icon name="map-pin" size={15} />}
          onClick={() => setAddressOpen(true)}
        >
          修改地址
        </Button>
      ) : null}
      {canDeliver ? (
        <Button leftIcon={<Icon name="truck" size={15} />} onClick={() => setDeliverOpen(true)}>
          发货
        </Button>
      ) : null}
      {canUpdateTracking ? (
        <Button
          variant="outline"
          leftIcon={<Icon name="truck" size={15} />}
          onClick={() => setTrackingOpen(true)}
        >
          修改物流
        </Button>
      ) : null}
      {canClose ? (
        <Button
          variant="outline"
          className="border-danger-200 text-danger-600 hover:border-danger-300 hover:bg-danger-50 hover:text-danger-700"
          leftIcon={<Icon name="x-circle" size={15} />}
          onClick={() => setCloseOpen(true)}
        >
          关闭订单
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
        title="订单详情"
        description={`订单号 ${order.orderNo}`}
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

      {/* 状态头与步骤 */}
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge map={ORDER_STATUS} value={order.orderStatus} size="md" />
            <StatusBadge map={PAY_STATUS} value={order.payStatus} size="md" />
            <StatusBadge map={DELIVERY_STATUS} value={order.deliveryStatus} size="md" />
            {order.orderStatus === 5 ? (
              <Tag tone="danger" variant="soft" icon="rotate-ccw">
                售后处理中
              </Tag>
            ) : null}
            {abnormal ? (
              <Tag tone="danger" variant="soft" icon="alert-circle">
                异常订单
              </Tag>
            ) : null}
            <span className="ml-auto text-xs text-ink-500">
              下单时间 {formatDateTime(order.createdAt) || '—'}
            </span>
          </div>

          <OrderProgress order={order} />

          {abnormal ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                该订单的支付状态与订单状态不一致（已支付但仍为待付款，或已取消/关闭但已支付未退款）。请核对支付回调记录与退款进度，必要时在「关联售后」中处理。
              </span>
            </div>
          ) : null}

          {order.orderStatus === 4 ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-xs leading-5 text-ink-600">
              <span>
                <span className="font-medium text-ink-800">取消/关闭时间：</span>
                {formatDateTime(order.cancelledAt) || '—'}
              </span>
              <span>
                <span className="font-medium text-ink-800">原因：</span>
                {order.cancelReason || '—'}
              </span>
              {isPositiveAmount(order.refundedAmount) ? (
                <span>
                  <span className="font-medium text-ink-800">已退款：</span>
                  <span className="font-semibold text-danger-600 tabular-nums">
                    {formatMoney(order.refundedAmount)}
                  </span>
                </span>
              ) : null}
            </div>
          ) : null}

          {order.orderStatus === 5 ? (
            <div
              role="note"
              className="flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-xs leading-5 text-warning-700"
            >
              <Icon name="info" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                订单正处于售后处理中，退款、换货等进度请在下方「关联售后」中查看与跟进。
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* 主列 */}
        <div className="min-w-0 space-y-5 xl:col-span-2">
          {/* 商品明细 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>商品明细</CardTitle>
                <CardDescription className="mt-1">
                  共 {order.items.length} 种商品、{totalQuantity} 件
                </CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                共 {totalQuantity} 件
              </Tag>
            </CardHeader>
            <CardContent>
              {order.items.length === 0 ? (
                <Empty
                  size="sm"
                  icon="package"
                  title="暂无商品明细"
                  description="该订单没有商品记录"
                />
              ) : (
                <ul className="divide-y divide-ink-100">
                  {order.items.map((item) => {
                    const specEntries = Object.entries(item.specValues ?? {});
                    const refunded = item.refundedQty > 0 || isPositiveAmount(item.refundedAmount);
                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row"
                      >
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.productName}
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
                          <p className="text-sm font-medium text-ink-900">{item.productName}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                            <span>规格：{item.skuName || '默认'}</span>
                            {specEntries.map(([key, value]) => (
                              <Tag
                                key={`${item.id}-${key}`}
                                tone="neutral"
                                variant="soft"
                                size="sm"
                              >
                                {key}：{value}
                              </Tag>
                            ))}
                            {item.activityId ? (
                              <Tag tone="brand" variant="soft" size="sm">
                                活动 #{item.activityId}
                              </Tag>
                            ) : null}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
                            <span>
                              单价{' '}
                              <span className="font-medium text-ink-700 tabular-nums">
                                {formatMoney(item.price)}
                              </span>
                            </span>
                            {!isSameAmount(item.originalPrice, item.price) ? (
                              <span>
                                原价{' '}
                                <span className="text-ink-400 line-through tabular-nums">
                                  {formatMoney(item.originalPrice)}
                                </span>
                              </span>
                            ) : null}
                            <span>
                              数量{' '}
                              <span className="font-medium text-ink-700 tabular-nums">
                                × {item.quantity}
                              </span>
                            </span>
                            {item.reviewed ? (
                              <Tag tone="success" variant="soft" size="sm">
                                已评价
                              </Tag>
                            ) : null}
                          </div>
                          {refunded ? (
                            <div className="mt-2">
                              <Tag tone="danger" variant="soft" size="sm">
                                已退 {item.refundedQty} 件 · {formatMoney(item.refundedAmount)}
                              </Tag>
                            </div>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-left sm:text-right">
                          <p className="text-sm font-semibold text-ink-900 tabular-nums">
                            {formatMoney(item.payAmount)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-400">
                            实付 · 商品金额 {formatMoney(item.goodsAmount)}
                          </p>
                          {isPositiveAmount(item.couponAmount) ? (
                            <p className="text-[11px] text-ink-400">
                              券抵 -{formatMoney(item.couponAmount)}
                            </p>
                          ) : null}
                          {isPositiveAmount(item.pointAmount) ? (
                            <p className="text-[11px] text-ink-400">
                              积分抵 -{formatMoney(item.pointAmount)}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {order.items.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-4 text-sm">
                  <span className="text-xs text-ink-500">
                    商品总额 {formatMoney(order.goodsAmount)} · 运费{' '}
                    {formatMoney(order.freightAmount)}
                  </span>
                  <span className="text-ink-700">
                    应付合计{' '}
                    <span className="ml-1 text-base font-semibold text-brand-600 tabular-nums">
                      {formatMoney(order.payAmount)}
                    </span>
                  </span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* 物流信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>物流信息</CardTitle>
                <CardDescription className="mt-1">发货记录与物流单号</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                共 {order.deliveries.length} 条记录
              </Tag>
            </CardHeader>
            <CardContent>
              {order.deliveries.length === 0 ? (
                <Empty
                  size="sm"
                  icon="truck"
                  title="暂未发货"
                  description="订单发货后将在此展示快递公司与物流单号"
                />
              ) : (
                <>
                  <ul className="space-y-3">
                    {[...order.deliveries].reverse().map((delivery) => (
                      <li
                        key={delivery.id}
                        className="rounded-xl border border-ink-100 bg-surface-subtle/60 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Tag tone="info" variant="soft" size="sm" icon="truck">
                              {delivery.companyName || '未知快递'}
                            </Tag>
                            {delivery.companyCode ? (
                              <span className="font-mono text-[11px] text-ink-400">
                                {delivery.companyCode}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-xs text-ink-500">
                            发货时间 {formatDateTime(delivery.deliveredAt) || '—'}
                          </span>
                        </div>
                        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                          <span className="text-xs text-ink-500">物流单号</span>
                          <span className="font-mono text-[13px] font-medium text-ink-900 select-all">
                            {delivery.trackingNo || '—'}
                          </span>
                        </p>
                        {delivery.remark ? (
                          <p className="mt-1.5 text-xs leading-5 text-ink-500">
                            发货备注：{delivery.remark}
                          </p>
                        ) : null}
                        {delivery.modifiedAt ? (
                          <p className="mt-1.5 text-xs leading-5 text-warning-700">
                            单号于 {formatDateTime(delivery.modifiedAt)} 修改
                            {delivery.modifyReason ? `，原因：${delivery.modifyReason}` : ''}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {hasPerm('order:deliver') && !withinTrackingWindow ? (
                    <p className="mt-3 text-xs leading-5 text-ink-400">
                      发货已超过 24 小时，物流单号不可再修改。
                    </p>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          {/* 关联售后 */}
          {canViewAfterSale ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>关联售后</CardTitle>
                  <CardDescription className="mt-1">该订单下的售后申请与处理进度</CardDescription>
                </div>
                <Link
                  to={`/after-sales/list?orderNo=${encodeURIComponent(order.orderNo)}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  全部售后
                  <Icon name="arrow-right" size={13} />
                </Link>
              </CardHeader>
              <CardContent>
                {aftersalesQuery.isLoading ? (
                  <div className="space-y-3" aria-busy="true" aria-label="正在加载关联售后">
                    {[0, 1, 2].map((index) => (
                      <div key={index} className="flex items-center gap-3">
                        <Skeleton className="h-5 w-36" />
                        <Skeleton className="h-5 w-16" />
                        <Skeleton className="h-5 w-16" />
                        <Skeleton className="ml-auto h-5 w-24" />
                      </div>
                    ))}
                  </div>
                ) : aftersalesQuery.isError && !aftersalesQuery.data ? (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Icon name="alert-circle" size={14} className="shrink-0" />
                      <span className="break-words">
                        关联售后加载失败：{getErrorMessage(aftersalesQuery.error)}
                      </span>
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={aftersalesQuery.isFetching}
                      onClick={() => void aftersalesQuery.refetch()}
                    >
                      重试
                    </Button>
                  </div>
                ) : afterSales.length === 0 ? (
                  <Empty
                    size="sm"
                    icon="rotate-ccw"
                    title="暂无售后记录"
                    description="该订单暂未发起售后申请"
                  />
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {afterSales.map((item: AdminAfterSaleItemDto) => {
                      const typeMeta = getAfterSaleTypeMeta(item.type);
                      return (
                        <li key={item.afterSaleNo} className="py-3 first:pt-0 last:pb-0">
                          <Link
                            to={`/after-sales/${item.afterSaleNo}`}
                            className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                          >
                            <span className="font-mono text-[13px] font-medium text-brand-600">
                              {item.afterSaleNo}
                            </span>
                            <Tag tone={typeMeta.tone} variant="soft" size="sm">
                              {typeMeta.label}
                            </Tag>
                            <StatusBadge map={AFTER_SALE_STATUS} value={item.status} size="sm" />
                            <span className="min-w-0 max-w-[260px] flex-1 truncate text-xs text-ink-600">
                              {item.productName}
                              {item.skuName ? ` · ${item.skuName}` : ''}
                            </span>
                            <span className="text-xs text-ink-500 tabular-nums">
                              申请 {formatMoney(item.applyAmount)}
                              {isPositiveAmount(item.refundAmount)
                                ? ` · 退款 ${formatMoney(item.refundAmount)}`
                                : ''}
                            </span>
                            <span className="text-[11px] text-ink-400 tabular-nums">
                              {formatDateTime(item.createdAt)}
                            </span>
                            <Icon name="chevron-right" size={14} className="text-ink-300" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {aftersalesQuery.data && aftersalesQuery.data.total > afterSales.length ? (
                  <p className="mt-3 text-center text-xs text-ink-400">
                    仅展示最近 {afterSales.length} 条，共 {aftersalesQuery.data.total} 条售后记录
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {/* 状态流水 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>状态流水</CardTitle>
                <CardDescription className="mt-1">订单状态变更与操作记录</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                共 {order.statusLogs.length} 条
              </Tag>
            </CardHeader>
            <CardContent>
              {order.statusLogs.length === 0 ? (
                <Empty
                  size="sm"
                  icon="history"
                  title="暂无状态流水"
                  description="订单尚未产生状态变更记录"
                />
              ) : (
                <ol className="relative">
                  {order.statusLogs.map((log, index) => {
                    const isLast = index === order.statusLogs.length - 1;
                    const sameStatus = log.fromStatus === log.toStatus;
                    const dotColor = getOrderStatusMeta(log.toStatus).color;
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
                              <span className="text-sm font-medium text-ink-900">{log.action}</span>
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
                              <StatusBadge map={ORDER_STATUS} value={log.toStatus} size="sm" />
                            ) : (
                              <>
                                <StatusBadge map={ORDER_STATUS} value={log.fromStatus} size="sm" />
                                <Icon name="arrow-right" size={12} className="text-ink-300" />
                                <StatusBadge map={ORDER_STATUS} value={log.toStatus} size="sm" />
                              </>
                            )}
                            {log.reason ? (
                              <span className="text-xs leading-5 break-words text-ink-500">
                                {log.reason}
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

          {/* 订单信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>订单信息</CardTitle>
                <CardDescription className="mt-1">订单基础属性与关键时间</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-ink-100">
                <InfoRow label="订单号">
                  <span className="font-mono text-[13px]">{order.orderNo}</span>
                </InfoRow>
                <InfoRow label="下单会员">
                  {canViewMember ? (
                    <Link
                      to={`/members/${order.userId}`}
                      className="rounded-sm font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      #{order.userId}
                      {order.memberNickname ? ` · ${order.memberNickname}` : ''}
                    </Link>
                  ) : (
                    <span>
                      #{order.userId}
                      {order.memberNickname ? ` · ${order.memberNickname}` : ''}
                    </span>
                  )}
                </InfoRow>
                <InfoRow label="订单来源">{getOrderSourceLabel(order.source)}</InfoRow>
                <InfoRow label="支付方式">
                  <Tag tone={payMethodMeta.tone} variant="soft" size="sm">
                    {payMethodMeta.label}
                  </Tag>
                </InfoRow>
                <InfoRow label="积分使用">
                  {order.pointsUsed > 0
                    ? `${order.pointsUsed.toLocaleString('zh-CN')} 积分（抵扣 ${formatMoney(order.pointAmount)}）`
                    : '未使用积分'}
                </InfoRow>
                <InfoRow label="支付截止时间">{formatDateTime(order.payDeadline) || '—'}</InfoRow>
                <InfoRow label="下单时间">{formatDateTime(order.createdAt) || '—'}</InfoRow>
                <InfoRow label="支付时间">{formatDateTime(order.paidAt) || '—'}</InfoRow>
                <InfoRow label="发货时间">{formatDateTime(order.deliveredAt) || '—'}</InfoRow>
                <InfoRow label="收货时间">{formatDateTime(order.receivedAt) || '—'}</InfoRow>
                <InfoRow label="完成时间">{formatDateTime(order.finishedAt) || '—'}</InfoRow>
                {order.cancelledAt ? (
                  <InfoRow label="取消/关闭时间">{formatDateTime(order.cancelledAt)}</InfoRow>
                ) : null}
                {order.cancelReason ? (
                  <InfoRow label="取消/关闭原因">{order.cancelReason}</InfoRow>
                ) : null}
                <InfoRow label="自动确认收货">{formatDateTime(order.autoConfirmAt) || '—'}</InfoRow>
                <InfoRow label="延长收货次数">{order.extendCount} 次</InfoRow>
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* 侧列 */}
        <div className="min-w-0 space-y-5">
          {/* 金额明细 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>金额明细</CardTitle>
                <CardDescription className="mt-1">含优惠、退款与成本信息</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-ink-100">
                <InfoRow label="商品总额">
                  <span className="tabular-nums">{formatMoney(order.goodsAmount)}</span>
                </InfoRow>
                <InfoRow label="运费">
                  <span className="tabular-nums">{formatMoney(order.freightAmount)}</span>
                </InfoRow>
                <InfoRow label="优惠券抵扣">
                  {isPositiveAmount(order.couponAmount) ? (
                    <span className="text-success-700 tabular-nums">
                      -{formatMoney(order.couponAmount)}
                    </span>
                  ) : (
                    <span className="text-ink-400 tabular-nums">{formatMoney('0')}</span>
                  )}
                </InfoRow>
                <InfoRow label="积分抵扣">
                  {isPositiveAmount(order.pointAmount) ? (
                    <span className="text-success-700 tabular-nums">
                      -{formatMoney(order.pointAmount)}
                    </span>
                  ) : (
                    <span className="text-ink-400 tabular-nums">{formatMoney('0')}</span>
                  )}
                </InfoRow>
                <InfoRow label="优惠总额">
                  {isPositiveAmount(order.discountAmount) ? (
                    <span className="text-ink-600 tabular-nums">
                      -{formatMoney(order.discountAmount)}
                    </span>
                  ) : (
                    <span className="text-ink-400 tabular-nums">{formatMoney('0')}</span>
                  )}
                </InfoRow>
              </dl>
              <div className="mt-3 space-y-2.5 border-t border-ink-100 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-ink-800">应付金额</span>
                  <span className="text-xl font-semibold text-brand-600 tabular-nums">
                    {formatMoney(order.payAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-ink-500">已退款金额</span>
                  <span
                    className={cn(
                      'font-medium tabular-nums',
                      isPositiveAmount(order.refundedAmount) ? 'text-danger-600' : 'text-ink-700',
                    )}
                  >
                    {formatMoney(order.refundedAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-ink-500">商品成本</span>
                  <span className="font-medium text-ink-700 tabular-nums">
                    {formatMoney(order.costAmount)}
                  </span>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-4 text-ink-400">
                优惠总额含活动/会员价优惠、优惠券与积分抵扣；成本金额仅后台可见。
              </p>
            </CardContent>
          </Card>

          {/* 收货信息与备注 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>收货信息</CardTitle>
                <CardDescription className="mt-1">收货快照、买家与商家备注</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-ink-900">
                    {order.receiver.name || '—'}
                  </span>
                  <span className="font-mono text-xs text-ink-600">
                    {order.receiver.phone || '—'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-6 text-ink-700">
                  {order.receiver.province} {order.receiver.city} {order.receiver.district}{' '}
                  {order.receiver.address}
                </p>
                <p className="mt-1 text-xs text-ink-400">
                  邮政编码：{order.receiver.postalCode || '—'}
                </p>
              </div>

              <div className="rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
                <p className="text-xs font-medium text-ink-500">买家备注</p>
                <p className="mt-1.5 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
                  {order.buyerRemark || '无'}
                </p>
              </div>

              <div className="rounded-xl border border-ink-100 bg-surface-subtle p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-500">商家备注</p>
                  {canRemark ? (
                    <Button
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      leftIcon={<Icon name="edit" size={13} />}
                      onClick={() => setRemarkOpen(true)}
                    >
                      编辑备注
                    </Button>
                  ) : null}
                </div>
                <p
                  className={cn(
                    'mt-1.5 text-sm leading-6 break-words whitespace-pre-wrap',
                    order.adminRemark ? 'text-ink-700' : 'text-ink-400',
                  )}
                >
                  {order.adminRemark || '暂无商家备注'}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* 支付信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>支付信息</CardTitle>
                <CardDescription className="mt-1">关联支付单快照</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {order.payment ? (
                <dl className="divide-y divide-ink-100">
                  <InfoRow label="支付单号">
                    <span className="font-mono text-[13px]">{order.payment.paymentNo}</span>
                  </InfoRow>
                  <InfoRow label="支付状态">
                    <StatusBadge map={PAYMENT_STATUS} value={order.payment.status} size="sm" />
                  </InfoRow>
                  <InfoRow label="支付渠道">
                    <Tag
                      tone={
                        order.payment.channel === 1
                          ? 'success'
                          : order.payment.channel === 2
                            ? 'info'
                            : 'neutral'
                      }
                      variant="soft"
                      size="sm"
                    >
                      {order.payment.channel === 1
                        ? '微信支付'
                        : order.payment.channel === 2
                          ? '支付宝'
                          : `渠道 ${order.payment.channel}`}
                    </Tag>
                  </InfoRow>
                  <InfoRow label="支付金额">
                    <span className="font-medium tabular-nums">
                      {formatMoney(order.payment.amount)}
                    </span>
                  </InfoRow>
                  <InfoRow label="已退款金额">
                    <span
                      className={cn(
                        'tabular-nums',
                        isPositiveAmount(order.payment.refundedAmount)
                          ? 'font-medium text-danger-600'
                          : 'text-ink-700',
                      )}
                    >
                      {formatMoney(order.payment.refundedAmount)}
                    </span>
                  </InfoRow>
                  <InfoRow label="交易类型">
                    {PAYMENT_TRADE_TYPE_LABELS[order.payment.tradeType] ??
                      `类型 ${order.payment.tradeType}`}
                  </InfoRow>
                  <InfoRow label="渠道交易号">
                    <span className="font-mono text-[11px] break-all">
                      {order.payment.transactionNo || '—'}
                    </span>
                  </InfoRow>
                  <InfoRow label="渠道提供方">{order.payment.provider || '—'}</InfoRow>
                  <InfoRow label="支付成功时间">
                    {formatDateTime(order.payment.paidAt) || '—'}
                  </InfoRow>
                  <InfoRow label="支付过期时间">
                    {formatDateTime(order.payment.expireAt) || '—'}
                  </InfoRow>
                  <InfoRow label="创建时间">
                    {formatDateTime(order.payment.createdAt) || '—'}
                  </InfoRow>
                </dl>
              ) : (
                <Empty
                  size="sm"
                  icon="credit-card"
                  title="暂无支付单"
                  description="买家发起支付后将生成支付单记录"
                />
              )}
            </CardContent>
          </Card>

          {/* 发票信息 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>发票信息</CardTitle>
                <CardDescription className="mt-1">买家发票申请与开票进度</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {order.invoice ? (
                <dl className="divide-y divide-ink-100">
                  <InfoRow label="发票单号">
                    <span className="font-mono text-[13px]">{order.invoice.invoiceNo}</span>
                  </InfoRow>
                  <InfoRow label="发票状态">
                    <Tag
                      tone={INVOICE_STATUS_META[order.invoice.status]?.tone ?? 'neutral'}
                      variant="soft"
                      size="sm"
                    >
                      {INVOICE_STATUS_META[order.invoice.status]?.label ??
                        `状态 ${order.invoice.status}`}
                    </Tag>
                  </InfoRow>
                  <InfoRow label="发票类型">{getInvoiceTypeLabel(order.invoice.type)}</InfoRow>
                  <InfoRow label="发票抬头">{order.invoice.title || '—'}</InfoRow>
                  {order.invoice.taxNo ? (
                    <InfoRow label="税号">
                      <span className="font-mono text-xs break-all">{order.invoice.taxNo}</span>
                    </InfoRow>
                  ) : null}
                  <InfoRow label="接收邮箱">
                    <span className="break-all">{order.invoice.email || '—'}</span>
                  </InfoRow>
                  <InfoRow label="开票金额">
                    <span className="font-medium tabular-nums">
                      {formatMoney(order.invoice.amount)}
                    </span>
                  </InfoRow>
                  <InfoRow label="发票内容">{order.invoice.content || '—'}</InfoRow>
                  <InfoRow label="申请时间">
                    {formatDateTime(order.invoice.createdAt) || '—'}
                  </InfoRow>
                  {order.invoice.invoicedAt ? (
                    <InfoRow label="开票时间">{formatDateTime(order.invoice.invoicedAt)}</InfoRow>
                  ) : null}
                  {order.invoice.redFlushedAt ? (
                    <InfoRow label="红冲时间">{formatDateTime(order.invoice.redFlushedAt)}</InfoRow>
                  ) : null}
                  {order.invoice.remark ? (
                    <InfoRow label="备注">{order.invoice.remark}</InfoRow>
                  ) : null}
                </dl>
              ) : order.invoiceType !== 0 ? (
                <div className="rounded-xl border border-ink-100 bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-ink-600">
                  买家已申请{' '}
                  <span className="font-medium text-ink-800">
                    {getInvoiceTypeLabel(order.invoiceType)}
                  </span>{' '}
                  发票，但暂未生成发票记录（可能尚未开具或已红冲）。
                </div>
              ) : (
                <Empty
                  size="sm"
                  icon="file-text"
                  title="未申请发票"
                  description="买家下单或订单完成后可申请开具发票"
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {priceOpen ? (
        <PriceModal order={order} onClose={() => setPriceOpen(false)} onUpdated={handleUpdated} />
      ) : null}
      {closeOpen ? (
        <CloseOrderDialog
          order={order}
          onClose={() => setCloseOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {addressOpen ? (
        <AddressModal
          order={order}
          onClose={() => setAddressOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {deliverOpen ? (
        <DeliverModal
          order={order}
          onClose={() => setDeliverOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {trackingOpen ? (
        <UpdateTrackingModal
          order={order}
          onClose={() => setTrackingOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {remarkOpen ? (
        <RemarkModal order={order} onClose={() => setRemarkOpen(false)} onUpdated={handleUpdated} />
      ) : null}
    </div>
  );
}
