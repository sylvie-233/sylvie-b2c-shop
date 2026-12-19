import type { Metadata } from 'next';
import { RequireAuth } from '@/components/common/RequireAuth';
import {
  AfterSaleDetailClient,
  AfterSaleDetailSkeleton,
} from '@/components/aftersale/AfterSaleDetailClient';

export const metadata: Metadata = {
  title: '售后详情',
  description: '查看售后处理进度、申请信息、退回与换货物流、退款结果与状态流水。',
};

export default function AfterSaleDetailPage() {
  return (
    <RequireAuth fallback={<AfterSaleDetailSkeleton />}>
      <AfterSaleDetailClient />
    </RequireAuth>
  );
}
