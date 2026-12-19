import type { Metadata } from 'next';
import { SecurityView } from '@/components/member/SecurityView';

export const metadata: Metadata = {
  title: '账户安全',
  description: '修改登录密码、换绑手机号与注销账户。',
};

export default function MemberSecurityPage() {
  return <SecurityView />;
}
