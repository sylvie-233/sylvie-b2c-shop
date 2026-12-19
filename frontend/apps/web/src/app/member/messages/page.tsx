import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/common/PagePlaceholder';

export const metadata: Metadata = {
  title: '站内消息',
};

export default function MemberMessagesPage() {
  return <PagePlaceholder label="站内消息" icon="message-square" />;
}
