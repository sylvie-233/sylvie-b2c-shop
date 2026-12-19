import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '帮助中心',
};

export default function HelpPage() {
  return <PagePlaceholder label="帮助中心" icon="book-open" />;
}
