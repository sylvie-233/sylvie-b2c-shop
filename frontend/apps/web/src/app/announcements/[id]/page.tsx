import type { Metadata } from 'next';
import { AnnouncementView } from '@/components/content/AnnouncementView';

export const metadata: Metadata = {
  title: '公告详情',
  description: '查看 Sylvie 商城最新公告与活动信息。',
};

export default async function AnnouncementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AnnouncementView id={id} />;
}
