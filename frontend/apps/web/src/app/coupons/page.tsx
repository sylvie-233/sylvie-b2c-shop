import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '领券中心',
};

export default function CouponsPage() {
  return <PagePlaceholder label="领券中心" icon="ticket" />;
}
