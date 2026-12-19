import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '我的足迹',
};

export default function MemberFootprintsPage() {
  return <PagePlaceholder label="我的足迹" icon="history" />;
}
