'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ORDER_STATUS, formatDateTime } from '@sylvie/shared';
import { Button, Icon, PriceText, StatusBadge, Tag } from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { copyText } from './order-utils';

export type OrderListItemDto = ApiSchemas['OrderListItemDto'];

export interface OrderCardProps {
  order: OrderListItemDto;
  pending: string | null;
  onCancel: (order: OrderListItemDto) => void;
  onConfirm: (order: OrderListItemDto) => void;
  onExtend: (order: OrderListItemDto) => void;
  onRebuy: (order: OrderListItemDto) => void;
  onLogistics: (order: OrderListItemDto) => void;
  onToast?: (tone: 'success' | 'error', message: string) => void;
}

export function OrderCard({
  order,
  pending,
  onCancel,
  onConfirm,
  onExtend,
  onRebuy,
  onLogistics,
  onToast,
}: OrderCardProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  const busyAny = pending !== null;
  const keyOf = (action: string) => `${action}:${order.orderNo}`;
  const status = order.orderStatus;
  const actions = order.actions;

  const handleCopyOrderNo = async () => {
    const ok = await copyText(order.orderNo);
    if (ok) {
      setCopied(true);
      onToast?.('success', '订单号已复制');
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      onToast?.('error', '复制失败，请手动复制');
    }
  };

  const actionButtons: ReactNode[] = [];

  if (status === 0) {
    if (actions.canCancel) {
      actionButtons.push(
        <Button
          key="cancel"
          variant="outline"
          size="sm"
          disabled={busyAny}
          loading={pending === keyOf('cancel')}
          onClick={() => onCancel(order)}
        >
          取消订单
        </Button>,
      );
    }
    actionButtons.push(
      <Button
        key="pay"
        variant="primary"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/pay/${encodeURIComponent(order.orderNo)}`)}
        rightIcon={<Icon name="arrow-right" size={14} />}
      >
        去支付
      </Button>,
    );
  } else if (status === 1) {
    if (actions.canAfterSale) {
      actionButtons.push(
        <Button
          key="aftersale"
          variant="outline"
          size="sm"
          disabled={busyAny}
          onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
        >
          申请售后
        </Button>,
      );
    }
    actionButtons.push(
      <Button
        key="detail"
        variant={actions.canAfterSale ? 'outline' : 'primary'}
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
      >
        查看详情
      </Button>,
    );
  } else if (status === 2) {
    actionButtons.push(
      <Button
        key="logistics"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => onLogistics(order)}
        leftIcon={<Icon name="truck" size={14} />}
      >
        查看物流
      </Button>,
    );
    if (actions.canExtend) {
      actionButtons.push(
        <Button
          key="extend"
          variant="outline"
          size="sm"
          disabled={busyAny}
          loading={pending === keyOf('extend')}
          onClick={() => onExtend(order)}
        >
          延长收货
        </Button>,
      );
    }
    if (actions.canAfterSale) {
      actionButtons.push(
        <Button
          key="aftersale"
          variant="outline"
          size="sm"
          disabled={busyAny}
          onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
        >
          申请售后
        </Button>,
      );
    }
    actionButtons.push(
      <Button
        key="confirm"
        variant="primary"
        size="sm"
        disabled={busyAny}
        loading={pending === keyOf('confirm')}
        onClick={() => onConfirm(order)}
      >
        确认收货
      </Button>,
    );
  } else if (status === 3) {
    actionButtons.push(
      <Button
        key="logistics"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => onLogistics(order)}
        leftIcon={<Icon name="truck" size={14} />}
      >
        查看物流
      </Button>,
    );
    if (actions.canAfterSale) {
      actionButtons.push(
        <Button
          key="aftersale"
          variant="outline"
          size="sm"
          disabled={busyAny}
          onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
        >
          申请售后
        </Button>,
      );
    }
    actionButtons.push(
      <Button
        key="review"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
        leftIcon={<Icon name="star" size={14} />}
      >
        评价晒单
      </Button>,
    );
    if (actions.canRebuy) {
      actionButtons.push(
        <Button
          key="rebuy"
          variant="primary"
          size="sm"
          disabled={busyAny}
          loading={pending === keyOf('rebuy')}
          onClick={() => onRebuy(order)}
        >
          再次购买
        </Button>,
      );
    }
    actionButtons.push(
      <Button
        key="detail"
        variant="ghost"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
      >
        查看详情
      </Button>,
    );
  } else if (status === 4) {
    if (actions.canRebuy) {
      actionButtons.push(
        <Button
          key="rebuy"
          variant="primary"
          size="sm"
          disabled={busyAny}
          loading={pending === keyOf('rebuy')}
          onClick={() => onRebuy(order)}
        >
          再次购买
        </Button>,
      );
    }
    actionButtons.push(
      <Button
        key="detail"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
      >
        查看详情
      </Button>,
    );
  } else if (status === 5) {
    actionButtons.push(
      <Button
        key="logistics"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => onLogistics(order)}
        leftIcon={<Icon name="truck" size={14} />}
      >
        查看物流
      </Button>,
    );
    actionButtons.push(
      <Button
        key="aftersale"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push('/after-sales')}
      >
        查看售后
      </Button>,
    );
    actionButtons.push(
      <Button
        key="detail"
        variant="primary"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
      >
        查看详情
      </Button>,
    );
  } else {
    actionButtons.push(
      <Button
        key="detail"
        variant="outline"
        size="sm"
        disabled={busyAny}
        onClick={() => router.push(`/orders/${encodeURIComponent(order.orderNo)}`)}
      >
        查看详情
      </Button>,
    );
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-xs transition-shadow hover:shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink-100 bg-ink-50/40 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="receipt" size={14} className="text-ink-400" />
            <span className="text-ink-400">订单号</span>
            <button
              type="button"
              onClick={() => void handleCopyOrderNo()}
              className="inline-flex items-center gap-1 rounded-md font-mono text-xs font-semibold text-ink-800 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              title="点击复制订单号"
            >
              {order.orderNo}
              <Icon name={copied ? 'check' : 'copy'} size={12} className="text-ink-400" />
            </button>
          </span>
          <span aria-hidden="true" className="hidden h-3 w-px bg-ink-200 sm:block" />
          <span className="tabular-nums">下单时间：{formatDateTime(order.createdAt)}</span>
          {order.paidAt ? (
            <span className="tabular-nums">支付时间：{formatDateTime(order.paidAt)}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {order.payStatus === 2 ? (
            <Tag tone="danger" variant="soft" size="sm">
              已全额退款
            </Tag>
          ) : order.payStatus === 3 ? (
            <Tag tone="warning" variant="soft" size="sm">
              部分退款
            </Tag>
          ) : null}
          <StatusBadge map={ORDER_STATUS} value={order.orderStatus} size="sm" />
        </div>
      </header>

      <div className="divide-y divide-ink-100 px-4 sm:px-5">
        {order.items.length > 0 ? (
          order.items.map((item, index) => (
            <div key={`${item.skuId}-${index}`} className="flex gap-3 py-3.5">
              <Link
                href={`/product/${item.productId}`}
                className="block h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-100"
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
                    <Icon name="package" size={24} />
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
                    {item.skuName ? (
                      <p className="mt-1 inline-flex max-w-full items-center truncate rounded-md bg-ink-100 px-2 py-0.5 text-[11px] leading-4 text-ink-600">
                        {item.skuName}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <PriceText price={item.price} size="sm" />
                    <p className="mt-1 text-xs text-ink-500 tabular-nums">× {item.quantity}</p>
                  </div>
                </div>
              </div>
            </div>
          ))
        ) : (
          <p className="py-6 text-center text-sm text-ink-400">暂无商品信息</p>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 bg-surface px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-xs text-ink-500">共 {order.totalQuantity} 件商品</span>
            <span className="text-xs text-ink-400">·</span>
            <span className="text-xs text-ink-500">合计</span>
            <PriceText price={order.payAmount} size="md" />
          </div>
          {order.orderStatus === 0 && order.payDeadline ? (
            <p className="mt-1 text-[11px] leading-4 text-warning-600">
              请在 {formatDateTime(order.payDeadline)} 前完成支付，超时订单将自动关闭
            </p>
          ) : null}
          {order.orderStatus === 4 && order.cancelReason ? (
            <p className="mt-1 text-[11px] leading-4 text-ink-500">
              取消原因：{order.cancelReason}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">{actionButtons}</div>
      </footer>
    </article>
  );
}

export default OrderCard;
