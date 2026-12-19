import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '确认订单',
};

export default function CheckoutPage() {
  return <PagePlaceholder label="确认订单" icon="receipt" />;
}
