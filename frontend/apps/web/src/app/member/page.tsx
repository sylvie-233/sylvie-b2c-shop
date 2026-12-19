import type { Metadata } from 'next';
import { MemberOverview } from '@/components/member/MemberOverview';

export const metadata: Metadata = {
  title: '会员中心',
  description: '查看会员资料、订单进度、积分与优惠券。',
};

export default function MemberPage() {
  return <MemberOverview />;
}
