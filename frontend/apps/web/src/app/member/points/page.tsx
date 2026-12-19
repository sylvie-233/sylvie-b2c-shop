import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '我的积分',
};

export default function MemberPointsPage() {
  return <PagePlaceholder label="我的积分" icon="star" />;
}
