import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '购物车',
};

export default function CartPage() {
  return <PagePlaceholder label="购物车" icon="shopping-cart" />;
}
