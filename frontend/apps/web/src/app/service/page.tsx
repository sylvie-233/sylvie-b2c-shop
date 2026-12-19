import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ServiceCenterView } from '@/components/service/ServiceCenterView';

export const metadata: Metadata = {
  title: '客服中心 · Sylvie 商城',
  description: '在线客服、投诉与建议、工单进度查询',
};

export default function ServicePage() {
  return (
    <Suspense fallback={null}>
      <ServiceCenterView />
    </Suspense>
  );
}
