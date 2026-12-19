'use client';

import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { useToast } from '@sylvie/ui';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { orderCountsKey } from './order-utils';

export type RebuyResponse = ApiSchemas['RebuyResponse'];

export interface OrderMutations {
  /** 正在执行的操作 key，如 cancel:{orderNo} / confirm:{orderNo} / extend:{orderNo} / rebuy:{orderNo} */
  pending: string | null;
  isPending: (key: string) => boolean;
  cancelOrder: (orderNo: string) => Promise<void>;
  confirmOrder: (orderNo: string) => Promise<void>;
  extendOrder: (orderNo: string) => Promise<boolean>;
  rebuyOrder: (orderNo: string) => Promise<RebuyResponse | null>;
}

/**
 * 订单相关写操作统一封装：
 * - 统一 Toast 与错误文案；
 * - 成功后刷新列表、角标、详情、售后与购物车缓存；
 * - cancel/confirm 失败时向上抛出，便于 ConfirmDialog 保持打开。
 */
export function useOrderMutations(): OrderMutations {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  const invalidateOrderData = useCallback(
    async (orderNo: string, options: { includeCart?: boolean } = {}) => {
      const tasks: Array<Promise<unknown>> = [
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: orderCountsKey }),
        queryClient.invalidateQueries({ queryKey: queryKeys.order(orderNo) }),
        queryClient.invalidateQueries({ queryKey: ['after-sales'] }),
      ];
      if (options.includeCart) {
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.cart }));
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.cartCount }));
      }
      await Promise.all(tasks);
    },
    [queryClient],
  );

  const cancelOrder = useCallback(
    async (orderNo: string) => {
      const key = `cancel:${orderNo}`;
      setPending(key);
      try {
        await apiCall(
          portalClient.POST('/api/portal/orders/{no}/cancel', {
            params: { path: { no: orderNo } },
            body: { reason: '用户取消' },
          }),
        );
        await invalidateOrderData(orderNo, { includeCart: true });
        toast.success('订单已取消');
      } catch (error) {
        toast.error(getErrorMessage(error));
        throw error;
      } finally {
        setPending((prev) => (prev === key ? null : prev));
      }
    },
    [invalidateOrderData, toast],
  );

  const confirmOrder = useCallback(
    async (orderNo: string) => {
      const key = `confirm:${orderNo}`;
      setPending(key);
      try {
        await apiCall(
          portalClient.POST('/api/portal/orders/{no}/confirm', {
            params: { path: { no: orderNo } },
          }),
        );
        await invalidateOrderData(orderNo);
        toast.success('已确认收货，感谢您的购买');
      } catch (error) {
        toast.error(getErrorMessage(error));
        throw error;
      } finally {
        setPending((prev) => (prev === key ? null : prev));
      }
    },
    [invalidateOrderData, toast],
  );

  const extendOrder = useCallback(
    async (orderNo: string): Promise<boolean> => {
      const key = `extend:${orderNo}`;
      setPending(key);
      try {
        await apiCall(
          portalClient.POST('/api/portal/orders/{no}/extend-receipt', {
            params: { path: { no: orderNo } },
          }),
        );
        await invalidateOrderData(orderNo);
        toast.success('已延长收货，请留意物流进度');
        return true;
      } catch (error) {
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setPending((prev) => (prev === key ? null : prev));
      }
    },
    [invalidateOrderData, toast],
  );

  const rebuyOrder = useCallback(
    async (orderNo: string): Promise<RebuyResponse | null> => {
      const key = `rebuy:${orderNo}`;
      setPending(key);
      try {
        const result = await apiCall(
          portalClient.POST('/api/portal/orders/{no}/rebuy', {
            params: { path: { no: orderNo } },
          }),
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
          queryClient.invalidateQueries({ queryKey: queryKeys.cartCount }),
        ]);

        const skippedCount = result.skipped?.length ?? 0;
        if (result.addedCount > 0) {
          toast.success(
            <span className="flex flex-wrap items-center gap-1.5">
              <span>
                已加入购物车 {result.addedCount} 件商品
                {skippedCount > 0 ? `，${skippedCount} 件未能加入` : ''}
              </span>
              <Link
                href="/cart"
                onClick={() => toast.dismissAll()}
                className="font-semibold text-brand-600 underline underline-offset-2 hover:text-brand-700"
              >
                去购物车查看
              </Link>
            </span>,
            { duration: 4500 },
          );
          if (skippedCount > 0) {
            const reasons = result.skipped
              .map((item) => `${item.productName}（${item.reason}）`)
              .join('；');
            toast.warning(`部分商品未能加入购物车：${reasons}`);
          }
        } else if (skippedCount > 0) {
          const reasons = result.skipped
            .map((item) => `${item.productName}（${item.reason}）`)
            .join('；');
          toast.warning(`未能加入购物车：${reasons}`);
        } else {
          toast.info('订单中没有可再次购买的商品');
        }
        return result;
      } catch (error) {
        toast.error(getErrorMessage(error));
        return null;
      } finally {
        setPending((prev) => (prev === key ? null : prev));
      }
    },
    [queryClient, toast],
  );

  const isPending = useCallback((key: string) => pending === key, [pending]);

  return { pending, isPending, cancelOrder, confirmOrder, extendOrder, rebuyOrder };
}

export default useOrderMutations;
