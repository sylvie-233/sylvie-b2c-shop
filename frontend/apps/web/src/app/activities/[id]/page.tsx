import type { Metadata } from 'next';
import { ActivityDetailView } from '@/components/marketing/ActivityDetailView';

export const metadata: Metadata = {
  title: '活动详情',
  description: '查看限时活动规则、活动商品与活动倒计时。',
};

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ActivityDetailView id={id} />;
}
