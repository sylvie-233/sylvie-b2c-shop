import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '商品分类',
};

export default function CategoryPage() {
  return <PagePlaceholder label="商品分类" icon="grid" />;
}
