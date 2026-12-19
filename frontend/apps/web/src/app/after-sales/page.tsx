import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '售后中心',
};

export default function AfterSalesPage() {
  return <PagePlaceholder label="售后中心" icon="rotate-ccw" />;
}
