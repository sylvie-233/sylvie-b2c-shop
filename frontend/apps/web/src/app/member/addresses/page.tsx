import type { Metadata } from 'next';
import { AddressesView } from '@/components/member/AddressesView';

export const metadata: Metadata = {
  title: '收货地址',
  description: '管理会员常用收货地址。',
};

export default function MemberAddressesPage() {
  return <AddressesView />;
}
