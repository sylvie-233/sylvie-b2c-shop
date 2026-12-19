import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '公告详情',
};

export default function AnnouncementDetailPage() {
  return <PagePlaceholder label="公告详情" icon="megaphone" />;
}
