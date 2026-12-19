import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '订单详情',
};

export default function OrderDetailPage() {
  return <PagePlaceholder label="订单详情" icon="receipt" />;
}
