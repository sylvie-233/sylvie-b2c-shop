import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '账号安全',
};

export default function MemberSecurityPage() {
  return <PagePlaceholder label="账号安全" icon="shield" />;
}
