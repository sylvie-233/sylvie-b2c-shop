import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '售后详情',
};

export default function AfterSaleDetailPage() {
  return <PagePlaceholder label="售后详情" icon="clipboard-check" />;
}
