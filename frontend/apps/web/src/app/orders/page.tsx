import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '我的订单',
};

export default function OrdersPage() {
  return <PagePlaceholder label="我的订单" icon="list" />;
}
