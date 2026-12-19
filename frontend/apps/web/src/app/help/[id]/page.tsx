import type { Metadata } from 'next';
import { HelpArticleView } from '@/components/content/HelpArticleView';

export const metadata: Metadata = {
  title: '帮助文章',
  description: '查看 Sylvie 商城帮助中心文章详情。',
};

export default async function HelpArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HelpArticleView id={id} />;
}
