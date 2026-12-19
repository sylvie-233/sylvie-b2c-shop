import type { Metadata } from 'next';
import { RequireAuth } from '@/components/common/RequireAuth';
import { PayPageClient } from '@/components/orders/PayPageClient';

export const metadata: Metadata = {
  title: '订单支付',
  description: '选择支付方式并完成订单支付。',
};

export default function PayPage() {
  return (
    <RequireAuth>
      <PayPageClient />
    </RequireAuth>
  );
}
