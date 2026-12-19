import type { Metadata } from 'next';
import { TopicView } from '@/components/content/TopicView';

export const metadata: Metadata = {
  title: '精选专题',
  description: 'Sylvie 商城精选专题，发现当季新品与限时好物。',
};

export default async function TopicPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <TopicView code={code} />;
}
