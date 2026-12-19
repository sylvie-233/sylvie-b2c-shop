import type { Metadata } from 'next';
import { Suspense } from 'react';
import {
  CheckoutPageClient,
  CheckoutSkeleton,
} from '@/components/checkout/CheckoutPageClient';
import { RequireAuth } from '@/components/common/RequireAuth';

export const metadata: Metadata = {
  title: '确认订单',
  description: '核对商品清单、收货地址、优惠券、积分与发票信息，提交订单并前往支付。',
};

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CheckoutSkeleton />}>
      <RequireAuth fallback={<CheckoutSkeleton />}>
        <CheckoutPageClient />
      </RequireAuth>
    </Suspense>
  );
}
