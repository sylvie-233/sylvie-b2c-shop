import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '收货地址',
};

export default function MemberAddressesPage() {
  return <PagePlaceholder label="收货地址" icon="map-pin" />;
}
