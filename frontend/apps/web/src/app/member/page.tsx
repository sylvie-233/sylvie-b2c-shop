import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '会员中心',
};

export default function MemberPage() {
  return <PagePlaceholder label="会员中心" icon="user" />;
}
