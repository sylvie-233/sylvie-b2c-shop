import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '搜索商品',
};

export default function SearchPage() {
  return <PagePlaceholder label="搜索商品" icon="search" />;
}
