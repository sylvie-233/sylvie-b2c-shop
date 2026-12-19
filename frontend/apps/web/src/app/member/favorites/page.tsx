import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '我的收藏',
};

export default function MemberFavoritesPage() {
  return <PagePlaceholder label="我的收藏" icon="heart" />;
}
