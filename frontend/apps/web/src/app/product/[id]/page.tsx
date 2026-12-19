import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '商品详情',
};

export default function ProductDetailPage() {
  return <PagePlaceholder label="商品详情" icon="package" />;
}
