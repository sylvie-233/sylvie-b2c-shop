import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequireAuth } from '@/components/common/RequireAuth';
import {
  OrderDetailClient,
  OrderDetailSkeleton,
} from '@/components/orders/OrderDetailClient';

export const metadata: Metadata = {
  title: '订单详情',
  description: '查看订单状态、收货信息、商品清单、金额明细、物流轨迹、发票与售后记录。',
};

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<OrderDetailSkeleton />}>
      <RequireAuth fallback={<OrderDetailSkeleton />}>
        <OrderDetailClient />
      </RequireAuth>
    </Suspense>
  );
}
