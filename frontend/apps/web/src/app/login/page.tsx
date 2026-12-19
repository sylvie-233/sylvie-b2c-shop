import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '登录 / 注册',
};

export default function LoginPage() {
  return <PagePlaceholder label="登录 / 注册" icon="user" />;
}
