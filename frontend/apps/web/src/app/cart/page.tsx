import type { Metadata } from 'next';
import { CartPageClient } from '@/components/cart/CartPageClient';

export const metadata: Metadata = {
  title: '购物车',
  description: '查看已加入购物车的商品，调整数量与选中项，合并游客购物车并一键结算。',
};

export default function CartPage() {
  return <CartPageClient />;
}
