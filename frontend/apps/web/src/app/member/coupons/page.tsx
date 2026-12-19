import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '我的优惠券',
};

export default function MemberCouponsPage() {
  return <PagePlaceholder label="我的优惠券" icon="ticket" />;
}
