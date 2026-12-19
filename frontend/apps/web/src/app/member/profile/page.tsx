import type { Metadata } from 'next';
import { ProfileView } from '@/components/member/ProfileView';

export const metadata: Metadata = {
  title: '个人资料',
  description: '修改头像、昵称与性别等会员基础资料。',
};

export default function MemberProfilePage() {
  return <ProfileView />;
}
