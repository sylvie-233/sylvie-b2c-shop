import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '个人资料',
};

export default function MemberProfilePage() {
  return <PagePlaceholder label="个人资料" icon="user" />;
}
