'use client';

import { cn, formatMoney, yuanToCents } from '@sylvie/shared';
import { Button, Icon, PriceText, Spinner } from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';

export type CheckoutPreview = ApiSchemas['PreviewResponse'];

export interface CheckoutPriceSummaryProps {
  preview: CheckoutPreview;
  /** 是否开启积分抵扣（用于展示抵扣说明） */
  usePoints: boolean;
  /** 是否展示提交按钮（桌面端侧栏展示，移动端由底部结算栏提交） */
  showSubmit?: boolean;
  submitting?: boolean;
  isFetching?: boolean;
  canSubmit?: boolean;
  disabledReason?: string | null;
  onSubmit?: () => void;
}

function isPositiveMoney(value: string): boolean {
  try {
    return yuanToCents(value) > 0;
  } catch {
    return false;
  }
}

export function CheckoutPriceSummary({
  preview,
  usePoints,
  showSubmit = false,
  submitting = false,
  isFetching = false,
  canSubmit = false,
  disabledReason = null,
  onSubmit,
}: CheckoutPriceSummaryProps) {
  const freightFree = !preview.needAddress && !isPositiveMoney(preview.freightAmount);
  const gapPositive = isPositiveMoney(preview.gapToFreeShipping);
  const couponPositive = isPositiveMoney(preview.couponAmount);
  const pointPositive = isPositiveMoney(preview.pointAmount);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">金额明细</h2>
        {isFetching ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-ink-400" role="status">
            <Spinner size="xs" className="text-brand-500" />
            正在重新计算
          </span>
        ) : null}
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-ink-600">商品总额</dt>
          <dd className="text-right font-medium text-ink-900 tabular-nums">
            {formatMoney(preview.goodsAmount)}
          </dd>
        </div>

        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-ink-600">
            <div>运费</div>
            {preview.needAddress ? (
              <p className="mt-0.5 text-[11px] leading-4 font-normal text-warning-600">
                选择收货地址后计算
              </p>
            ) : freightFree ? (
              <p className="mt-0.5 text-[11px] leading-4 font-normal text-success-600">
                {gapPositive
                  ? `再买 ${formatMoney(preview.gapToFreeShipping)} 可享包邮`
                  : '已享包邮优惠'}
              </p>
            ) : gapPositive ? (
              <p className="mt-0.5 text-[11px] leading-4 font-normal text-ink-400">
                再买 {formatMoney(preview.gapToFreeShipping)} 可免基础运费
              </p>
            ) : null}
          </dt>
          <dd className="text-right font-medium tabular-nums">
            {preview.needAddress ? (
              <span className="text-xs font-normal text-ink-400">待计算</span>
            ) : freightFree ? (
              <span className="text-success-600">免运费</span>
            ) : (
              <span className="text-ink-900">{formatMoney(preview.freightAmount)}</span>
            )}
          </dd>
        </div>

        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-ink-600">
            <div>优惠券抵扣</div>
            {couponPositive ? (
              <p className="mt-0.5 text-[11px] leading-4 font-normal text-brand-600">
                已使用优惠券
              </p>
            ) : null}
          </dt>
          <dd
            className={cn(
              'text-right font-medium tabular-nums',
              couponPositive ? 'text-brand-600' : 'text-ink-400',
            )}
          >
            {couponPositive ? `-${formatMoney(preview.couponAmount)}` : formatMoney('0.00')}
          </dd>
        </div>

        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-ink-600">
            <div>积分抵扣</div>
            {preview.pointsUsed > 0 ? (
              <p className="mt-0.5 text-[11px] leading-4 font-normal text-ink-400">
                使用 {preview.pointsUsed} 积分
              </p>
            ) : usePoints ? (
              <p className="mt-0.5 text-[11px] leading-4 font-normal text-ink-400">
                本单暂无可抵扣积分
              </p>
            ) : null}
          </dt>
          <dd
            className={cn(
              'text-right font-medium tabular-nums',
              pointPositive ? 'text-brand-600' : 'text-ink-400',
            )}
          >
            {pointPositive ? `-${formatMoney(preview.pointAmount)}` : formatMoney('0.00')}
          </dd>
        </div>
      </dl>

      <div className="my-4 h-px bg-ink-100" aria-hidden="true" />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="text-sm font-medium text-ink-800">应付总额</span>
          {gapPositive && !preview.needAddress ? (
            <p className="mt-0.5 text-[11px] text-ink-400">
              还差 {formatMoney(preview.gapToFreeShipping)} 即可包邮
            </p>
          ) : null}
        </div>
        <PriceText price={preview.payAmount} size="lg" />
      </div>

      {preview.priceChanged ? (
        <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-warning-50 px-3 py-2 text-xs leading-5 text-warning-700">
          <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
          商品价格已发生变化，请确认最新金额后再提交。
        </p>
      ) : null}

      {showSubmit && onSubmit ? (
        <div className="mt-5">
          <Button
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!canSubmit || isFetching}
            onClick={onSubmit}
            rightIcon={!submitting ? <Icon name="arrow-right" size={16} /> : undefined}
          >
            提交订单
          </Button>
          {disabledReason ? (
            <p className="mt-2.5 text-center text-xs leading-5 text-warning-600">{disabledReason}</p>
          ) : (
            <p className="mt-2.5 text-center text-xs leading-5 text-ink-500">
              提交后请尽快完成支付，超时订单将自动关闭
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default CheckoutPriceSummary;
