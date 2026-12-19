import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '帮助详情',
};

export default function HelpArticlePage() {
  return <PagePlaceholder label="帮助详情" icon="file-text" />;
}
