import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '活动详情',
};

export default function ActivityDetailPage() {
  return <PagePlaceholder label="活动详情" icon="megaphone" />;
}
