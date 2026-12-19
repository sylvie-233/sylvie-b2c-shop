import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '专题页',
};

export default function TopicPage() {
  return <PagePlaceholder label="专题页" icon="sparkles" />;
}
