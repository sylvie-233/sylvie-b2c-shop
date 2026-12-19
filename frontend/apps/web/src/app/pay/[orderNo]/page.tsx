import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '收银台',
};

export default function PayPage() {
  return <PagePlaceholder label="收银台" icon="credit-card" />;
}
