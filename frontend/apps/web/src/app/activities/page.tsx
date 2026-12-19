import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '限时活动',
};

export default function ActivitiesPage() {
  return <PagePlaceholder label="限时活动" icon="zap" />;
}
